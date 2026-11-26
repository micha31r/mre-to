// Click tracking: always into Redis, and optionally to Google Analytics 4
// through the Measurement Protocol (a redirect never loads a page, so the GA
// script tag can't run). Both happen after the redirect has been sent.

import { deviceType } from './bots.js';
import { parseCookies } from './http.js';
import { recordClick } from './store.js';

const GA_ENDPOINT = 'https://www.google-analytics.com/mp/collect';
const CLIENT_ID_COOKIE = 'cid';

function header(request, name) {
  const value = request.headers.get(name);
  if (!value) return undefined;
  try {
    return decodeURIComponent(value); // Vercel URL-encodes city names
  } catch {
    return value;
  }
}

function referrerHost(request) {
  try {
    return new URL(request.headers.get('referer')).hostname.replace(/^www\./, '').slice(0, 100);
  } catch {
    return 'direct';
  }
}

// YYYY-MM-DD in the owner's time zone, so "today" in the admin page matches their day.
function dayIn(timeZone, now) {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone }).format(now);
  } catch {
    return new Date(now).toISOString().slice(0, 10);
  }
}

// `?code=` tags where a link was shared (e.g. ?code=poster). It's counted, not forwarded.
export function sourceCode(url) {
  return (url.searchParams.get('code') ?? '').replace(/[^\w.-]/g, '').slice(0, 50) || undefined;
}

export function trackClick({ request, url, response, slug, shortUrl, target, ctx }) {
  const { env, redis, waitUntil } = ctx;
  const now = ctx.now();
  const country = request.headers.get('x-vercel-ip-country') || '??';
  const source = sourceCode(url);

  waitUntil(
    recordClick(redis, slug, {
      now,
      day: dayIn(env.STATS_TIMEZONE || 'Australia/Melbourne', now),
      referrer: referrerHost(request),
      country,
      source,
    }).catch((err) => console.error('Failed to record click', err)),
  );

  const measurementId = env.GA_MEASUREMENT_ID;
  const apiSecret = env.GA_MEASUREMENT_PROTOCOL_API_SECRET;
  if (!measurementId || !apiSecret) return;

  // A first-party cookie so repeat visits count as the same GA user.
  let clientId = parseCookies(request)[CLIENT_ID_COOKIE];
  if (!/^[\w.-]{1,64}$/.test(clientId ?? '')) {
    clientId = crypto.randomUUID();
    response.headers.append('Set-Cookie', `${CLIENT_ID_COOKIE}=${clientId}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax; Secure`);
  }

  const userAgent = request.headers.get('user-agent') ?? '';
  const language = (request.headers.get('accept-language') ?? '').split(',')[0] || 'unknown';
  const referrer = request.headers.get('referer') ?? '';
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim();
  const params = {
    slug: slug || '/',
    destination: target,
    page_location: shortUrl,
    page_referrer: referrer,
    language,
    device_type: deviceType(userAgent),
    country,
    region: header(request, 'x-vercel-ip-country-region'),
    city: header(request, 'x-vercel-ip-city'),
    tracking_code: source ?? '',
    engagement_time_msec: 1,
  };

  const payload = {
    client_id: clientId,
    ...(ip && { ip_override: ip }),
    user_properties: {
      language: { value: language },
      device_type: { value: params.device_type },
      country: { value: country },
    },
    events: [{ name: 'shortlink_click', params }],
  };

  waitUntil(
    fetch(`${GA_ENDPOINT}?measurement_id=${encodeURIComponent(measurementId)}&api_secret=${encodeURIComponent(apiSecret)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
      .then((res) => res.ok || console.warn('GA event failed', res.status))
      .catch((err) => console.warn('GA event error', err)),
  );
}
