// Time-based one-time codes (RFC 6238): the 6-digit codes from an
// authenticator app. 30-second steps, HMAC-SHA1, as every app expects.

import { timingSafeEqual } from './crypto.js';

const STEP_SECONDS = 30;
const DIGITS = 6;
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(bytes) {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(str) {
  const clean = str.toUpperCase().replace(/[\s=-]/g, '');
  let bits = 0;
  let value = 0;
  const out = [];
  for (const char of clean) {
    const index = BASE32.indexOf(char);
    if (index === -1) throw new Error('Invalid base32 secret');
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

export function totpCounter(now) {
  return Math.floor(now / 1000 / STEP_SECONDS);
}

export async function totpCode(secret, counter, digits = DIGITS) {
  const key = await crypto.subtle.importKey('raw', base32Decode(secret), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const message = new DataView(new ArrayBuffer(8));
  message.setUint32(0, Math.floor(counter / 2 ** 32));
  message.setUint32(4, counter >>> 0);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, message));
  const offset = mac[mac.length - 1] & 15;
  const binary = ((mac[offset] & 127) << 24) | (mac[offset + 1] << 16) | (mac[offset + 2] << 8) | mac[offset + 3];
  return String(binary % 10 ** digits).padStart(digits, '0');
}

// Returns the counter `code` matches (allowing one step of clock drift either
// way), or null. The caller rejects counters it has already accepted, so a
// code can't be used twice.
export async function matchTotp(secret, code, now) {
  const given = new TextEncoder().encode(String(code ?? '').replace(/\s/g, ''));
  const current = totpCounter(now);
  let matched = null;
  for (const counter of [current - 1, current, current + 1]) {
    // Check every window, so timing doesn't reveal which one matched.
    if (timingSafeEqual(given, new TextEncoder().encode(await totpCode(secret, counter)))) matched = counter;
  }
  return matched;
}
