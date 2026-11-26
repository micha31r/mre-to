// One-off import of links from a JSON file into Upstash.
//
//   vercel env pull .env.local
//   npm run import-links
//
// The file is an array of { slug, url, note? }. A slug of "" sets the home
// page. Slugs that already exist are left alone, so it's safe to re-run.

import { readFileSync } from 'node:fs';
import { buildLink } from '../src/links.js';
import { redisFromEnv } from '../src/redis.js';
import { createLink, getLink, updateLink } from '../src/store.js';

const file = process.argv[2];
if (!file) {
  console.error('Usage: node --env-file=.env.local scripts/import-links.js <links.json>');
  process.exit(1);
}
const redis = redisFromEnv(process.env);
if (!redis) {
  console.error('Missing KV_REST_API_URL / KV_REST_API_TOKEN (run `vercel env pull .env.local`).');
  process.exit(1);
}

for (const input of JSON.parse(readFileSync(file, 'utf8'))) {
  const label = `/${input.slug}`;
  if (await getLink(redis, input.slug)) {
    console.log(`skip    ${label} (already exists)`);
    continue;
  }
  const existing = input.slug === '' ? { slug: '', createdAt: Date.now() } : null;
  const { link, error } = await buildLink(input, existing, { now: Date.now(), isTaken: async () => false });
  if (error) {
    console.log(`error   ${label}: ${error}`);
    continue;
  }
  if (existing) await updateLink(redis, '', link);
  else await createLink(redis, link);
  console.log(`added   ${label} -> ${link.url}`);
}
