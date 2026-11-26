// Local dev server: `npm run dev`, then open http://localhost:3000/admin.
// Uses Upstash if its env vars are set (e.g. after `vercel env pull .env.local`
// and `node --env-file=.env.local dev/server.js`), otherwise an in-memory store.

import { readFile } from 'node:fs/promises';
import http from 'node:http';
import { extname, join, normalize } from 'node:path';
import { Readable } from 'node:stream';
import { createApp } from '../src/app.js';
import { createMemoryRedis } from '../src/memory-redis.js';
import { redisFromEnv } from '../src/redis.js';

const env = { ...process.env };
if (!env.ADMIN_PASSWORD || !env.SESSION_SECRET) {
  env.ADMIN_PASSWORD ||= 'dev';
  env.SESSION_SECRET ||= 'dev-only-session-secret';
  console.warn('ADMIN_PASSWORD/SESSION_SECRET not set: using the dev password "dev".');
}
const remote = redisFromEnv(env);
if (!remote) console.warn('No Upstash env vars: links are kept in memory and lost on restart.');

const handle = createApp({
  env,
  redis: remote ?? createMemoryRedis(),
  waitUntil: (promise) => promise.catch((err) => console.error(err)),
});

const port = Number(process.env.PORT) || 3000;

// Like Vercel: files in public/ are served before the function.
const PUBLIC = new URL('../public/', import.meta.url).pathname;
const TYPES = { '.ico': 'image/x-icon', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8' };
async function staticFile(pathname) {
  try {
    const file = normalize(join(PUBLIC, decodeURIComponent(pathname)));
    if (!file.startsWith(PUBLIC)) return null;
    return { body: await readFile(file), type: TYPES[extname(file)] ?? 'application/octet-stream' };
  } catch {
    return null;
  }
}

http
  .createServer(async (req, res) => {
    const asset = req.method === 'GET' || req.method === 'HEAD' ? await staticFile(new URL(req.url, 'http://x').pathname) : null;
    if (asset) {
      res.writeHead(200, { 'Content-Type': asset.type, 'X-Robots-Tag': 'noindex, nofollow, noarchive' });
      res.end(req.method === 'HEAD' ? undefined : asset.body);
      return;
    }
    const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
    const request = new Request(`http://${req.headers.host}${req.url}`, {
      method: req.method,
      headers: Object.entries(req.headers).flatMap(([k, v]) => (Array.isArray(v) ? v.map((x) => [k, x]) : [[k, v]])),
      body: hasBody ? Readable.toWeb(req) : undefined,
      duplex: 'half',
    });
    const response = await handle(request);
    const headers = Object.fromEntries([...response.headers].filter(([k]) => k !== 'set-cookie'));
    const cookies = response.headers.getSetCookie();
    if (cookies.length) headers['set-cookie'] = cookies;
    res.writeHead(response.status, headers);
    res.end(Buffer.from(await response.arrayBuffer()));
    console.log(req.method, req.url, response.status, response.headers.get('location') ?? '');
  })
  .listen(port, () => console.log(`mre.to dev server on http://localhost:${port} (admin: /admin)`));
