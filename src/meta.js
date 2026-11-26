// Reads a destination page's own preview (Open Graph / Twitter tags), so a
// link can override just some of it: e.g. a custom title, but the
// destination's description and image. Results are cached in Redis.

const CACHE_SECONDS = 6 * 60 * 60;
const FAILURE_CACHE_SECONDS = 10 * 60;
const TIMEOUT_MS = 3000;
const MAX_BYTES = 512 * 1024;
// Some sites only serve preview tags to known link-preview crawlers.
const USER_AGENT = 'Mozilla/5.0 (compatible; mre.to-preview/1.0; +https://mre.to) facebookexternalhit/1.1';

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code) => {
    if (code[0] === '#') {
      const n = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n <= 0x10ffff ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[code.toLowerCase()] ?? m;
  });
}

function attrs(tag) {
  const out = {};
  for (const [, name, , dq, sq, bare] of tag.matchAll(/([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
    out[name.toLowerCase()] = decodeEntities(dq ?? sq ?? bare ?? '');
  }
  return out;
}

const clean = (s, max) => (s ? s.replace(/\s+/g, ' ').trim().slice(0, max) || undefined : undefined);

// Pulls title, description and image out of a page's <head>.
export function parseMeta(html, baseUrl) {
  const tags = {};
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    const a = attrs(tag);
    const key = (a.property || a.name || '').toLowerCase();
    if (key && a.content !== undefined && !(key in tags)) tags[key] = a.content;
  }
  const titleTag = html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1];
  let image = tags['og:image'] || tags['og:image:url'] || tags['og:image:secure_url'] || tags['twitter:image'] || tags['twitter:image:src'];
  try {
    image = image ? new URL(image.trim(), baseUrl).toString() : undefined;
    if (image && !/^https?:/.test(image)) image = undefined;
  } catch {
    image = undefined;
  }
  return {
    title: clean(tags['og:title'] || tags['twitter:title'] || (titleTag && decodeEntities(titleTag)), 200),
    description: clean(tags['og:description'] || tags['twitter:description'] || tags.description, 500),
    image,
    siteName: clean(tags['og:site_name'], 100),
  };
}

async function readHead(res) {
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let html = '';
  let bytes = 0;
  while (bytes < MAX_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.length;
    html += decoder.decode(value, { stream: true });
    if (/<\/head>/i.test(html)) break; // preview tags live in <head>
  }
  reader.cancel().catch(() => {});
  return html;
}

export async function fetchMeta(url, fetchImpl = fetch) {
  const res = await fetchImpl(url, {
    redirect: 'follow',
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml', 'Accept-Language': 'en' },
  });
  if (!res.ok || !(res.headers.get('content-type') ?? '').includes('html')) {
    res.body?.cancel().catch(() => {});
    return {};
  }
  return parseMeta(await readHead(res), res.url || url);
}

// The destination's preview, from cache or fetched. Never throws: a page
// that can't be read just has no preview of its own.
export async function destinationMeta(url, { redis, fetch: fetchImpl }) {
  const key = `meta:${url}`;
  if (redis) {
    try {
      const cached = await redis.command('GET', key);
      if (cached) return JSON.parse(cached);
    } catch {
      // Fall through to fetching.
    }
  }
  let meta = {};
  let ok = true;
  try {
    meta = await fetchMeta(url, fetchImpl);
  } catch {
    ok = false;
  }
  if (redis) {
    await redis.command('SET', key, JSON.stringify(meta), 'EX', ok ? CACHE_SECONDS : FAILURE_CACHE_SECONDS).catch(() => {});
  }
  return meta;
}

// A link's own preview fields win; anything it leaves blank comes from the
// destination. `noImage` hides the image entirely.
export function mergePreview(override = {}, destination = {}) {
  return {
    title: override.title || destination.title,
    description: override.description || destination.description,
    image: override.noImage ? undefined : override.image || destination.image,
  };
}
