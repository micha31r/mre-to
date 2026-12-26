import type { Redis } from "./redis.ts";


const TIMEOUT_MILLISECONDS = 3000;
const FAILURE_CACHE_SECONDS = 10 * 60;

// Some sites only show their preview to programs that are known to make previews.
const USER_AGENT =
  "Mozilla/5.0 (compatible; mre.to-preview/1.0; +https://mre.to) facebookexternalhit/1.1";

/**
 * Requests a file, and stops reading it once enough is there.
 */
export async function requestPart(
  url: string,
  accept: string,
  mostBytes: number,
  isEnough: (bytes: Buffer) => boolean,
): Promise<{ response: Response; bytes: Buffer }> {
  const response = await fetch(url, {
    headers: { Accept: accept, "Accept-Language": "en", "User-Agent": USER_AGENT },
    signal: AbortSignal.timeout(TIMEOUT_MILLISECONDS),
  });
  let bytes = Buffer.alloc(0);

  // Leaving the loop early also stops the download.
  for await (const part of response.body ?? []) {
    bytes = Buffer.concat([bytes, part]);

    if (!response.ok || bytes.length >= mostBytes || isEnough(bytes)) {
      break;
    }
  }

  return { response, bytes };
}

/**
 * Returns what Redis has under the key, or loads it and keeps it there. A failure to load
 * returns `failed`, which is kept for a shorter time.
 */
export async function loadCached<Value>(
  redis: Redis,
  key: string,
  seconds: number,
  failed: Value,
  load: () => Promise<Value>,
): Promise<Value> {
  const [cached] = await redis.run(["GET", key]);

  if (typeof cached === "string") {
    return JSON.parse(cached);
  }

  const loaded = await load().catch(() => null);
  await redis.run([
    "SET",
    key,
    JSON.stringify(loaded ?? failed),
    "EX",
    loaded === null ? FAILURE_CACHE_SECONDS : seconds,
  ]);
  return loaded ?? failed;
}
