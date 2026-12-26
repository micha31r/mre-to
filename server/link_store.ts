import type { StoredLink } from "./links.ts";
import type { Redis } from "./redis.ts";


// A sorted set of every slug by the time its link was created. The link itself is
// JSON in link:<slug>.
const SLUGS_KEY = "links";

function getLinkKey(slug: string): string {
  return `link:${slug}`;
}

export async function findLink(redis: Redis, slug: string): Promise<StoredLink | null> {
  const [json] = await redis.run(["GET", getLinkKey(slug)]);
  return typeof json === "string" ? JSON.parse(json) : null;
}

/**
 * Returns the links from newest to oldest.
 */
export async function listLinks(redis: Redis): Promise<StoredLink[]> {
  const [allSlugs] = (await redis.run(["ZRANGE", SLUGS_KEY, 0, -1, "REV"])) as [string[]];

  // An empty slug is the home page, which is not a link.
  const slugs = allSlugs.filter((slug) => slug !== "");

  if (slugs.length === 0) {
    return [];
  }

  const [links] = (await redis.run(["MGET", ...slugs.map(getLinkKey)])) as [(string | null)[]];
  return links.filter((json) => json !== null).map((json) => JSON.parse(json));
}

/**
 * Saves a new link, unless its slug is taken. Returns whether it was saved.
 */
export async function addLink(redis: Redis, link: StoredLink): Promise<boolean> {
  const [saved] = await redis.run(["SET", getLinkKey(link.slug), JSON.stringify(link), "NX"]);

  if (saved === null) {
    return false;
  }

  await redis.run(["ZADD", SLUGS_KEY, link.createdAt, link.slug]);
  return true;
}

/**
 * Saves a changed link, unless its new slug is taken. Returns whether it was saved.
 */
export async function replaceLink(
  redis: Redis,
  oldSlug: string,
  link: StoredLink,
): Promise<boolean> {
  if (link.slug === oldSlug) {
    await redis.run(["SET", getLinkKey(link.slug), JSON.stringify(link)]);
    return true;
  }

  if (!(await addLink(redis, link))) {
    return false;
  }

  await deleteLink(redis, oldSlug);
  return true;
}

export async function deleteLink(redis: Redis, slug: string): Promise<void> {
  await redis.run(["DEL", getLinkKey(slug)], ["ZREM", SLUGS_KEY, slug]);
}

/**
 * Counts an attempt, and returns whether it is one of the first `most` attempts within
 * `seconds`.
 */
export async function isUnderRateLimit(
  redis: Redis,
  name: string,
  most: number,
  seconds: number,
): Promise<boolean> {
  const key = `rl:${name}`;
  const [count] = await redis.run(["INCR", key], ["EXPIRE", key, seconds, "NX"]);
  return Number(count) <= most;
}
