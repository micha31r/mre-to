// Links and click stats in Redis.
//
//   link:<slug>   JSON of the link (the root link has the empty slug, so its key is "link:")
//   links         sorted set of every slug, scored by creation time
//   stats:<slug>  hash: total, last, d:<YYYY-MM-DD>, r:<referrer host>, g:<country>, s:<source code>

const INDEX = 'links';
const linkKey = (slug) => `link:${slug}`;
const statsKey = (slug) => `stats:${slug}`;

export async function getLink(redis, slug) {
  const raw = await redis.command('GET', linkKey(slug));
  return raw ? JSON.parse(raw) : null;
}

// Returns false if the slug is already taken.
export async function createLink(redis, link) {
  const ok = await redis.command('SET', linkKey(link.slug), JSON.stringify(link), 'NX');
  if (!ok) return false;
  await redis.command('ZADD', INDEX, link.createdAt, link.slug);
  return true;
}

// Saves `link`, moving it (and its stats) from `previousSlug` if the slug changed.
// Returns false if the new slug is already taken.
export async function updateLink(redis, previousSlug, link) {
  const value = JSON.stringify(link);
  if (previousSlug === link.slug) {
    await redis.pipeline([
      ['SET', linkKey(link.slug), value],
      ['ZADD', INDEX, link.createdAt, link.slug],
    ]);
    return true;
  }
  if (!(await redis.command('SET', linkKey(link.slug), value, 'NX'))) return false;
  const [hasStats] = await redis.pipeline([
    ['EXISTS', statsKey(previousSlug)],
    ['DEL', linkKey(previousSlug), statsKey(link.slug)],
    ['ZREM', INDEX, previousSlug],
    ['ZADD', INDEX, link.createdAt, link.slug],
  ]);
  if (hasStats) await redis.command('RENAME', statsKey(previousSlug), statsKey(link.slug));
  return true;
}

export async function deleteLink(redis, slug) {
  await redis.pipeline([
    ['DEL', linkKey(slug), statsKey(slug)],
    ['ZREM', INDEX, slug],
  ]);
}

// Newest first, each with its click total and last click time.
export async function listLinks(redis) {
  const slugs = await redis.command('ZRANGE', INDEX, 0, -1, 'REV');
  if (slugs.length === 0) return [];
  const [values, ...stats] = await redis.pipeline([
    ['MGET', ...slugs.map(linkKey)],
    ...slugs.map((slug) => ['HMGET', statsKey(slug), 'total', 'last']),
  ]);
  return slugs
    .map((slug, i) => {
      if (!values[i]) return null;
      const [total, last] = stats[i];
      return { link: JSON.parse(values[i]), clicks: Number(total ?? 0), lastClick: last ? Number(last) : null };
    })
    .filter(Boolean);
}

export async function recordClick(redis, slug, { now, day, referrer, country, source }) {
  const key = statsKey(slug);
  const commands = [
    ['HINCRBY', key, 'total', 1],
    ['HINCRBY', key, `d:${day}`, 1],
    ['HINCRBY', key, `r:${referrer}`, 1],
    ['HINCRBY', key, `g:${country}`, 1],
    ['HSET', key, 'last', now],
  ];
  if (source) commands.push(['HINCRBY', key, `s:${source}`, 1]);
  await redis.pipeline(commands);
}

export async function getStats(redis, slug) {
  const flat = await redis.command('HGETALL', statsKey(slug));
  const stats = { total: 0, lastClick: null, daily: {}, referrers: {}, countries: {}, sources: {} };
  const groups = { d: 'daily', r: 'referrers', g: 'countries', s: 'sources' };
  for (let i = 0; i < flat.length; i += 2) {
    const field = flat[i];
    const value = Number(flat[i + 1]);
    if (field === 'total') stats.total = value;
    else if (field === 'last') stats.lastClick = value;
    else {
      const group = groups[field.slice(0, 1)];
      if (group && field[1] === ':') stats[group][field.slice(2)] = value;
    }
  }
  return stats;
}

// Fixed-window rate limit. Returns true while the caller is under `limit`.
export async function underRateLimit(redis, key, limit, windowSeconds) {
  const [count] = await redis.pipeline([
    ['INCR', `rl:${key}`],
    ['EXPIRE', `rl:${key}`, windowSeconds, 'NX'],
  ]);
  return count <= limit;
}
