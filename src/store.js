// Links and click stats in Redis.
//
//   link:<slug>   JSON of the link (the root link has the empty slug, so its key is "link:")
//   links         sorted set of every slug, scored by creation time
//   stats:<slug>  hash: total, last, d:<YYYY-MM-DD>, r:<referrer host>, g:<country>,
//                 s:<source>, c:<campaign>, k:<keyword>, n:<ad content>
//   hours:<slug>:<YYYY-MM-DD>  hash of hour (0-23) → clicks, for the "Today"
//                              chart; expires after 3 days so it doesn't grow
//   seen:<slug>:<YYYY-MM-DD>   set of anonymous visitor IDs (analytics.js),
//                              expires after 2 days; stats then get
//                              v:<YYYY-MM-DD> and visitors (once per day each)

const INDEX = 'links';
// Goes up on every click and every link change, so the admin page can check
// one cheap key to know whether anything needs reloading.
const REVISION = 'revision';
const BUMP = ['INCR', REVISION];

export async function getRevision(redis) {
  return Number((await redis.command('GET', REVISION)) ?? 0);
}
const linkKey = (slug) => `link:${slug}`;
const statsKey = (slug) => `stats:${slug}`;
const hoursKey = (slug, day) => `hours:${slug}:${day}`;
const HOURS_TTL_SECONDS = 3 * 24 * 60 * 60;
// Visitor IDs seen per link per day, to count each visitor once a day.
const seenKey = (slug, day) => `seen:${slug}:${day}`;
const SEEN_TTL_SECONDS = 2 * 24 * 60 * 60;

export async function getLink(redis, slug) {
  const raw = await redis.command('GET', linkKey(slug));
  return raw ? JSON.parse(raw) : null;
}

// Returns false if the slug is already taken.
export async function createLink(redis, link) {
  const ok = await redis.command('SET', linkKey(link.slug), JSON.stringify(link), 'NX');
  if (!ok) return false;
  await redis.pipeline([['ZADD', INDEX, link.createdAt, link.slug], BUMP]);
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
      BUMP,
    ]);
    return true;
  }
  if (!(await redis.command('SET', linkKey(link.slug), value, 'NX'))) return false;
  const [hasStats] = await redis.pipeline([
    ['EXISTS', statsKey(previousSlug)],
    ['DEL', linkKey(previousSlug), statsKey(link.slug)],
    ['ZREM', INDEX, previousSlug],
    ['ZADD', INDEX, link.createdAt, link.slug],
    BUMP,
  ]);
  if (hasStats) await redis.command('RENAME', statsKey(previousSlug), statsKey(link.slug));
  return true;
}

export async function deleteLink(redis, slug) {
  await redis.pipeline([
    ['DEL', linkKey(slug), statsKey(slug)],
    ['ZREM', INDEX, slug],
    BUMP,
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

export async function recordClick(redis, slug, { now, day, hour, visitor, referrer, country, source, campaign, term, content }) {
  const key = statsKey(slug);
  const commands = [
    ['SADD', seenKey(slug, day), visitor ?? 'unknown'],
    ['EXPIRE', seenKey(slug, day), SEEN_TTL_SECONDS],
    ['HINCRBY', key, 'total', 1],
    ['HINCRBY', key, `d:${day}`, 1],
    ['HINCRBY', key, `r:${referrer}`, 1],
    ['HINCRBY', key, `g:${country}`, 1],
    ['HSET', key, 'last', now],
    BUMP,
    ['HINCRBY', hoursKey(slug, day), hour, 1],
    ['EXPIRE', hoursKey(slug, day), HOURS_TTL_SECONDS],
  ];
  if (source) commands.push(['HINCRBY', key, `s:${source}`, 1]);
  if (campaign) commands.push(['HINCRBY', key, `c:${campaign}`, 1]);
  if (term) commands.push(['HINCRBY', key, `k:${term}`, 1]);
  if (content) commands.push(['HINCRBY', key, `n:${content}`, 1]);
  const [firstVisitToday] = await redis.pipeline(commands);
  if (firstVisitToday) {
    await redis.pipeline([
      ['HINCRBY', key, `v:${day}`, 1],
      ['HINCRBY', key, 'visitors', 1],
    ]);
  }
}

// Deletes every link's click data (counts, hourly counts, visitor IDs),
// keeping the links. `days` are the recent days whose hourly and visitor
// keys may still exist.
export async function resetStats(redis, days) {
  const slugs = [...new Set([...(await redis.command('ZRANGE', INDEX, 0, -1)), ''])];
  const keys = slugs.flatMap((slug) => [statsKey(slug), ...days.flatMap((day) => [hoursKey(slug, day), seenKey(slug, day)])]);
  await redis.pipeline([['DEL', ...keys], BUMP]);
}

// `today` is the owner's current day (YYYY-MM-DD), for the hourly counts.
export async function getStats(redis, slug, { today } = {}) {
  const [flat, hours] = await redis.pipeline([
    ['HGETALL', statsKey(slug)],
    ['HGETALL', hoursKey(slug, today ?? '')],
  ]);
  const hourly = {};
  for (let i = 0; i < hours.length; i += 2) hourly[hours[i]] = Number(hours[i + 1]);
  const stats = { total: 0, visitors: 0, lastClick: null, today, hourly, daily: {}, dailyVisitors: {}, referrers: {}, countries: {}, sources: {}, campaigns: {}, keywords: {}, content: {} };
  const groups = { d: 'daily', v: 'dailyVisitors', r: 'referrers', g: 'countries', s: 'sources', c: 'campaigns', k: 'keywords', n: 'content' };
  for (let i = 0; i < flat.length; i += 2) {
    const field = flat[i];
    const value = Number(flat[i + 1]);
    if (field === 'total') stats.total = value;
    else if (field === 'visitors') stats.visitors = value;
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
