// Link-preview crawlers and other bots, by user agent. iMessage sends
// "facebookexternalhit ... Twitterbot", so it is covered by those two.
const BOT = /bot\b|bot\/|crawler|spider|crawl|slurp|preview|facebookexternalhit|facebot|embedly|iframely|whatsapp|telegram|skypeuri|vkshare|pinterest|bitlybot|outbrain|quora link|nuzzel|tumblr|mastodon|bluesky|cardyb|headless|lighthouse|curl\/|wget\/|python-requests|go-http-client|okhttp|axios|node-fetch|^$/i;

export function isBot(userAgent) {
  return BOT.test(userAgent ?? '');
}

export function deviceType(userAgent) {
  if (isBot(userAgent)) return 'bot';
  if (/ipad|tablet|kindle|silk|playbook|(android(?!.*mobile))/i.test(userAgent)) return 'tablet';
  if (/mobi|iphone|ipod|android|blackberry|opera mini|iemobile/i.test(userAgent)) return 'mobile';
  return 'desktop';
}

// Security scanners and link checkers that pose as browsers: email gateways
// open links before the recipient does, Office checks links in documents.
const SCANNER = /Microsoft Office|ms-office|MSOffice|Outlook-iOS-Android|BingPreview|Barracuda|Proofpoint|Mimecast|Symantec|TrendMicro|Trend Micro|Forcepoint|Sophos|Zscaler|Bitdefender|SafeLinks|validator|uptime|pingdom/i;

// Whether a request that gets the redirect should count as a click. Real
// browsers navigating to a link send Accept-Language, and (where they send
// fetch metadata at all) a document navigation. Scanners, prefetches and
// scripts usually don't. They're still redirected, just not counted.
export function isCountableVisit(request) {
  const h = request.headers;
  if (!h.get('accept-language')) return false;
  if (/prefetch|prerender/i.test(`${h.get('sec-purpose') ?? ''} ${h.get('purpose') ?? ''} ${h.get('x-moz') ?? ''}`)) return false;
  const dest = h.get('sec-fetch-dest');
  if (dest && dest !== 'document') return false;
  const mode = h.get('sec-fetch-mode');
  if (mode && mode !== 'navigate') return false;
  return !SCANNER.test(h.get('user-agent') ?? '');
}
