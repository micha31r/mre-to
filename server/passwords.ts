import { pbkdf2, randomBytes, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";


const ITERATIONS = 100_000;
const HASH_BYTES = 32;

const derive = promisify(pbkdf2);

/**
 * Returns "pbkdf2$<iterations>$<salt>$<hash>".
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await derive(password, salt, ITERATIONS, HASH_BYTES, "sha256");
  return ["pbkdf2", ITERATIONS, salt.toString("base64url"), hash.toString("base64url")].join("$");
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [, iterations, salt, hash] = stored.split("$");
  const expected = Buffer.from(hash, "base64url");
  const actual = await derive(
    password,
    Buffer.from(salt, "base64url"),
    Number(iterations),
    HASH_BYTES,
    "sha256",
  );
  return expected.length === HASH_BYTES && timingSafeEqual(actual, expected);
}
