import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { createApp } from '../src/app.js';
import { createMemoryRedis } from '../src/memory-redis.js';
import { imageSize, parseMeta } from '../src/meta.js';

// The first bytes of a 1200×630 PNG: signature, then the IHDR chunk.
function pngHeader(width, height) {
  const b = new Uint8Array(24);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(b.buffer).setUint32(16, width);
  new DataView(b.buffer).setUint32(20, height);
  return b;
}

const SLACKBOT = 'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)';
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
    if (url.endsWith('.png')) return new Response(pngHeader(1200, 630), { headers: { 'content-type': 'image/png', 'content-length': '48000' } });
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

async function crawl(path, ua = IMESSAGE) {
  return (await app(new Request(`https://mre.to${path}`, { headers: { 'user-agent': ua } }))).text();
}

const meta = (html, name) => html.match(new RegExp(`<meta (?:property|name)="${name}" content="([^"]*)">`))?.[1];

test('parses preview tags, resolving relative images and entities', () => {
  assert.deepEqual(parseMeta(DESTINATION, 'https://example.com/post'), {
    title: 'Destination title',
    description: 'Destination description',
    image: 'https://example.com/cover.png',
    imageAlt: undefined,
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

test("the destination's preview and image size are cached, and plain redirects never fetch them", async () => {
  await create({ slug: 'plain', url: 'https://example.com/plain' });
  await create({ slug: 'c', url: 'https://example.com/post', preview: { title: 'x' } });
  await crawl('/plain', SLACKBOT); // Slack follows the redirect itself
  await crawl('/c');
  await crawl('/c');
  assert.deepEqual(fetches, ['https://example.com/post', 'https://example.com/cover.png']);
});

test('states the image size and type so WhatsApp shows it on the first share', async () => {
  await create({ slug: 'wa', url: 'https://example.com/post', preview: { title: 'Hi' } });
  const html = await crawl('/wa');
  assert.equal(meta(html, 'og:image:width'), '1200');
  assert.equal(meta(html, 'og:image:height'), '630');
  assert.equal(meta(html, 'og:image:type'), 'image/png');
  assert.equal(meta(html, 'og:image:secure_url'), 'https://example.com/cover.png');
  assert.equal(meta(html, 'og:image:alt'), 'Hi');
});

test('reads sizes from PNG, GIF, WebP and JPEG headers', () => {
  assert.deepEqual(imageSize(pngHeader(800, 418)), { type: 'image/png', width: 800, height: 418 });
  const gif = Uint8Array.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x40, 0x01, 0xf0, 0x00]);
  assert.deepEqual(imageSize(gif), { type: 'image/gif', width: 320, height: 240 });
  // JPEG: SOI, an APP0 segment (length 16), then SOF0 with height 630, width 1200.
  const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, ...new Array(14).fill(0), 0xff, 0xc0, 0x00, 0x11, 0x08, 0x02, 0x76, 0x04, 0xb0, 0x03]);
  assert.deepEqual(imageSize(jpeg), { type: 'image/jpeg', width: 1200, height: 630 });
  assert.equal(imageSize(new TextEncoder().encode('<svg/>')), null);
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
