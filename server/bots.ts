// iMessage calls itself both facebookexternalhit and Twitterbot.
const BOT_NAMES = [
  "axios",
  "bluesky",
  "bot\\b",
  "cardyb",
  "crawl",
  "curl/",
  "embedly",
  "facebookexternalhit",
  "facebot",
  "go-http-client",
  "headless",
  "iframely",
  "lighthouse",
  "mastodon",
  "node-fetch",
  "nuzzel",
  "okhttp",
  "outbrain",
  "pinterest",
  "preview",
  "python-requests",
  "quora link",
  "skypeuri",
  "slurp",
  "spider",
  "telegram",
  "tumblr",
  "vkshare",
  "wget/",
  "whatsapp",
];

const BOTS = new RegExp(BOT_NAMES.join("|"), "i");

/**
 * Whether a visitor is a program, such as one that makes the preview of a link in a chat.
 */
export function isBot(request: Request): boolean {
  const userAgent = request.headers.get("user-agent") ?? "";
  return userAgent === "" || BOTS.test(userAgent);
}
