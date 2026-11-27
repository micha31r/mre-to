// Everything a visitor can hit: mre.to/<slug>, and mre.to/ itself.

import { trackClick } from './analytics.js';
import { isBot } from './bots.js';
import { verifyPassword } from './crypto.js';
import { clientIp, html, redirect } from './http.js';
import { DEFAULT_ROOT_URL, MAX_SLUG_LENGTH, normalizeSlug } from './links.js';
import { destinationMeta, imageInfo, mergePreview } from './meta.js';
import { errorPage, expiredPage, notFoundPage, previewPage, unlockPage } from './pages.js';
import { getLink, underRateLimit } from './store.js';

// Crawlers that replace a shared link with the canonical URL of the page it
// leads to. (iMessage also sends facebookexternalhit, which is harmless.)
const KEEPS_CANONICAL_URL = /LinkedInBot|facebookexternalhit|Facebot/i;

// Query parameters on the short link are passed on to the destination,
// except `code`, which only tags where the link was shared.
export function destinationFor(linkUrl, query) {
  const params = [...query].filter(([key]) => key !== 'code');
  if (params.length === 0) return linkUrl;
  const target = new URL(linkUrl);
  for (const [key] of params) target.searchParams.delete(key);
  for (const [key, value] of params) target.searchParams.append(key, value);
  return target.toString();
}

export async function handleVisit(request, url, path, ctx) {
  const { method } = request;
  if (method !== 'GET' && method !== 'HEAD' && method !== 'POST') {
    return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD, POST' } });
  }

  let slug;
  try {
    slug = normalizeSlug(decodeURIComponent(path.slice(1)));
  } catch {
    return html(notFoundPage(), 404);
  }
  if (slug.length > MAX_SLUG_LENGTH) return html(notFoundPage(), 404);

  let link;
  try {
    link = ctx.redis ? await getLink(ctx.redis, slug) : null;
  } catch (err) {
    console.error('Failed to look up link', err);
    if (slug !== '') return html(errorPage(), 503);
  }
  if (!link && slug === '') link = { slug: '', url: ctx.env.ROOT_URL || DEFAULT_ROOT_URL };
  if (!link) return html(notFoundPage(), 404);

  if (link.expiresAt && link.expiresAt <= ctx.now()) return html(expiredPage(), 410);

  const bot = isBot(request.headers.get('user-agent'));
  const target = destinationFor(link.url, url.searchParams);
  const shortUrl = `${ctx.origin}/${slug}`;
  const visit = { request, url, slug, shortUrl, target, ctx };

  if (link.passwordHash) {
    if (method === 'POST') return unlock(link, visit);
    // Only the link's own fields: reading the destination would leak it.
    if (bot) return html(previewPage({ preview: mergePreview(link.preview), shortUrl, target: null }));
    return html(unlockPage());
  }
  if (method === 'POST') return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });

  // Most crawlers follow the redirect and pick up the destination's own
  // preview. Two exceptions get a preview page from us instead:
  //   - links that override some of the preview (the rest comes from the destination)
  //   - LinkedIn and Facebook, which otherwise store the destination's canonical
  //     URL and link straight to it, bypassing (and not counting) the short link
  if (bot && (link.preview || KEEPS_CANONICAL_URL.test(request.headers.get('user-agent') ?? ''))) {
    const preview = mergePreview(link.preview, await destinationMeta(link.url, ctx));
    if (preview.image) preview.imageInfo = await imageInfo(preview.image, ctx);
    return html(previewPage({ preview, shortUrl, target }));
  }

  const response = redirect(target);
  if (!bot && method === 'GET' && ctx.redis) trackClick({ ...visit, response });
  return response;
}

async function unlock(link, { request, slug, ctx, ...visit }) {
  if (!(await underRateLimit(ctx.redis, `unlock:${slug}:${clientIp(request)}`, 10, 15 * 60))) {
    return html(unlockPage({ error: 'Too many attempts. Try again in 15 minutes.' }), 429);
  }
  let password = '';
  try {
    password = String((await request.formData()).get('password') ?? '');
  } catch {
    // Not a form post: treat as an empty password.
  }
  if (!password || !(await verifyPassword(password, link.passwordHash))) {
    return html(unlockPage({ error: 'That password isn’t right.' }), 401);
  }
  // 303 so the browser follows with a GET.
  const response = redirect(visit.target, 303);
  trackClick({ request, slug, ctx, ...visit, response });
  return response;
}
