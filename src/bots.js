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
