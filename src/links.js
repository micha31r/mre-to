// Slug rules and validation of links coming from the admin page.

import { hashPassword, randomSlug } from './crypto.js';
import { cleanParam, normalizeCode } from './sources.js';

export const DEFAULT_ROOT_URL = 'https://michaelren.dev/';
export const MAX_SLUG_LENGTH = 100;

// Slugs are case-insensitive, and leading or trailing slashes are ignored.
export function normalizeSlug(slug) {
  return String(slug ?? '').trim().replace(/^\/+|\/+$/g, '').toLowerCase();
}

// Each "/"-separated part starts with a letter or digit, then letters, digits, - _ . ~
const SEGMENT = /^[a-z0-9][a-z0-9._~-]*$/;

// Paths the app or the static output owns, so they can never be short links.
export function isReservedSlug(slug) {
  return slug.split('/')[0] === 'admin' || slug === 'robots.txt';
}

export function slugError(slug) {
  if (slug.length > MAX_SLUG_LENGTH) return `Slugs can be at most ${MAX_SLUG_LENGTH} characters.`;
  if (!slug.split('/').every((part) => SEGMENT.test(part))) {
    return 'Use letters, numbers, and - _ . ~ in a slug, with / between parts.';
  }
  if (isReservedSlug(slug)) return `"${slug}" is reserved.`;
  return null;
}

// "google.com" means https://google.com. Anything else must be a real web
// address: no other schemes (javascript:, mailto:...), no user:password@, and
// a hostname with a dot (or localhost).
export function withScheme(value) {
  const s = String(value ?? '').trim();
  return !s || /^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : `https://${s}`;
}

function httpUrl(value, label, required) {
  const s = withScheme(value);
  if (!s) return required ? { error: `${label} is required.` } : { value: undefined };
  if (s.length > 2048) return { error: `${label} is too long.` };
  let url;
  try {
    url = new URL(s);
  } catch {
    return { error: `${label} isn't a valid web address.` };
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return { error: `${label} must be a web address (http or https).` };
  if (url.username || url.password || !(url.hostname.includes('.') || url.hostname === 'localhost')) {
    return { error: `${label} isn't a valid web address.` };
  }
  return { value: s };
}

function text(value, max) {
  const s = String(value ?? '').trim();
  return s ? s.slice(0, max) : undefined;
}

function parseExpiry(value) {
  if (value === null || value === undefined || value === '') return { value: undefined };
  const ms = typeof value === 'number' ? value : Date.parse(value);
  if (!Number.isFinite(ms)) return { error: "Expiry isn't a valid date." };
  return { value: ms };
}

// Turns the admin form's JSON into a stored link. `existing` is the link being
// edited (or null when creating). `isTaken` checks whether a random slug is free.
export async function buildLink(input, existing, { now, isTaken }) {
  const url = httpUrl(input.url, 'Destination', true);
  if (url.error) return { error: url.error };

  let slug;
  if (existing && existing.slug === '') {
    slug = ''; // the root link can't be renamed
  } else {
    slug = normalizeSlug(input.slug);
    if (!slug) {
      if (existing) return { error: 'Slug is required.' };
      do slug = randomSlug();
      while (await isTaken(slug));
    }
    const err = slugError(slug);
    if (err) return { error: err };
  }

  const expiry = parseExpiry(input.expiresAt);
  if (expiry.error) return { error: expiry.error };

  let passwordHash;
  if (input.protected) {
    const password = String(input.password ?? '');
    if (password) passwordHash = await hashPassword(password.slice(0, 200));
    else if (existing?.passwordHash) passwordHash = existing.passwordHash;
    else return { error: 'Enter a password, or turn off password protection.' };
  }

  // Each preview field is optional: blank ones fall back to the destination's
  // own preview. `noImage` shows no image at all.
  const p = input.preview ?? {};
  const noImage = Boolean(p.noImage);
  const image = noImage ? { value: undefined } : httpUrl(p.image, 'Preview image', false);
  if (image.error) return { error: image.error };
  const preview = { title: text(p.title, 200), description: text(p.description, 500), image: image.value, noImage: noImage || undefined };
  const hasPreview = Object.values(preview).some(Boolean);

  // The link's official share codes (?code=...), for copying and per-code stats.
  // Any other code still works and is counted; these are just the named ones.
  const codes = [...new Set((Array.isArray(input.codes) ? input.codes : []).map(normalizeCode).filter(Boolean))].slice(0, 30);

  // Saved UTM tag sets (source, medium, campaign, content), for copying the
  // link with them. Source is required;
  // duplicates are dropped.
  const seen = new Set();
  const utms = (Array.isArray(input.utms) ? input.utms : [])
    .map((u) => ({ source: cleanParam(u?.source), medium: cleanParam(u?.medium), campaign: cleanParam(u?.campaign), content: cleanParam(u?.content) }))
    .filter((u) => u.source && !seen.has(JSON.stringify(u)) && seen.add(JSON.stringify(u)))
    .slice(0, 30);

  const link = {
    slug,
    url: url.value,
    note: text(input.note, 200),
    codes: codes.length ? codes : undefined,
    utms: utms.length ? utms : undefined,
    expiresAt: expiry.value,
    passwordHash,
    preview: hasPreview ? preview : undefined,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  return { link: JSON.parse(JSON.stringify(link)) }; // drops undefined fields
}

// What the admin page sees: never the password hash.
export function publicLink({ passwordHash, ...link }) {
  return { ...link, protected: Boolean(passwordHash) };
}
