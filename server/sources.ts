/**
 * Where a visit came from, such as "Google search", "LinkedIn" or "newsletter", with the
 * tags of its campaign.
 */
export type VisitSource = {
  source: string;
  medium?: string;
  campaign?: string;
  term?: string;
  content?: string;
};

const LONGEST_TAG = 50;

// The first pattern that matches the referrer's host names it.
const REFERRERS: [RegExp, string][] = [
  [/(^|\.)mail\.google\./, "Gmail"],
  [/(^|\.)google\./, "Google search"],
  [/(^|\.)bing\.com$/, "Bing search"],
  [/(^|\.)duckduckgo\.com$/, "DuckDuckGo"],
  [/(^|\.)yahoo\.com$/, "Yahoo search"],
  [/(^|\.)search\.brave\.com$/, "Brave search"],
  [/(^|\.)ecosia\.org$/, "Ecosia"],
  [/(^|\.)baidu\.com$/, "Baidu"],
  [/(^|\.)yandex\./, "Yandex"],
  [/(^|\.)perplexity\.ai$/, "Perplexity"],
  [/(^|\.)(chatgpt|openai)\.com$/, "ChatGPT"],
  [/(^|\.)claude\.ai$/, "Claude"],
  [/(^|\.)linkedin\.com$|^lnkd\.in$/, "LinkedIn"],
  [/^t\.co$|(^|\.)(twitter|x)\.com$/, "X"],
  [/(^|\.)(facebook|fb|messenger)\.com$/, "Facebook"],
  [/(^|\.)instagram\.com$/, "Instagram"],
  [/(^|\.)threads\.(net|com)$/, "Threads"],
  [/(^|\.)bsky\.app$/, "Bluesky"],
  [/(^|\.)reddit\.com$/, "Reddit"],
  [/(^|\.)youtube\.com$|^youtu\.be$/, "YouTube"],
  [/(^|\.)tiktok\.com$/, "TikTok"],
  [/^news\.ycombinator\.com$/, "Hacker News"],
  [/(^|\.)github\.com$/, "GitHub"],
  [/(^|\.)medium\.com$/, "Medium"],
  [/(^|\.)substack\.com$/, "Substack"],
  [/(^|\.)outlook\.(live|office|office365)\.com$/, "Outlook"],
  [/(^|\.)slack\.com$/, "Slack"],
  [/(^|\.)discord(app)?\.com$/, "Discord"],
  [/^t\.me$|(^|\.)telegram\.org$/, "Telegram"],
  [/(^|\.)whatsapp\.com$/, "WhatsApp"],
];

// Browsers inside apps, which often send no referrer but are named in the user agent.
const APPS: [RegExp, string][] = [
  [/Instagram/, "Instagram"],
  [/FBAN|FBAV|FB_IAB|FBIOS/, "Facebook"],
  [/LinkedInApp/, "LinkedIn"],
  [/musical_ly|BytedanceWebview|TikTok/i, "TikTok"],
  [/Snapchat/, "Snapchat"],
  [/Twitter/, "X"],
  [/ Line\//, "LINE"],
  [/MicroMessenger/, "WeChat"],
  [/WhatsApp/, "WhatsApp"],
  [/Threads/, "Threads"],
];

// Gives the usual spellings of utm_source the same names as the referrers.
const SOURCE_NAMES: Record<string, string> = {
  linkedin: "LinkedIn",
  twitter: "X",
  x: "X",
  facebook: "Facebook",
  fb: "Facebook",
  instagram: "Instagram",
  ig: "Instagram",
  reddit: "Reddit",
  youtube: "YouTube",
  tiktok: "TikTok",
  github: "GitHub",
  google: "Google",
  bing: "Bing",
  whatsapp: "WhatsApp",
  slack: "Slack",
  discord: "Discord",
  telegram: "Telegram",
  threads: "Threads",
  bluesky: "Bluesky",
  email: "Email",
  newsletter: "Newsletter",
};

const SOURCE_PARAMETERS = ["utm_source", "ref", "source", "src", "via", "from", "referrer"];
const MEDIUM_PARAMETERS = ["utm_medium", "medium"];
const CAMPAIGN_PARAMETERS = ["utm_campaign", "campaign", "utm_id", "mc_cid"];
const TERM_PARAMETERS = ["utm_term", "term", "keyword"];
const CONTENT_PARAMETERS = ["utm_content", "content"];

// Parameters that ad platforms and email tools add to a link, with their source and medium.
const CLICK_IDS: [parameter: string, source: string, medium?: string][] = [
  ["gclid", "Google Ads", "cpc"],
  ["gbraid", "Google Ads", "cpc"],
  ["wbraid", "Google Ads", "cpc"],
  ["gad_source", "Google Ads", "cpc"],
  ["dclid", "Google Display", "display"],
  ["msclkid", "Microsoft Ads", "cpc"],
  ["fbclid", "Facebook"],
  ["igshid", "Instagram"],
  ["igsh", "Instagram"],
  ["ttclid", "TikTok"],
  ["twclid", "X"],
  ["li_fat_id", "LinkedIn"],
  ["epik", "Pinterest"],
  ["ScCid", "Snapchat"],
  ["rdt_cid", "Reddit"],
  ["yclid", "Yandex"],
  ["mc_cid", "Mailchimp", "email"],
  ["mc_eid", "Mailchimp", "email"],
  ["_hsenc", "HubSpot", "email"],
  ["_hsmi", "HubSpot", "email"],
];

/**
 * Turns "LinkedIn Bio" into "linkedin-bio", so that different spellings of a share code
 * count together.
 */
export function normalizeCode(code: string): string {
  return code
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9._-]/g, "")
    .slice(0, LONGEST_TAG);
}

export function cleanTag(value: string): string {
  return value.replace(/[^\w .:+-]/g, "").trim().slice(0, LONGEST_TAG);
}

/**
 * Names the source by the share code, or else by the parameters that say one, the
 * referrer, the app's browser, or an ad platform's click ID.
 */
export function findSource(
  parameters: URLSearchParams,
  referrer: string,
  userAgent: string,
): VisitSource {
  const clickId = CLICK_IDS.find(([parameter]) => parameters.has(parameter));

  return {
    source:
      normalizeCode(parameters.get("code") ?? "") ||
      nameSourceParameter(parameters) ||
      nameReferrer(referrer) ||
      APPS.find(([pattern]) => pattern.test(userAgent))?.[1] ||
      clickId?.[1] ||
      "Direct",
    medium: readFirstTag(parameters, MEDIUM_PARAMETERS) ?? clickId?.[2],
    campaign: readFirstTag(parameters, CAMPAIGN_PARAMETERS),
    term: readFirstTag(parameters, TERM_PARAMETERS),
    content: readFirstTag(parameters, CONTENT_PARAMETERS),
  };
}

function readFirstTag(parameters: URLSearchParams, names: string[]): string | undefined {
  return names.map((name) => cleanTag(parameters.get(name) ?? "")).find((value) => value !== "");
}

function nameSourceParameter(parameters: URLSearchParams): string | undefined {
  // X adds this to the links that its apps share.
  if (parameters.get("ref_src")?.startsWith("twsrc")) {
    return "X";
  }

  const source = readFirstTag(parameters, SOURCE_PARAMETERS);
  return source && (SOURCE_NAMES[source.toLowerCase()] ?? source);
}

function nameReferrer(referrer: string): string | undefined {
  const host = readReferrerHost(referrer);
  return host && (REFERRERS.find(([pattern]) => pattern.test(host))?.[1] ?? host);
}

export function readReferrerHost(referrer: string): string | undefined {
  if (!URL.canParse(referrer)) {
    return undefined;
  }

  return new URL(referrer).hostname.replace(/^www\./, "").slice(0, LONGEST_TAG) || undefined;
}
