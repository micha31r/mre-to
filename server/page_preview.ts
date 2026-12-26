import type { LinkPreview } from "./links.ts";
import type { Redis } from "./redis.ts";
import { loadCached, requestPart } from "./remote_files.ts";


/**
 * What chat apps show for a page.
 */
export type PagePreview = {
  title?: string;
  description?: string;
  image?: string;
  imageAlt?: string;
};

const CACHE_SECONDS = 6 * 60 * 60;
const MOST_BYTES = 512 * 1024;

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

/**
 * Loads the preview that a page has of its own, which is empty if the page cannot be read.
 */
export async function loadPagePreview(redis: Redis, url: string): Promise<PagePreview> {
  return loadCached(redis, `meta:${url}`, CACHE_SECONDS, {}, async () => {
    const isComplete = (bytes: Buffer) => /<\/head>/i.test(bytes.toString());
    const { response, bytes } = await requestPart(url, "text/html", MOST_BYTES, isComplete);
    const isPage = response.ok && response.headers.get("content-type")?.includes("html");
    return isPage ? readPagePreview(bytes.toString(), response.url || url) : {};
  });
}

export function readPagePreview(html: string, url: string): PagePreview {
  const tags = new Map<string, string>();

  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    const attributes = readAttributes(tag);
    const name = (attributes.get("property") ?? attributes.get("name") ?? "").toLowerCase();
    const content = attributes.get("content");

    if (content !== undefined && !tags.has(name)) {
      tags.set(name, content);
    }
  }

  function readTag(names: string[], longest: number): string | undefined {
    const text = names.map((name) => tags.get(name)).find(Boolean);
    return text?.replace(/\s+/g, " ").trim().slice(0, longest) || undefined;
  }

  tags.set("title", decodeEntities(html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] ?? ""));

  const image = readImageAddress(
    ["og:image", "og:image:url", "og:image:secure_url", "twitter:image", "twitter:image:src"]
      .map((name) => tags.get(name))
      .find(Boolean),
    url,
  );

  return {
    title: readTag(["og:title", "twitter:title", "title"], 200),
    description: readTag(["og:description", "twitter:description", "description"], 500),
    image,
    imageAlt: image && readTag(["og:image:alt", "twitter:image:alt"], 300),
  };
}

function readAttributes(tag: string): Map<string, string> {
  const attributes = tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g);

  return new Map(
    Array.from(attributes, ([, name, inDoubleQuotes, inQuotes, bare]) => [
      name.toLowerCase(),
      decodeEntities(inDoubleQuotes ?? inQuotes ?? bare),
    ]),
  );
}

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (entity, name: string) => {
    if (!name.startsWith("#")) {
      return ENTITIES[name.toLowerCase()] ?? entity;
    }

    // "0x26" is a number in JavaScript.
    const code = Number(name.slice(1).replace(/^x/i, "0x"));
    return code <= 0x10ffff ? String.fromCodePoint(code) : entity;
  });
}

function readImageAddress(address: string | undefined, pageUrl: string): string | undefined {
  if (address === undefined || !URL.canParse(address.trim(), pageUrl)) {
    return undefined;
  }

  const url = new URL(address.trim(), pageUrl);
  return ["http:", "https:"].includes(url.protocol) ? url.toString() : undefined;
}

/**
 * Fills in what a link's own preview leaves open with the one of its destination.
 */
export function mergePreviews(own: LinkPreview = {}, destination: PagePreview = {}): PagePreview {
  const image = own.noImage ? undefined : own.image || destination.image;

  return {
    title: own.title || destination.title,
    description: own.description || destination.description,
    image,
    imageAlt: image === destination.image ? destination.imageAlt : undefined,
  };
}
