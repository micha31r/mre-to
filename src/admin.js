// mre.to/admin: the admin page, and its JSON API under /admin/api/.

import { readFileSync } from 'node:fs';
import { adminConfigured, checkPassword, clearSessionCookie, hasSession, sessionCookie } from './auth.js';
import { clientIp, html, isHttps, json, redirect } from './http.js';
import { DEFAULT_ROOT_URL, buildLink, normalizeSlug, publicLink } from './links.js';
import { createLink, deleteLink, getLink, getRevision, getStats, listLinks, resetStats, underRateLimit, updateLink } from './store.js';
import { localTime } from './analytics.js';
import { destinationMeta, imageInfo, imageWarning } from './meta.js';
import { matchTotp } from './totp.js';

// The admin page is a React app built into public/admin/ (`npm run build`).
// On Vercel it's served as a static file (see vercel.json); this serves the
// same file for the local dev server.
export const ADMIN_HEADERS = {
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
};

function adminHtml() {
  try {
    return readFileSync(new URL('../public/admin/index.html', import.meta.url), 'utf8');
  } catch {
    return null;
  }
}

// Requests that change something must come from this site's own pages. The
// SameSite=Strict cookie already blocks cross-site use; this is a second check.
function sameOrigin(request, url) {
  const origin = request.headers.get('origin');
  if (!origin) return true;
  let host;
  try {
    host = new URL(origin).host;
  } catch {
    return false;
  }
  return [url.host, request.headers.get('host'), request.headers.get('x-forwarded-host')].includes(host);
}

async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

function rootPlaceholder(env) {
  return { link: { slug: '', url: env.ROOT_URL || DEFAULT_ROOT_URL, protected: false, isDefault: true }, clicks: 0, lastClick: null };
}

// What the sign-in form needs to show.
function signInOptions(env, ctx) {
  return ctx.devNoPassword ? { devNoPassword: true, totp: false } : { totp: Boolean(env.ADMIN_TOTP_SECRET) };
}

export async function handleAdmin(request, url, path, ctx) {
  const { env, redis } = ctx;
  const { method } = request;
  const secure = isHttps(request, url);

  if (!adminConfigured(env)) {
    return new Response('Admin is not set up yet: set ADMIN_PASSWORD and SESSION_SECRET.', { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }

  if (path === '/admin' || path === '/admin/') {
    if (method !== 'GET' && method !== 'HEAD') return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
    // The page holds no data; it signs in and loads everything through the API.
    const page = adminHtml();
    if (!page) return new Response('The admin page isn’t built yet: run `npm run build`.', { status: 503, headers: { 'Cache-Control': 'no-store' } });
    return html(page, 200, ADMIN_HEADERS);
  }
  if (!path.startsWith('/admin/api/')) return redirect('/admin');
  if (!redis) return json({ error: 'No database configured. Connect Upstash Redis to the project.' }, 503);

  const route = path.slice('/admin/api/'.length);
  if (method !== 'GET' && method !== 'HEAD' && !sameOrigin(request, url)) return json({ error: 'Cross-site request blocked.' }, 403);

  if (route === 'login' && method === 'POST') {
    if (ctx.devNoPassword) return json({ ok: true }, 200, { 'Set-Cookie': await sessionCookie(env, ctx.now(), secure) });
    if (!(await underRateLimit(redis, `login:${clientIp(request)}`, 10, 15 * 60))) {
      return json({ error: 'Too many attempts. Try again in 15 minutes.' }, 429);
    }
    const { password, code } = await readJson(request);
    const passwordOk = await checkPassword(env, password);
    if (env.ADMIN_TOTP_SECRET) {
      let counter;
      try {
        counter = await matchTotp(env.ADMIN_TOTP_SECRET, code, ctx.now());
      } catch {
        return json({ error: 'ADMIN_TOTP_SECRET is not a valid base32 secret.' }, 503);
      }
      // Don't say which part was wrong. A code is accepted once only, so one
      // seen over someone's shoulder (or replayed) is useless.
      const fresh = counter !== null && passwordOk && (await redis.command('SET', `totp:used:${counter}`, 1, 'NX', 'EX', 120));
      if (!fresh) return json({ error: 'Wrong password or code.' }, 401);
    } else if (!passwordOk) {
      return json({ error: 'Wrong password.' }, 401);
    }
    return json({ ok: true }, 200, { 'Set-Cookie': await sessionCookie(env, ctx.now(), secure) });
  }
  if (route === 'logout' && method === 'POST') {
    return json({ ok: true, ...signInOptions(env, ctx) }, 200, { 'Set-Cookie': clearSessionCookie(secure) });
  }

  if (!(await hasSession(request, env, ctx.now()))) return json({ error: 'Signed out.', ...signInOptions(env, ctx) }, 401);

  if (route === 'session' && method === 'GET') return json({ ok: true, origin: ctx.origin });

  // Clears all click data (keeps the links). Hourly and visitor keys only
  // exist for the last few days, so those days are enough.
  // Needs the admin password again (not the authenticator code), since it
  // can't be undone. Shares sign-in's attempt limit. A wrong password is a
  // 403, not a 401, so the page doesn't treat it as being signed out.
  if (route === 'reset-stats' && method === 'POST') {
    if (!ctx.devNoPassword) {
      if (!(await underRateLimit(redis, `login:${clientIp(request)}`, 10, 15 * 60))) {
        return json({ error: 'Too many attempts. Try again in 15 minutes.' }, 429);
      }
      const { password } = await readJson(request);
      if (!(await checkPassword(env, password))) return json({ error: 'Wrong password.' }, 403);
    }
    const days = [0, 1, 2, 3].map((n) => localTime(env, ctx.now() - n * 86400000).day);
    await resetStats(redis, days);
    return json({ ok: true });
  }

  // One Redis read: the admin page polls this and reloads only when it changes.
  if (route === 'revision' && method === 'GET') return json({ revision: await getRevision(redis) });

  // The destination's own preview, for the editor's preview card.
  if (route === 'meta' && method === 'GET') {
    let target;
    try {
      target = new URL(url.searchParams.get('url') ?? '');
    } catch {
      return json({ error: 'Invalid URL.' }, 400);
    }
    if (target.protocol !== 'https:' && target.protocol !== 'http:') return json({ error: 'Invalid URL.' }, 400);
    return json({ meta: await destinationMeta(target.toString(), ctx) });
  }

  // Size and type of a preview image, plus why it might not show in some apps.
  if (route === 'image' && method === 'GET') {
    let target;
    try {
      target = new URL(url.searchParams.get('url') ?? '');
    } catch {
      return json({ error: 'Invalid URL.' }, 400);
    }
    if (target.protocol !== 'https:' && target.protocol !== 'http:') return json({ error: 'Invalid URL.' }, 400);
    const info = await imageInfo(target.toString(), ctx);
    return json({ info, warning: imageWarning(info) });
  }

  if (route === 'links') {
    if (method === 'GET') {
      const links = (await listLinks(redis)).map((item) => ({ ...item, link: publicLink(item.link) }));
      if (!links.some((item) => item.link.slug === '')) links.push(rootPlaceholder(env));
      return json({ links, origin: ctx.origin });
    }
    if (method === 'POST') {
      const input = await readJson(request);
      const isTaken = async (slug) => Boolean(await getLink(redis, slug));
      const { link, error } = await buildLink(input, null, { now: ctx.now(), isTaken });
      if (error) return json({ error }, 400);
      if (link.slug === '' || !(await createLink(redis, link))) return json({ error: `mre.to/${link.slug} is already taken.` }, 409);
      return json({ link: publicLink(link) }, 201);
    }
  }

  if (route === 'link') {
    if (!url.searchParams.has('slug')) return json({ error: 'Missing slug.' }, 400);
    const slug = normalizeSlug(url.searchParams.get('slug'));
    const existing = await getLink(redis, slug);

    if (method === 'GET') {
      if (!existing && slug !== '') return json({ error: 'Not found.' }, 404);
      const link = existing ? publicLink(existing) : rootPlaceholder(env).link;
      return json({ link, stats: await getStats(redis, slug, { today: localTime(env, ctx.now()).day }) });
    }
    if (method === 'PUT') {
      // The root link exists even before it's first saved.
      const current = existing ?? (slug === '' ? { slug: '', createdAt: ctx.now() } : null);
      if (!current) return json({ error: 'Not found.' }, 404);
      const { link, error } = await buildLink(await readJson(request), current, { now: ctx.now(), isTaken: async () => false });
      if (error) return json({ error }, 400);
      if (!(await updateLink(redis, slug, link))) return json({ error: `mre.to/${link.slug} is already taken.` }, 409);
      return json({ link: publicLink(link) });
    }
    if (method === 'DELETE') {
      await deleteLink(redis, slug); // deleting the root link resets it to the default
      return json({ ok: true });
    }
  }

  return json({ error: 'Not found.' }, 404);
}
