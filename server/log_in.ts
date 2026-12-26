import { createHmac, timingSafeEqual } from "node:crypto";

import type { Context, Environment } from "./app.ts";
import { RequestError, getIpAddress } from "./http.ts";
import { isUnderRateLimit } from "./link_store.ts";
import { matchTotpCode } from "./totp.ts";


const COOKIE_NAME = "mre_admin";
const SESSION_SECONDS = 30 * 24 * 60 * 60;

const MOST_ATTEMPTS = 10;
const ATTEMPT_SECONDS = 15 * 60;

// Longer than a code of the authenticator app can be used.
const USED_CODE_SECONDS = 120;

type Credentials = {
  password?: unknown;
  code?: unknown;
};

/**
 * Checks the password and code, and returns the cookie that starts a session.
 */
export async function logIn(
  request: Request,
  url: URL,
  credentials: Credentials,
  context: Context,
): Promise<string> {
  const { environment, redis } = context;
  const attemptKey = `login:${getIpAddress(request)}`;

  if (!(await isUnderRateLimit(redis, attemptKey, MOST_ATTEMPTS, ATTEMPT_SECONDS))) {
    throw new RequestError(429, "Too many attempts. Try again in 15 minutes.");
  }

  const isPasswordRight = isSamePassword(environment, String(credentials.password ?? ""));

  if (!isPasswordRight || !(await useCode(String(credentials.code ?? ""), context))) {
    throw new RequestError(401, "Wrong password or code.");
  }

  const expiry = String(Math.floor(Date.now() / 1000) + SESSION_SECONDS);
  const session = `${expiry}.${sign(environment, expiry).toString("base64url")}`;
  return createCookie(session, SESSION_SECONDS, url);
}

/**
 * Accepts a code of the authenticator app once, so that nobody can use one they saw.
 */
async function useCode(code: string, { environment, redis }: Context): Promise<boolean> {
  if (!environment.ADMIN_TOTP_SECRET) {
    return true;
  }

  const step = matchTotpCode(environment.ADMIN_TOTP_SECRET, code);

  if (step === null) {
    return false;
  }

  const [saved] = await redis.run([
    "SET",
    `totp:used:${step}`,
    1,
    "NX",
    "EX",
    USED_CODE_SECONDS,
  ]);
  return saved !== null;
}

export function createLogOutCookie(url: URL): string {
  return createCookie("", 0, url);
}

function createCookie(value: string, seconds: number, url: URL): string {
  // Safari keeps no secure cookies from http://localhost.
  const isSecure = url.hostname !== "localhost";
  const parts = [
    `${COOKIE_NAME}=${value}`,
    "Path=/admin",
    `Max-Age=${seconds}`,
    "HttpOnly",
    "SameSite=Strict",
    ...(isSecure ? ["Secure"] : []),
  ];
  return parts.join("; ");
}

export function isLoggedIn(request: Request, environment: Environment): boolean {
  const cookies = request.headers.get("cookie")?.split("; ") ?? [];
  const session = cookies.find((cookie) => cookie.startsWith(`${COOKIE_NAME}=`));
  const [expiry, signature] = session?.slice(COOKIE_NAME.length + 1).split(".") ?? [];

  if (!expiry || !signature || Number(expiry) * 1000 <= Date.now()) {
    return false;
  }

  const given = Buffer.from(signature, "base64url");
  const expected = sign(environment, expiry);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * Signs with both secrets, so changing either one ends every session.
 */
function sign(environment: Environment, expiry: string): Buffer {
  const key = `${environment.SESSION_SECRET}\0${environment.ADMIN_PASSWORD}`;
  return hash(key, `session:${expiry}`);
}

function isSamePassword(environment: Environment, password: string): boolean {
  const key = environment.SESSION_SECRET!;
  // Hashes have the same length, which the comparison needs.
  return timingSafeEqual(hash(key, password), hash(key, environment.ADMIN_PASSWORD!));
}

function hash(key: string, message: string): Buffer {
  return createHmac("sha256", key).update(message).digest();
}
