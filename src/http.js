// Small helpers for building responses and reading requests.

export const NO_STORE = { 'Cache-Control': 'no-store' };

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

export function html(body, status = 200, headers = {}) {
  return new Response(body, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', ...NO_STORE, ...headers } });
}

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', ...NO_STORE, ...headers } });
}

export function redirect(location, status = 302) {
  return new Response(null, { status, headers: { Location: location, ...NO_STORE } });
}

export function parseCookies(request) {
  const cookies = {};
  for (const part of (request.headers.get('cookie') ?? '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) cookies[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return cookies;
}

// Vercel sets x-forwarded-for to the real client IP and doesn't pass on spoofed values.
export function clientIp(request) {
  return (request.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || request.headers.get('x-real-ip') || 'unknown';
}

export function isHttps(request, url) {
  return (request.headers.get('x-forwarded-proto') ?? url.protocol.replace(':', '')) === 'https';
}

// The origin visitors see, e.g. https://mre.to.
export function publicOrigin(request, url) {
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? url.host;
  return `${isHttps(request, url) ? 'https' : 'http'}://${host}`;
}
