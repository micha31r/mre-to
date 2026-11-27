import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { createApp } from '../src/app.js';
import { createMemoryRedis } from '../src/memory-redis.js';

const ORIGIN = 'https://mre.to';
const BROWSER = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1';
const SLACKBOT = 'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)';
const LINKEDIN = 'LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)';
const IMESSAGE = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_11_1) AppleWebKit/601.2.4 (KHTML, like Gecko) Version/9.0.1 Safari/601.2.4 facebookexternalhit/1.1 Facebot Twitterbot/1.0';

let app, pending, clock, cookie;

beforeEach(() => {
  pending = [];
  clock = Date.parse('2026-11-27T00:00:00Z');
  cookie = '';
  app = createApp({
    env: { ADMIN_PASSWORD: 'hunter2', SESSION_SECRET: 'test-secret' },
    redis: createMemoryRedis(),
    waitUntil: (p) => pending.push(p),
    now: () => clock,
  });
});

async function settle() {
  await Promise.all(pending.splice(0));
}

function request(path, { method = 'GET', ua = BROWSER, headers = {}, body, form } = {}) {
  const init = { method, headers: { 'user-agent': ua, 'accept-language': 'en-AU', 'x-forwarded-proto': 'https', host: 'mre.to', ...headers } };
  if (cookie) init.headers.cookie = cookie;
  if (body !== undefined) {
    init.body = JSON.stringify(body);
    init.headers['content-type'] = 'application/json';
  }
  if (form) init.body = new URLSearchParams(form);
  return app(new Request(`${ORIGIN}${path}`, init));
}

async function login() {
  const res = await request('/admin/api/login', { method: 'POST', body: { password: 'hunter2' }, headers: { origin: ORIGIN } });
  assert.equal(res.status, 200);
  cookie = res.headers.get('set-cookie').split(';')[0];
}

async function create(link) {
  const res = await request('/admin/api/links', { method: 'POST', body: link, headers: { origin: ORIGIN } });
  return { status: res.status, data: await res.json() };
}

async function stats(slug) {
  const res = await request(`/admin/api/link?slug=${encodeURIComponent(slug)}`);
  return (await res.json()).stats;
}

describe('home page', () => {
  test('redirects to michaelren.dev until changed', async () => {
    const res = await request('/');
    assert.equal(res.status, 302);
    assert.equal(res.headers.get('location'), 'https://michaelren.dev/');
  });

  test('can be changed and reset from the admin API', async () => {
    await login();
    const put = await request('/admin/api/link?slug=', { method: 'PUT', body: { url: 'https://example.com/' }, headers: { origin: ORIGIN } });
    assert.equal(put.status, 200);
    assert.equal((await request('/')).headers.get('location'), 'https://example.com/');

    const list = await (await request('/admin/api/links')).json();
    assert.equal(list.links.filter((i) => i.link.slug === '').length, 1);

    await request('/admin/api/link?slug=', { method: 'DELETE', headers: { origin: ORIGIN } });
    assert.equal((await request('/')).headers.get('location'), 'https://michaelren.dev/');
  });
});

describe('short links', () => {
  test('unknown slugs are a 404 that search engines are told not to index', async () => {
    const res = await request('/nope');
    assert.equal(res.status, 404);
    assert.match(res.headers.get('x-robots-tag'), /noindex/);
  });

  test('redirects, case-insensitively, passing query params but not ?code=', async () => {
    await login();
    assert.equal((await create({ slug: 'In', url: 'https://linkedin.com/in/m-ren/?a=1' })).status, 201);
    const res = await request('/IN/?a=2&utm_source=x&code=card');
    assert.equal(res.status, 302);
    assert.equal(res.headers.get('location'), 'https://linkedin.com/in/m-ren/?a=2&utm_source=x');
    assert.equal(res.headers.get('cache-control'), 'no-store');
  });

  test('counts human clicks with referrer, country and source, but not bots', async () => {
    await login();
    await create({ slug: 'gh', url: 'https://github.com/micha31r' });
    await request('/gh?code=poster', { headers: { referer: 'https://www.linkedin.com/feed', 'x-vercel-ip-country': 'AU' } });
    await request('/gh');
    await request('/gh', { ua: IMESSAGE });
    await request('/gh', { method: 'HEAD' });
    await settle();
    const s = await stats('gh');
    assert.equal(s.total, 2);
    assert.deepEqual(s.referrers, { 'linkedin.com': 1, direct: 1 });
    assert.deepEqual(s.countries, { AU: 1, '??': 1 });
    assert.deepEqual(s.sources, { poster: 1, Direct: 1 });
    assert.deepEqual(s.daily, { '2026-11-27': 2 });
    // The clock is 2026-11-27T00:00Z, which is 11am in Melbourne.
    assert.equal(s.today, '2026-11-27');
    assert.deepEqual(s.hourly, { 11: 2 });
    assert.equal(s.lastClick, clock);
  });

  test('crawlers follow the redirect unless the link has a custom preview', async () => {
    await login();
    await create({ slug: 'a', url: 'https://example.com/a' });
    await create({ slug: 'b', url: 'https://example.com/b', preview: { title: 'My <talk>', image: 'https://example.com/i.png' } });
    assert.equal((await request('/a', { ua: SLACKBOT })).status, 302);

    const res = await request('/b', { ua: IMESSAGE });
    assert.equal(res.status, 200);
    const body = await res.text();
    assert.match(body, /<meta property="og:title" content="My &lt;talk&gt;">/);
    assert.match(body, /<meta property="og:image" content="https:\/\/example.com\/i.png">/);
    assert.match(body, /summary_large_image/);
    assert.match(body, /<link rel="canonical" href="https:\/\/mre.to\/b">/);
    // No meta refresh: crawlers that follow it would link to the destination instead.
    assert.doesNotMatch(body, /http-equiv="refresh"/);
    // People still get a plain redirect.
    assert.equal((await request('/b')).status, 302);
  });

  test('crawlers without a custom preview, LinkedIn included, get the plain redirect', async () => {
    await login();
    await create({ slug: 'plain', url: 'https://example.com/post' });
    for (const ua of [LINKEDIN, IMESSAGE, SLACKBOT]) assert.equal((await request('/plain', { ua })).status, 302, ua);
    // Crawler visits aren't clicks.
    await settle();
    assert.equal((await stats('plain')).total, 0);
  });

  test('expired links are gone', async () => {
    await login();
    await create({ slug: 'old', url: 'https://example.com/', expiresAt: clock + 1000 });
    assert.equal((await request('/old')).status, 302);
    clock += 2000;
    assert.equal((await request('/old')).status, 410);
  });

  test('password-protected links ask first and never leak the destination', async () => {
    await login();
    await create({ slug: 'secret', url: 'https://example.com/hidden', protected: true, password: 'open sesame' });
    cookie = '';

    const page = await request('/secret');
    assert.equal(page.status, 200);
    assert.doesNotMatch(await page.text(), /example\.com/);

    const crawler = await request('/secret', { ua: IMESSAGE });
    assert.doesNotMatch(await crawler.text(), /example\.com/);

    const wrong = await request('/secret', { method: 'POST', form: { password: 'nope' } });
    assert.equal(wrong.status, 401);

    const right = await request('/secret?ref=1', { method: 'POST', form: { password: 'open sesame' } });
    assert.equal(right.status, 303);
    assert.equal(right.headers.get('location'), 'https://example.com/hidden?ref=1');

    await login();
    await settle();
    assert.equal((await stats('secret')).total, 1);
  });

  test('unlock attempts are rate limited', async () => {
    await login();
    await create({ slug: 'locked', url: 'https://example.com/', protected: true, password: 'pw' });
    for (let i = 0; i < 10; i++) await request('/locked', { method: 'POST', form: { password: 'x' } });
    assert.equal((await request('/locked', { method: 'POST', form: { password: 'pw' } })).status, 429);
  });

  test('works when the function sees the rewritten /api?__path= URL', async () => {
    await login();
    await create({ slug: 'talks/2026', url: 'https://example.com/talk' });
    const res = await request('/api?__path=talks/2026&x=1');
    assert.equal(res.headers.get('location'), 'https://example.com/talk?x=1');
    assert.equal((await request('/api?__path=')).headers.get('location'), 'https://michaelren.dev/');
  });
});

describe('admin', () => {
  test('the page loads, but the API needs a session', async () => {
    const page = await request('/admin');
    assert.equal(page.status, 200);
    assert.match(page.headers.get('x-robots-tag'), /noindex/);
    assert.match(await page.text(), /<title>mre.to admin<\/title>/);
    assert.equal((await request('/admin/api/links')).status, 401);
    assert.equal((await request('/admin/api/link?slug=x', { method: 'DELETE', headers: { origin: ORIGIN } })).status, 401);
  });

  test('rejects the wrong password and rate limits sign-in', async () => {
    for (let i = 0; i < 10; i++) {
      const res = await request('/admin/api/login', { method: 'POST', body: { password: 'guess' } });
      assert.equal(res.status, 401);
    }
    assert.equal((await request('/admin/api/login', { method: 'POST', body: { password: 'hunter2' } })).status, 429);
  });

  test('sessions are HttpOnly, Secure, scoped to /admin, and forged cookies fail', async () => {
    const res = await request('/admin/api/login', { method: 'POST', body: { password: 'hunter2' } });
    const setCookie = res.headers.get('set-cookie');
    assert.match(setCookie, /HttpOnly/);
    assert.match(setCookie, /Secure/);
    assert.match(setCookie, /SameSite=Strict/);
    assert.match(setCookie, /Path=\/admin/);
    cookie = 'mre_admin=9999999999.forged';
    assert.equal((await request('/admin/api/session')).status, 401);
  });

  test('blocks cross-site writes', async () => {
    await login();
    const res = await request('/admin/api/links', { method: 'POST', body: { url: 'https://evil.example/' }, headers: { origin: 'https://evil.example' } });
    assert.equal(res.status, 403);
  });

  test('accepts bare domains like google.com and stores them with https://', async () => {
    await login();
    const { status, data } = await create({ slug: 'g', url: 'google.com/search?q=hi', preview: { image: 'cdn.example.com/a.png' } });
    assert.equal(status, 201);
    assert.equal(data.link.url, 'https://google.com/search?q=hi');
    assert.equal(data.link.preview.image, 'https://cdn.example.com/a.png');
    assert.equal((await request('/g')).headers.get('location'), 'https://google.com/search?q=hi');
    assert.equal((await create({ slug: 'h', url: 'http://example.com' })).data.link.url, 'http://example.com');
    for (const bad of ['javascript:alert(1)', 'mailto:me@example.com', 'ftp://example.com', 'google', 'user:pw@example.com']) {
      assert.equal((await create({ slug: 'bad', url: bad })).status, 400, bad);
    }
  });

  test('saves share codes normalised, and counts ?code= clicks against them', async () => {
    await login();
    const { status, data } = await create({ slug: 'talk', url: 'example.com', codes: ['Poster', 'poster', 'LinkedIn Bio', 'bad code!', ''] });
    assert.equal(status, 201);
    assert.deepEqual(data.link.codes, ['poster', 'linkedin-bio', 'bad-code']);
    await request('/talk?code=POSTER');
    await request('/talk?code=linkedin-bio');
    await request('/talk?code=made-up');
    await settle();
    assert.deepEqual((await stats('talk')).sources, { poster: 1, 'linkedin-bio': 1, 'made-up': 1 });
    // Clearing them removes the field.
    const put = await request('/admin/api/link?slug=talk', { method: 'PUT', body: { slug: 'talk', url: 'example.com', codes: [] }, headers: { origin: ORIGIN } });
    assert.equal((await put.json()).link.codes, undefined);
  });

  test('saves UTM presets: source required, tidied, no duplicates', async () => {
    await login();
    const { data } = await create({
      slug: 'u',
      url: 'example.com',
      utms: [
        { source: 'linkedin', medium: 'social', campaign: 'launch 2026', content: 'bio' },
        { source: 'linkedin', medium: 'social', campaign: 'launch 2026', content: 'bio' },
        { source: 'linkedin', medium: 'social', campaign: 'launch 2026', content: 'post' },
        { source: 'newsletter<script>', medium: '' },
        { medium: 'no source' },
      ],
    });
    assert.deepEqual(data.link.utms, [
      { source: 'linkedin', medium: 'social', campaign: 'launch 2026', content: 'bio' },
      { source: 'linkedin', medium: 'social', campaign: 'launch 2026', content: 'post' },
      { source: 'newsletterscript' },
    ]);
  });

  test('the revision goes up on clicks and link changes, not on crawler visits', async () => {
    await login();
    const revision = async () => (await (await request('/admin/api/revision')).json()).revision;
    assert.equal(await revision(), 0);
    await create({ slug: 'r', url: 'example.com' });
    assert.equal(await revision(), 1);
    await request('/r');
    await settle();
    assert.equal(await revision(), 2);
    await request('/r', { ua: SLACKBOT });
    await settle();
    assert.equal(await revision(), 2);
    await request('/admin/api/link?slug=r', { method: 'PUT', body: { slug: 'r2', url: 'example.com' }, headers: { origin: ORIGIN } });
    assert.equal(await revision(), 3);
    await request('/admin/api/link?slug=r2', { method: 'DELETE', headers: { origin: ORIGIN } });
    assert.equal(await revision(), 4);
    cookie = '';
    assert.equal((await request('/admin/api/revision')).status, 401);
  });

  test("doesn't count scanners, prefetches or clients without Accept-Language, but still redirects them", async () => {
    await login();
    await create({ slug: 's', url: 'example.com' });
    const cases = [
      { headers: { 'accept-language': '' } },
      { headers: { 'sec-purpose': 'prefetch' } },
      { headers: { 'sec-fetch-dest': 'empty', 'sec-fetch-mode': 'cors' } },
      { ua: 'Mozilla/5.0 (Windows NT 10.0; Microsoft Outlook 16.0; ms-office; MSOffice 16)' },
      { ua: 'Mozilla/5.0 Proofpoint URL Defense' },
    ];
    for (const c of cases) assert.equal((await request('/s', c)).status, 302, JSON.stringify(c));
    await request('/s', { headers: { 'sec-fetch-dest': 'document', 'sec-fetch-mode': 'navigate' } }); // a real browser
    await settle();
    assert.equal((await stats('s')).total, 1);
  });

  test('counts each visitor once per link per day, next to total clicks', async () => {
    await login();
    await create({ slug: 'v', url: 'example.com' });
    const as = (ip, ua = BROWSER) => request('/v', { ua, headers: { 'x-forwarded-for': ip } });
    await as('1.1.1.1');
    await as('1.1.1.1');
    await as('1.1.1.1', 'Mozilla/5.0 (Macintosh) Safari/605.1.15');
    await as('2.2.2.2');
    await settle();
    let s = await stats('v');
    assert.equal(s.total, 4);
    assert.equal(s.visitors, 3);
    assert.deepEqual(s.dailyVisitors, { '2026-11-27': 3 });
    // Every breakdown also exists in visitors.
    assert.deepEqual(s.visitorsBy.sources, { Direct: 3 });
    assert.deepEqual(s.sources, { Direct: 4 });
    assert.deepEqual(s.visitorsBy.hourly, { 11: 3 });
    assert.deepEqual(s.hourly, { 11: 4 });
    assert.deepEqual(s.visitorsBy.countries, { '??': 3 });
    clock += 86400000; // next day: the same person counts again
    await as('1.1.1.1');
    await settle();
    s = await stats('v');
    assert.equal(s.visitors, 4);
  });

  test('reset clears every link\'s stats but keeps the links', async () => {
    await login();
    await create({ slug: 'x', url: 'example.com' });
    await request('/x');
    await request('/');
    await settle();
    // Needs the admin password, not the authenticator code.
    assert.equal((await request('/admin/api/reset-stats', { method: 'POST', headers: { origin: ORIGIN } })).status, 403);
    assert.equal((await request('/admin/api/reset-stats', { method: 'POST', body: { password: 'nope' }, headers: { origin: ORIGIN } })).status, 403);
    assert.equal((await stats('x')).total, 1);
    const reset = await request('/admin/api/reset-stats', { method: 'POST', body: { password: 'hunter2' }, headers: { origin: ORIGIN } });
    assert.equal(reset.status, 200);
    const s = await stats('x');
    assert.equal(s.total, 0);
    assert.deepEqual(s.hourly, {});
    assert.equal((await stats('')).total, 0);
    assert.equal((await request('/x')).status, 302);
    // Visitors start over too.
    await settle();
    assert.equal((await stats('x')).visitors, 1);
    cookie = '';
    assert.equal((await request('/admin/api/reset-stats', { method: 'POST', body: { password: 'hunter2' }, headers: { origin: ORIGIN } })).status, 401);
  });

  test('reset password attempts share the sign-in limit', async () => {
    await login(); // 1 attempt
    for (let i = 0; i < 9; i++) await request('/admin/api/reset-stats', { method: 'POST', body: { password: 'guess' }, headers: { origin: ORIGIN } });
    const res = await request('/admin/api/reset-stats', { method: 'POST', body: { password: 'hunter2' }, headers: { origin: ORIGIN } });
    assert.equal(res.status, 429);
  });

  test('validates slugs and destinations', async () => {
    await login();
    assert.equal((await create({ slug: 'admin/x', url: 'https://example.com' })).status, 400);
    assert.equal((await create({ slug: 'robots.txt', url: 'https://example.com' })).status, 400);
    assert.equal((await create({ slug: 'has space', url: 'https://example.com' })).status, 400);
    assert.equal((await create({ slug: 'ok', url: 'javascript:alert(1)' })).status, 400);
    assert.equal((await create({ slug: 'ok', url: 'https://example.com' })).status, 201);
    assert.equal((await create({ slug: 'OK', url: 'https://example.com' })).status, 409);
  });

  test('a blank slug gets a random one', async () => {
    await login();
    const { status, data } = await create({ url: 'https://example.com' });
    assert.equal(status, 201);
    assert.match(data.link.slug, /^[a-z2-9]{5}$/);
  });

  test('renaming keeps stats; the password hash is never sent to the page', async () => {
    await login();
    await create({ slug: 'one', url: 'https://example.com/', protected: true, password: 'pw' });
    cookie = '';
    await request('/one', { method: 'POST', form: { password: 'pw' } });
    await settle();
    await login();

    const put = await request('/admin/api/link?slug=one', {
      method: 'PUT',
      body: { slug: 'two', url: 'https://example.com/2', protected: true, password: '' },
      headers: { origin: ORIGIN },
    });
    assert.equal(put.status, 200);
    const { link } = await put.json();
    assert.equal(link.protected, true);
    assert.equal(link.passwordHash, undefined);

    assert.equal((await request('/one')).status, 404);
    assert.equal((await stats('two')).total, 1);
    // Password kept when left blank.
    cookie = '';
    assert.equal((await request('/two', { method: 'POST', form: { password: 'pw' } })).status, 303);

    await login();
    const list = await (await request('/admin/api/links')).json();
    assert.ok(list.links.every((i) => !('passwordHash' in i.link)));
  });

  test('deleting removes the link and its stats', async () => {
    await login();
    await create({ slug: 'bye', url: 'https://example.com/' });
    await request('/bye');
    await settle();
    await request('/admin/api/link?slug=bye', { method: 'DELETE', headers: { origin: ORIGIN } });
    assert.equal((await request('/bye')).status, 404);
    await create({ slug: 'bye', url: 'https://example.com/' });
    assert.equal((await stats('bye')).total, 0);
  });
});

test('the dev-only no-password option signs in without a password, and is off by default', async () => {
  const devApp = createApp({ env: { ADMIN_PASSWORD: 'hunter2', SESSION_SECRET: 's' }, redis: createMemoryRedis(), devNoPassword: true });
  const res = await devApp(new Request('https://mre.to/admin/api/login', { method: 'POST', body: '{}' }));
  assert.equal(res.status, 200);
  const signedOut = await devApp(new Request('https://mre.to/admin/api/session'));
  assert.equal((await signedOut.json()).devNoPassword, true);

  const prodApp = createApp({ env: { ADMIN_PASSWORD: 'hunter2', SESSION_SECRET: 's', DEV_NO_PASSWORD: '1', devNoPassword: 'true' }, redis: createMemoryRedis() });
  assert.equal((await prodApp(new Request('https://mre.to/admin/api/login', { method: 'POST', body: '{}' }))).status, 401);
});
