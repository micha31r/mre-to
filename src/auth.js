// Admin sign-in: one password (ADMIN_PASSWORD) and a signed, HttpOnly session
// cookie. The cookie's signing key mixes in SESSION_SECRET and the password,
// so changing either one signs out every session.

import { hmac, timingSafeEqual, toBase64Url, fromBase64Url } from './crypto.js';
import { parseCookies } from './http.js';

const COOKIE = 'mre_admin';
const SESSION_SECONDS = 30 * 24 * 60 * 60;

export function adminConfigured(env) {
  return Boolean(env.ADMIN_PASSWORD && env.SESSION_SECRET);
}

const signingKey = (env) => `${env.SESSION_SECRET}\u0000${env.ADMIN_PASSWORD}`;

export async function checkPassword(env, password) {
  // HMAC both sides first so the comparison takes the same time whatever the lengths.
  const [given, expected] = await Promise.all([hmac(env.SESSION_SECRET, String(password ?? '')), hmac(env.SESSION_SECRET, env.ADMIN_PASSWORD)]);
  return timingSafeEqual(given, expected);
}

export async function sessionCookie(env, now, secure) {
  const expires = Math.floor(now / 1000) + SESSION_SECONDS;
  const signature = toBase64Url(await hmac(signingKey(env), `session:${expires}`));
  return `${COOKIE}=${expires}.${signature}; Path=/admin; Max-Age=${SESSION_SECONDS}; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}`;
}

export function clearSessionCookie(secure) {
  return `${COOKIE}=; Path=/admin; Max-Age=0; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}`;
}

export async function hasSession(request, env, now) {
  const [expires, signature] = (parseCookies(request)[COOKIE] ?? '').split('.');
  if (!expires || !signature || Number(expires) * 1000 <= now) return false;
  try {
    return timingSafeEqual(fromBase64Url(signature), await hmac(signingKey(env), `session:${expires}`));
  } catch {
    return false;
  }
}
