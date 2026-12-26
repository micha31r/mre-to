import { randomInt } from "node:crypto";

import { RequestError } from "./http.ts";
import { hashPassword } from "./passwords.ts";
import { cleanTag, normalizeCode } from "./sources.ts";


/**
 * What chat apps show for a link. The destination's own preview fills in what is left out.
 */
export type LinkPreview = {
  title?: string;
  description?: string;
  image?: string;
  noImage?: boolean;
};

export type UtmTags = {
  source: string;
  medium?: string;
  campaign?: string;
  content?: string;
};

/**
 * A link as Redis holds it. Times are in milliseconds.
 */
export type StoredLink = {
  slug: string;
  url: string;
  note?: string;

  // The names of the places where the link is shared, for copying it with ?code=.
  codes?: string[];
  utms?: UtmTags[];
  preview?: LinkPreview;
  expiresAt?: number;
  passwordHash?: string;
  createdAt: number;
  updatedAt: number;
};

/**
 * A link as the admin page sees it.
 */
export type Link = Omit<StoredLink, "passwordHash"> & {
  hasPassword: boolean;
};

export type LinkInput = Omit<Link, "createdAt" | "updatedAt"> & {
  // Left out to keep the one that the link has.
  password?: string;
};

export const LONGEST_SLUG = 100;
const LONGEST_URL = 2048;
const LONGEST_NOTE = 200;
const LONGEST_PREVIEW_TITLE = 200;
const LONGEST_PREVIEW_DESCRIPTION = 500;
const MOST_SHARED_LINKS = 30;

const SLUG_PART = /^[a-z0-9][a-z0-9._~-]*$/;

// The website has files here, which would hide a link with the same address.
const OWN_FOLDERS = ["admin", "api", "assets"];
const OWN_FILES = ["admin.html", "favicon.ico", "index.html", "robots.txt"];

// Letters and digits that are not easily confused with each other.
const RANDOM_SLUG_CHARACTERS = "abcdefghjkmnpqrstuvwxyz23456789";
const RANDOM_SLUG_LENGTH = 5;

export function normalizeSlug(slug: string): string {
  return slug.trim().replace(/^\/+|\/+$/g, "").toLowerCase();
}

export function describeLink({ passwordHash, ...link }: StoredLink): Link {
  return { ...link, hasPassword: passwordHash !== undefined };
}

/**
 * Turns what the admin page sent into a link to store. `existing` is the link that is
 * being changed.
 */
export async function buildLink(
  input: Partial<LinkInput>,
  existing: StoredLink | null,
): Promise<StoredLink> {
  const slug = normalizeSlug(input.slug ?? "") || existing?.slug || createRandomSlug();

  if (slug !== existing?.slug) {
    checkSlug(slug);
  }

  return {
    ...existing,
    slug,
    url: readUrl(input.url ?? "", "destination"),
    note: shorten(input.note, LONGEST_NOTE),
    codes: readCodes(input.codes ?? []),
    utms: readUtms(input.utms ?? []),
    preview: readPreview(input.preview ?? {}),
    expiresAt: readExpiry(input.expiresAt),
    passwordHash: await choosePasswordHash(input, existing),
    createdAt: existing?.createdAt ?? Date.now(),
    updatedAt: Date.now(),
  };
}

function createRandomSlug(): string {
  let slug = "";

  while (slug.length < RANDOM_SLUG_LENGTH) {
    slug += RANDOM_SLUG_CHARACTERS[randomInt(RANDOM_SLUG_CHARACTERS.length)];
  }

  return slug;
}

function checkSlug(slug: string) {
  const parts = slug.split("/");

  if (slug.length > LONGEST_SLUG) {
    throw new RequestError(400, `Use at most ${LONGEST_SLUG} characters in the address.`);
  }

  if (!parts.every((part) => SLUG_PART.test(part))) {
    throw new RequestError(400, "Use letters, numbers and - _ . ~ in the address.");
  }

  if (OWN_FOLDERS.includes(parts[0]) || OWN_FILES.includes(slug)) {
    throw new RequestError(400, "The website itself uses this address.");
  }
}

/**
 * Reads a web address, where "example.com" means https://example.com.
 */
function readUrl(text: string, name: string): string {
  const trimmed = text.trim();
  const address = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  const url = URL.canParse(address) ? new URL(address) : null;

  const isWebAddress =
    url !== null &&
    ["http:", "https:"].includes(url.protocol) &&
    url.username === "" &&
    url.password === "" &&
    (url.hostname.includes(".") || url.hostname === "localhost");

  if (!isWebAddress || address.length > LONGEST_URL) {
    throw new RequestError(400, `Enter a web address as the ${name}.`);
  }

  return address;
}

function shorten(text: string | undefined, longest: number): string | undefined {
  return text?.trim().slice(0, longest) || undefined;
}

function readCodes(codes: string[]): string[] | undefined {
  const uniqueCodes = new Set(codes.map(normalizeCode).filter((code) => code !== ""));
  return keepIfAny([...uniqueCodes]);
}

function readUtms(utms: UtmTags[]): UtmTags[] | undefined {
  const cleaned = utms.map(({ source, medium, campaign, content }) => ({
    source: cleanTag(source ?? ""),
    medium: cleanTag(medium ?? "") || undefined,
    campaign: cleanTag(campaign ?? "") || undefined,
    content: cleanTag(content ?? "") || undefined,
  }));
  const unique = new Map(cleaned.map((tags) => [JSON.stringify(tags), tags]));
  return keepIfAny([...unique.values()].filter((tags) => tags.source !== ""));
}

function keepIfAny<Value>(values: Value[]): Value[] | undefined {
  return values.length === 0 ? undefined : values.slice(0, MOST_SHARED_LINKS);
}

function readPreview({
  title,
  description,
  image,
  noImage,
}: LinkPreview): LinkPreview | undefined {
  const preview = {
    title: shorten(title, LONGEST_PREVIEW_TITLE),
    description: shorten(description, LONGEST_PREVIEW_DESCRIPTION),
    image: image && !noImage ? readUrl(image, "preview image") : undefined,
    noImage: noImage || undefined,
  };
  return Object.values(preview).some(Boolean) ? preview : undefined;
}

function readExpiry(expiresAt: number | undefined): number | undefined {
  if (expiresAt !== undefined && !Number.isFinite(expiresAt)) {
    throw new RequestError(400, "Enter a date and time for the expiry.");
  }

  return expiresAt;
}

async function choosePasswordHash(
  { hasPassword, password }: Partial<LinkInput>,
  existing: StoredLink | null,
): Promise<string | undefined> {
  if (!hasPassword) {
    return undefined;
  }

  if (password) {
    return hashPassword(password);
  }

  if (existing?.passwordHash === undefined) {
    throw new RequestError(400, "Enter a password for the link.");
  }

  return existing.passwordHash;
}
