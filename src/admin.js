// mre.to/admin: the admin page, and its JSON API under /admin/api/.

import { readFileSync } from 'node:fs';
import { adminConfigured, checkPassword, clearSessionCookie, hasSession, sessionCookie } from './auth.js';
import { clientIp, html, isHttps, json, redirect } from './http.js';
import { DEFAULT_ROOT_URL, buildLink, normalizeSlug, publicLink } from './links.js';
import { createLink, deleteLink, getLink, getStats, listLinks, underRateLimit, updateLink } from './store.js';
import { destinationMeta } from './meta.js';
import { matchTotp } from './totp.js';

let adminPage;
function adminHtml() {
  adminPage ??= readFileSync(new URL('./admin.html', import.meta.url), 'utf8');
  return adminPage;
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
    return html(adminHtml(), 200, {
      'Content-Security-Policy': "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' https: data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
    });
  }
  if (!path.startsWith('/admin/api/')) return redirect('/admin');
  if (!redis) return json({ error: 'No database configured. Connect Upstash Redis to the project.' }, 503);

  const route = path.slice('/admin/api/'.length);
  if (method !== 'GET' && method !== 'HEAD' && !sameOrigin(request, url)) return json({ error: 'Cross-site request blocked.' }, 403);

  if (route === 'login' && method === 'POST') {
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
    return json({ ok: true, totp: Boolean(env.ADMIN_TOTP_SECRET) }, 200, { 'Set-Cookie': clearSessionCookie(secure) });
  }

  if (!(await hasSession(request, env, ctx.now()))) return json({ error: 'Signed out.', totp: Boolean(env.ADMIN_TOTP_SECRET) }, 401);

  if (route === 'session' && method === 'GET') return json({ ok: true, origin: ctx.origin });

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
      return json({ link, stats: await getStats(redis, slug) });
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
