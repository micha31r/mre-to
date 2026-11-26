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
    imageAlt: image ? clean(tags['og:image:alt'] || tags['twitter:image:alt'], 300) : undefined,
    siteName: clean(tags['og:site_name'], 100),
  };
}

// ---------- Images ----------
//
// WhatsApp and Facebook only show an image on the first share if the page
// states its width and height; otherwise they fetch it in the background and
// the first preview has none. WhatsApp also skips images over ~600 KB. So we
// fetch the start of the image once, read its size from the file header, and
// cache that.

const IMAGE_CACHE_SECONDS = 24 * 60 * 60;
const IMAGE_HEAD_BYTES = 256 * 1024;

const be16 = (b, i) => (b[i] << 8) | b[i + 1];
const le16 = (b, i) => b[i] | (b[i + 1] << 8);
const be32 = (b, i) => ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
const le24 = (b, i) => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16);

// Width and height from the first bytes of a PNG, JPEG, GIF or WebP file.
export function imageSize(b) {
  if (b.length >= 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) {
    return { type: 'image/png', width: be32(b, 16), height: be32(b, 20) };
  }
  if (b.length >= 10 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) {
    return { type: 'image/gif', width: le16(b, 6), height: le16(b, 8) };
  }
  if (b.length >= 30 && String.fromCharCode(...b.slice(0, 4)) === 'RIFF' && String.fromCharCode(...b.slice(8, 12)) === 'WEBP') {
    const chunk = String.fromCharCode(...b.slice(12, 16));
    if (chunk === 'VP8 ') return { type: 'image/webp', width: le16(b, 26) & 0x3fff, height: le16(b, 28) & 0x3fff };
    if (chunk === 'VP8L') {
      const bits = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24);
      return { type: 'image/webp', width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
    if (chunk === 'VP8X') return { type: 'image/webp', width: le24(b, 24) + 1, height: le24(b, 27) + 1 };
  }
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) return { type: 'image/jpeg' };
      const marker = b[i + 1];
      // Start-of-frame markers hold the dimensions (C4, C8 and CC aren't frames).
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { type: 'image/jpeg', height: be16(b, i + 5), width: be16(b, i + 7) };
      }
      i += 2 + be16(b, i + 2);
    }
    return { type: 'image/jpeg' };
  }
  return null;
}

async function fetchImageInfo(url, fetchImpl) {
  const res = await fetchImpl(url, {
    redirect: 'follow',
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { 'User-Agent': USER_AGENT, Accept: 'image/*' },
  });
  if (!res.ok) {
    res.body?.cancel().catch(() => {});
    return { ok: false, status: res.status };
  }
  const reader = res.body.getReader();
  const chunks = [];
  let read = 0;
  while (read < IMAGE_HEAD_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    read += value.length;
    if (imageSize(concat(chunks))?.width) break;
  }
  reader.cancel().catch(() => {});
  const size = imageSize(concat(chunks)) ?? {};
  const length = Number(res.headers.get('content-length')) || undefined;
  return {
    ok: true,
    type: size.type ?? ((res.headers.get('content-type') ?? '').split(';')[0].trim() || undefined),
    width: size.width || undefined,
    height: size.height || undefined,
    bytes: length,
  };
}

function concat(chunks) {
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let i = 0;
  for (const c of chunks) {
    out.set(c, i);
    i += c.length;
  }
  return out;
}

// Never throws; an image that can't be read just has no known size.
export async function imageInfo(url, { redis, fetch: fetchImpl }) {
  const key = `img:${url}`;
  if (redis) {
    try {
      const cached = await redis.command('GET', key);
      if (cached) return JSON.parse(cached);
    } catch {
      // Fall through to fetching.
    }
  }
  let info;
  try {
    info = await fetchImageInfo(url, fetchImpl);
  } catch {
    info = { ok: false };
  }
  if (redis) {
    await redis.command('SET', key, JSON.stringify(info), 'EX', info.ok ? IMAGE_CACHE_SECONDS : FAILURE_CACHE_SECONDS).catch(() => {});
  }
  return info;
}

// Why an image might not show in WhatsApp, or null if it looks fine.
export function imageWarning(info) {
  if (!info) return null;
  if (!info.ok) return "The image couldn't be loaded, so apps won't show it.";
  if (info.type && !/^image\/(jpeg|png|gif|webp)$/.test(info.type)) return `${info.type} images often don't show; use JPEG or PNG.`;
  if (info.bytes && info.bytes > 600 * 1024) return `The image is ${Math.round(info.bytes / 1024)} KB; WhatsApp skips images over about 600 KB.`;
  if (info.width && info.height && (info.width < 200 || info.height < 200)) return `The image is only ${info.width}×${info.height}; most apps want at least 300 px wide.`;
  return null;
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
  const image = override.noImage ? undefined : override.image || destination.image;
  return {
    title: override.title || destination.title,
    description: override.description || destination.description,
    image,
    imageAlt: image && image === destination.image ? destination.imageAlt : undefined,
  };
}
