import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { createApp } from '../src/app.js';
import { createMemoryRedis } from '../src/memory-redis.js';
import { parseMeta } from '../src/meta.js';

const IMESSAGE = 'Mozilla/5.0 (Macintosh) facebookexternalhit/1.1 Facebot Twitterbot/1.0';
const DESTINATION = `<!doctype html><html><head>
  <title>Fallback &amp; title</title>
  <meta property="og:title" content="Destination title">
  <meta content="Destination description" name="description">
  <meta property="og:image" content="/cover.png">
</head><body>…</body></html>`;

let app, fetches;

beforeEach(async () => {
  fetches = [];
  const fakeFetch = async (url) => {
    fetches.push(url);
    return new Response(DESTINATION, { headers: { 'content-type': 'text/html; charset=utf-8' } });
  };
  app = createApp({ env: { ADMIN_PASSWORD: 'pw', SESSION_SECRET: 's' }, redis: createMemoryRedis(), fetch: fakeFetch });
  const login = await app(new Request('https://mre.to/admin/api/login', { method: 'POST', body: JSON.stringify({ password: 'pw' }) }));
  app.cookie = login.headers.get('set-cookie').split(';')[0];
});

async function create(link) {
  const res = await app(new Request('https://mre.to/admin/api/links', { method: 'POST', headers: { cookie: app.cookie }, body: JSON.stringify(link) }));
  assert.equal(res.status, 201, await res.clone().text());
}

async function crawl(path) {
  return (await app(new Request(`https://mre.to${path}`, { headers: { 'user-agent': IMESSAGE } }))).text();
}

const meta = (html, name) => html.match(new RegExp(`<meta (?:property|name)="${name}" content="([^"]*)">`))?.[1];

test('parses preview tags, resolving relative images and entities', () => {
  assert.deepEqual(parseMeta(DESTINATION, 'https://example.com/post'), {
    title: 'Destination title',
    description: 'Destination description',
    image: 'https://example.com/cover.png',
    siteName: undefined,
  });
  assert.equal(parseMeta('<title>A &amp; B</title>', 'https://x.dev').title, 'A & B');
});

test('overriding only the title keeps the destination description and image', async () => {
  await create({ slug: 't', url: 'https://example.com/post', preview: { title: 'My title' } });
  const html = await crawl('/t');
  assert.equal(meta(html, 'og:title'), 'My title');
  assert.equal(meta(html, 'og:description'), 'Destination description');
  assert.equal(meta(html, 'og:image'), 'https://example.com/cover.png');
});

test('a custom image replaces the destination image; "no image" removes it', async () => {
  await create({ slug: 'img', url: 'https://example.com/post', preview: { image: 'https://cdn.example.com/mine.png' } });
  await create({ slug: 'none', url: 'https://example.com/post', preview: { title: 'T', noImage: true, image: 'https://ignored.example/x.png' } });
  const custom = await crawl('/img');
  assert.equal(meta(custom, 'og:image'), 'https://cdn.example.com/mine.png');
  assert.equal(meta(custom, 'og:title'), 'Destination title');
  const none = await crawl('/none');
  assert.equal(meta(none, 'og:image'), undefined);
  assert.equal(meta(none, 'twitter:card'), 'summary');
});

test("the destination's preview is cached, and links without overrides never fetch it", async () => {
  await create({ slug: 'plain', url: 'https://example.com/plain' });
  await create({ slug: 'c', url: 'https://example.com/post', preview: { title: 'x' } });
  await crawl('/plain');
  await crawl('/c');
  await crawl('/c');
  assert.deepEqual(fetches, ['https://example.com/post']);
});

test("password-protected links never read the destination's preview", async () => {
  await create({ slug: 'p', url: 'https://example.com/secret', protected: true, password: 'x', preview: { title: 'Shh' } });
  const html = await crawl('/p');
  assert.equal(meta(html, 'og:title'), 'Shh');
  assert.equal(meta(html, 'og:image'), undefined);
  assert.equal(fetches.length, 0);
});

test('the admin meta endpoint needs a session', async () => {
  const anon = await app(new Request('https://mre.to/admin/api/meta?url=https://example.com/post'));
  assert.equal(anon.status, 401);
  const res = await app(new Request('https://mre.to/admin/api/meta?url=https://example.com/post', { headers: { cookie: app.cookie } }));
  assert.equal((await res.json()).meta.title, 'Destination title');
});
