import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";


const STEP_SECONDS = 30;
const DIGITS = 6;
const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

/**
 * Returns a new secret for an authenticator app, in base32.
 */
export function createTotpSecret(): string {
  // 256 is a multiple of 32, so every character is equally likely.
  return Array.from(randomBytes(32), (byte) => BASE32[byte % 32]).join("");
}

function decodeBase32(text: string): Buffer {
  let bits = "";

  for (const character of text.toUpperCase().replace(/[\s=-]/g, "")) {
    const value = BASE32.indexOf(character);

    if (value === -1) {
      throw new Error("ADMIN_TOTP_SECRET has to be in base32.");
    }

    bits += value.toString(2).padStart(5, "0");
  }

  const bytes = bits.match(/.{8}/g) ?? [];
  return Buffer.from(bytes.map((byte) => parseInt(byte, 2)));
}

export function findTotpStep(milliseconds: number): number {
  return Math.floor(milliseconds / 1000 / STEP_SECONDS);
}

/**
 * Computes the code that an authenticator app shows during a step, as in RFC 6238.
 */
export function computeTotpCode(secret: string, step: number): string {
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(step));

  const digest = createHmac("sha1", decodeBase32(secret)).update(message).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const number = digest.readUInt32BE(offset) & 0x7fffffff;
  return String(number % 10 ** DIGITS).padStart(DIGITS, "0");
}

/**
 * Returns the step that a code belongs to, or null if it is wrong. The step before and
 * after are fine too, because clocks differ.
 */
export function matchTotpCode(secret: string, code: string): number | null {
  const currentStep = findTotpStep(Date.now());
  const steps = [currentStep - 1, currentStep, currentStep + 1];
  const matches = steps.filter((step) => isEqual(code, computeTotpCode(secret, step)));
  return matches[0] ?? null;
}

function isEqual(given: string, expected: string): boolean {
  const givenBytes = Buffer.from(given);
  const expectedBytes = Buffer.from(expected);
  return givenBytes.length === expectedBytes.length && timingSafeEqual(givenBytes, expectedBytes);
}
