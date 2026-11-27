// Where a click came from, as one readable name ("Google search", "LinkedIn",
// "newsletter"...), plus any campaign, medium, keyword and content tags.
//
// In order of preference:
//   1. ?code=           your own tag for where you shared the link
//   2. ?utm_source=     (or ref, ref_src from X, source, src, via, from, referrer)
//   3. the referrer     named by site: search engines, social networks, email...
//   4. in-app browsers  Instagram, Facebook, LinkedIn etc. often send no
//                       referrer, but say who they are in the user agent
//   5. ad click IDs     gclid → Google Ads, fbclid → Facebook, msclkid, ttclid...
//   6. "Direct"
//
// Also: campaign (utm_campaign/campaign/utm_id), medium (utm_medium), search
// keyword (utm_term/term/keyword) and ad content (utm_content).

// Share codes (?code=poster) are lowercase with dashes, so "Poster" and
// "poster" count together and match the link's saved codes.
export function normalizeCode(value) {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9._-]/g, '')
    .slice(0, 50);
}

// Tag values (utm_source etc.): letters, digits and a little punctuation.
export const cleanParam = (value, max = 50) => (value ?? '').replace(/[^\w .:+-]/g, '').trim().slice(0, max) || undefined;
const clean = cleanParam;

// Hostname patterns → name. Checked in order, so specific hosts come first.
const REFERRERS = [
  [/(^|\.)mail\.google\./, 'Gmail'],
  [/(^|\.)google\./, 'Google search'],
  [/(^|\.)bing\.com$/, 'Bing search'],
  [/(^|\.)duckduckgo\.com$/, 'DuckDuckGo'],
  [/(^|\.)search\.yahoo\.com$|(^|\.)yahoo\.com$/, 'Yahoo search'],
  [/(^|\.)search\.brave\.com$/, 'Brave search'],
  [/(^|\.)ecosia\.org$/, 'Ecosia'],
  [/(^|\.)baidu\.com$/, 'Baidu'],
  [/(^|\.)yandex\./, 'Yandex'],
  [/(^|\.)perplexity\.ai$/, 'Perplexity'],
  [/(^|\.)chatgpt\.com$|(^|\.)openai\.com$/, 'ChatGPT'],
  [/(^|\.)claude\.ai$/, 'Claude'],
  [/(^|\.)linkedin\.com$|^lnkd\.in$/, 'LinkedIn'],
  [/^t\.co$|(^|\.)twitter\.com$|(^|\.)x\.com$/, 'X'],
  [/(^|\.)facebook\.com$|(^|\.)fb\.com$|(^|\.)messenger\.com$/, 'Facebook'],
  [/(^|\.)instagram\.com$/, 'Instagram'],
  [/(^|\.)threads\.(net|com)$/, 'Threads'],
  [/(^|\.)bsky\.app$/, 'Bluesky'],
  [/(^|\.)reddit\.com$/, 'Reddit'],
  [/(^|\.)youtube\.com$|^youtu\.be$/, 'YouTube'],
  [/(^|\.)tiktok\.com$/, 'TikTok'],
  [/^news\.ycombinator\.com$/, 'Hacker News'],
  [/(^|\.)github\.com$/, 'GitHub'],
  [/(^|\.)medium\.com$/, 'Medium'],
  [/(^|\.)substack\.com$/, 'Substack'],
  [/(^|\.)outlook\.(live|office|office365)\.com$/, 'Outlook'],
  [/(^|\.)slack\.com$/, 'Slack'],
  [/(^|\.)discord(app)?\.com$/, 'Discord'],
  [/^t\.me$|(^|\.)telegram\.org$/, 'Telegram'],
  [/(^|\.)whatsapp\.com$/, 'WhatsApp'],
];

// In-app browsers, by user agent.
const APPS = [
  [/Instagram/, 'Instagram'],
  [/FBAN|FBAV|FB_IAB|FBIOS/, 'Facebook'],
  [/LinkedInApp/, 'LinkedIn'],
  [/musical_ly|BytedanceWebview|TikTok/i, 'TikTok'],
  [/Snapchat/, 'Snapchat'],
  [/Twitter/, 'X'],
  [/ Line\//, 'LINE'],
  [/MicroMessenger/, 'WeChat'],
  [/WhatsApp/, 'WhatsApp'],
  [/Threads/, 'Threads'],
];

// Common utm_source spellings → the same names as referrers, so they count together.
const UTM_ALIASES = {
  linkedin: 'LinkedIn',
  twitter: 'X',
  x: 'X',
  facebook: 'Facebook',
  fb: 'Facebook',
  instagram: 'Instagram',
  ig: 'Instagram',
  reddit: 'Reddit',
  youtube: 'YouTube',
  tiktok: 'TikTok',
  github: 'GitHub',
  google: 'Google',
  bing: 'Bing',
  whatsapp: 'WhatsApp',
  slack: 'Slack',
  discord: 'Discord',
  telegram: 'Telegram',
  threads: 'Threads',
  bluesky: 'Bluesky',
  email: 'Email',
  newsletter: 'Newsletter',
};

function fromReferrer(referer) {
  let host;
  try {
    host = new URL(referer).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return undefined;
  }
  for (const [pattern, name] of REFERRERS) if (pattern.test(host)) return name;
  return host.slice(0, 50);
}

// Parameters people use to say where a link was shared, most specific first.
const SOURCE_PARAMS = ['utm_source', 'ref', 'source', 'src', 'via', 'from', 'referrer'];
const CAMPAIGN_PARAMS = ['utm_campaign', 'campaign', 'utm_id'];
const MEDIUM_PARAMS = ['utm_medium', 'medium'];
const TERM_PARAMS = ['utm_term', 'term', 'keyword'];
const CONTENT_PARAMS = ['utm_content', 'content'];

// Click IDs that ad platforms and email tools add to links. They name the
// platform even when there's no utm_source or referrer. [param, source, medium]
const CLICK_IDS = [
  ['gclid', 'Google Ads', 'cpc'],
  ['gbraid', 'Google Ads', 'cpc'],
  ['wbraid', 'Google Ads', 'cpc'],
  ['gad_source', 'Google Ads', 'cpc'],
  ['dclid', 'Google Display', 'display'],
  ['msclkid', 'Microsoft Ads', 'cpc'],
  ['fbclid', 'Facebook'],
  ['igshid', 'Instagram'],
  ['igsh', 'Instagram'],
  ['ttclid', 'TikTok'],
  ['twclid', 'X'],
  ['li_fat_id', 'LinkedIn'],
  ['epik', 'Pinterest'],
  ['ScCid', 'Snapchat'],
  ['rdt_cid', 'Reddit'],
  ['yclid', 'Yandex'],
  ['mc_cid', 'Mailchimp', 'email'],
  ['mc_eid', 'Mailchimp', 'email'],
  ['_hsenc', 'HubSpot', 'email'],
  ['_hsmi', 'HubSpot', 'email'],
];

const first = (q, names) => {
  for (const name of names) {
    const value = clean(q.get(name));
    if (value) return value;
  }
  return undefined;
};

export function trafficSource(request, url) {
  const q = url.searchParams;
  const userAgent = request.headers.get('user-agent') ?? '';
  const clickId = CLICK_IDS.find(([param]) => q.has(param));
  const details = {
    medium: first(q, MEDIUM_PARAMS) ?? clickId?.[2],
    // Mailchimp's campaign ID is the best campaign name an email click has.
    campaign: first(q, CAMPAIGN_PARAMS) ?? clean(q.get('mc_cid')),
    term: first(q, TERM_PARAMS),
    content: first(q, CONTENT_PARAMS),
  };
  const result = (source) => Object.fromEntries(Object.entries({ source, ...details }).filter(([, v]) => v !== undefined));

  const code = normalizeCode(q.get('code'));
  if (code) return result(code);

  // X adds ref_src=twsrc^... to links shared from its apps.
  if ((q.get('ref_src') ?? '').startsWith('twsrc')) return result('X');

  const named = first(q, SOURCE_PARAMS);
  if (named) return result(UTM_ALIASES[named.toLowerCase()] ?? named);

  const referrer = fromReferrer(request.headers.get('referer'));
  if (referrer) return result(referrer);

  // An in-app browser is more specific than a shared click ID (fbclid is
  // added in both Facebook and Instagram).
  for (const [pattern, name] of APPS) if (pattern.test(userAgent)) return result(name);

  if (clickId) return result(clickId[1]);

  return result('Direct');
}
