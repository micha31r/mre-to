// Entry point shared by the Vercel function and the local dev server.

import { handleAdmin } from './admin.js';
import { html, publicOrigin } from './http.js';
import { errorPage } from './pages.js';
import { redisFromEnv } from './redis.js';
import { handleVisit } from './visit.js';

// Nothing on this domain should show up in search results. Crawlers can still
// fetch pages (link previews need that); they're just told not to index them.
const SITE_HEADERS = {
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'X-Content-Type-Options': 'nosniff',
};

// `devNoPassword` lets the local dev server sign in without a password. It's a
// code option, not an env var, so a deployment can never turn it on.
export function createApp({ env, redis = redisFromEnv(env), waitUntil = () => {}, now = Date.now, fetch = globalThis.fetch, devNoPassword = false }) {
  return async function handle(request) {
    const url = new URL(request.url);

    // vercel.json rewrites every path to /api?__path=<path>. Use it if the
    // function sees the rewritten URL, and never pass it on to a destination.
    let path = url.pathname;
    const rewritten = url.searchParams.get('__path');
    url.searchParams.delete('__path');
    if (rewritten !== null && (path === '/api' || path === '/api/')) path = `/${rewritten.replace(/^\/+/, '')}`;

    const ctx = { env, redis, waitUntil, now, fetch, devNoPassword, origin: publicOrigin(request, url) };
    let response;
    try {
      const lower = path.toLowerCase();
      response = lower === '/admin' || lower.startsWith('/admin/') ? await handleAdmin(request, url, lower, ctx) : await handleVisit(request, url, path, ctx);
    } catch (err) {
      console.error(err);
      response = html(errorPage(), 500);
    }

    for (const [key, value] of Object.entries(SITE_HEADERS)) response.headers.set(key, value);
    if (ctx.origin.startsWith('https:')) response.headers.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
    if (request.method === 'HEAD') return new Response(null, response);
    return response;
  };
}
