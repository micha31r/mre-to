# mre.to

A personal link shortener. `mre.to/<slug>` redirects to wherever you point it,
and `mre.to/` itself goes to michaelren.dev (changeable). Links are managed at
`mre.to/admin`.

## What it does

- **Short links**: any slug except `admin/…` and `robots.txt`, including nested
  ones like `talks/2026`. Case doesn't matter, and a blank slug gets a random
  5-character one.
- **Fast redirects**: one Redis lookup, then a `302`. Click counting runs after
  the redirect is already sent.
- **Query params pass through**: `mre.to/in?utm_source=x` adds `utm_source=x` to
  the destination. `?code=` is the exception: it tags where a link was shared
  (e.g. `?code=poster`) and shows up as a source in the stats.
- **Previews**: by default, iMessage, Slack and other apps follow the redirect
  and show the destination's own preview. A link can override any of the title,
  description and image (or hide the image); fields left blank keep the
  destination's own, read from its page and cached for 6 hours.
- **Password-protected links**: visitors enter a password before they're sent
  on. Neither the page nor the preview reveals the destination.
- **Expiry**: after the set time, a link shows "This link has expired".
- **Stats** per link: total clicks, clicks per day, sources, referrers,
  countries and UTM campaigns. Each click gets one source: your `?code=` tag,
  else `utm_source` (or `ref`/`source`/`via`), else the referrer by name
  ("Google search", "LinkedIn", "Gmail"…), else the in-app browser (Instagram,
  Facebook, TikTok…), else "Direct". Bots and preview crawlers aren't counted.
  Clicks can optionally go to Google Analytics 4 as well.
- **Nothing is indexed**: every response carries `X-Robots-Tag: noindex`.
  Crawlers can still fetch links, since previews need that.
- **Admin sign-in**: a password plus, optionally, a 6-digit code from an
  authenticator app (TOTP). Sessions use a signed HttpOnly cookie scoped to
  `/admin`, sign-in is rate limited, and every change is checked for same
  origin. Each code works only once.

## How it's built

```
api/index.js        Vercel Function; every path is rewritten here (vercel.json)
src/app.js          routes /admin… to admin.js, everything else to visit.js
src/visit.js        redirects, password prompt, expiry, crawler previews
src/admin.js        admin JSON API (/admin/api/…)
src/store.js        links and stats in Redis
src/analytics.js    click recording + optional GA4 Measurement Protocol
src/meta.js         reads a destination's preview tags and image sizes
admin/              admin page: React + HeroUI, built by Vite
admin/public/       admin page icons (same as michaelren.dev)
```

The redirect function has no framework, and `@vercel/functions` is its only
runtime dependency. Data lives in Upstash Redis through its REST API. The
function is pinned to `syd1`, so put the database in Sydney too and each lookup
is a few milliseconds.

The admin page is a React app using HeroUI v3 components. `npm run build`
builds it into `public/admin/`, which Vercel serves as static files; Vercel
runs the build on every deploy.

**Cost**: free at personal scale. Vercel Hobby includes 1M function invocations
a month. Upstash's free tier covers 500K commands a month, and a click uses
about 2 requests (1 lookup + 1 stats write).

## Deploy

1. Push this repo to GitHub and import it into Vercel as a new project. The
   framework preset should be **Other**.
2. In the project, go to **Storage**, add **Upstash for Redis**, pick the
   **Sydney (ap-southeast-2)** region, and connect it. This sets
   `KV_REST_API_URL` and `KV_REST_API_TOKEN`.
3. Add these environment variables:
   - `ADMIN_PASSWORD`: your admin password.
   - `SESSION_SECRET`: a random string. Generate one with
     `openssl rand -base64 32`.
   - Recommended: `ADMIN_TOTP_SECRET`. Run `npm run totp-setup`, add the key it
     prints to your authenticator app, and set the printed value here.
   - Optional: `GA_MEASUREMENT_ID` and `GA_MEASUREMENT_PROTOCOL_API_SECRET`, the
     same values the old shortener project used.
4. Deploy, then check the deployment URL before moving the domain (see below).
5. Move `mre.to` from the old project to this one under **Settings → Domains**.
6. Import the old links. This skips any slug that already exists, so re-running
   it is safe:
   ```sh
   vercel link && vercel env pull .env.local
   npm run import-links
   ```

### Check a deployment

```sh
curl -sI https://<deployment>/            # 302 → https://michaelren.dev/
curl -sI https://<deployment>/nope        # 404, x-robots-tag: noindex
open https://<deployment>/admin           # sign in, add a link, click it
```

## Develop

```sh
npm install
npm run dev    # open localhost:5173/admin/ (live reload)
npm test
```

`npm run dev` runs two servers: the link server on `localhost:3000`, and Vite
on `localhost:5173`, which serves the admin page with live reload and passes
everything else to the link server. Locally, **Sign in** needs no password and
links are kept in memory. Set `DEV_REQUIRE_PASSWORD=1` to test the real
sign-in. To use the real database, run
`node --env-file=.env.local dev/server.js` in place of the link server.

## Environment

- `ADMIN_PASSWORD`: required. Changing it signs out every session.
- `SESSION_SECRET`: required. Signs session cookies.
- `ADMIN_TOTP_SECRET`: optional. When set, sign-in also needs a code from your
  authenticator app. Generate it with `npm run totp-setup`.
- `KV_REST_API_URL`, `KV_REST_API_TOKEN`: set by the Upstash integration.
  `UPSTASH_REDIS_REST_*` also works.
- `ROOT_URL`: where `mre.to/` goes before it's changed in the admin page.
  Defaults to `https://michaelren.dev/`.
- `STATS_TIMEZONE`: time zone for the daily click counts. Defaults to
  `Australia/Melbourne`.
- `GA_MEASUREMENT_ID`, `GA_MEASUREMENT_PROTOCOL_API_SECRET`: optional. Sends a
  `shortlink_click` event to GA4 for each click.
