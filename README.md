# mre.to

A personal website and link shortener:

| Address | What it shows |
| --- | --- |
| `mre.to` | The home page, with a description and projects. |
| `mre.to/<address>` | Opens a short link. |
| `mre.to/admin` | Where the links are managed. |

## Change the home page

The description is in `web/src/home_page.tsx`, and the page's title and data for
search engines are in `web/index.html`.

To add a project:

1. Build its preview in `web/src/project_previews.tsx`. The page has no code in
   the browser, so a preview moves with the CSS in `project_previews.css`.
2. Add the project to `web/src/projects.ts`.

## Short links

An address can have several parts, such as `talks/2026`, and its case does not
matter. An empty address gets five random characters.

| Option | What it does |
| --- | --- |
| Share codes | Names the places where a link is shared. `mre.to/in?code=poster` opens the same page as `mre.to/in`, and is counted as `poster`. A code works without being saved. |
| UTM links | Copies the link with `utm_source` and other UTM tags. |
| Custom preview | Replaces the title, description or image that chat apps show. The destination fills in the rest. |
| Expiry | Shows "This link has expired" from a date and time on. |
| Password | Asks visitors for a password, and keeps the destination out of the preview. |

All parameters of a visit are passed on to the destination, except for `code`.

## Statistics

Every opened link and view of the home page is sent to the
[telemetry service](https://telemetry.mre.to) after the visitor has the
response. The site works the same when the service cannot be reached.

| Item | Sent for |
| --- | --- |
| `link.opened` | A person who opened a link, or unlocked one with a password. |
| `page.viewed` | A view of the home page, with the tag `path`. |

Both have these tags, if they are known:

| Tag | Value |
| --- | --- |
| `link` | The link's address, such as `talks/2026`. |
| `source` | The first of these: the share code, `utm_source` or a similar parameter, the name of the referrer, the app whose browser was used, the ad platform of a click ID, or `Direct`. |
| `code` | The share code. |
| `medium`, `campaign`, `term`, `content` | The UTM tags. |
| `referrer` | The site that the visitor came from. |
| `country` | The visitor's country. |

To see one link in the telemetry service, filter by its tag, such as
`link:talks/2026`, and group by another tag.

## Develop

```sh
npm install
npm run dev
npm test
npm run build
```

`npm run dev` serves the whole site on `http://localhost:5173`. The admin
password is `dev`, and links are kept in memory. Settings in `.env.local`
replace the ones for development.

| Folder | Contents |
| --- | --- |
| `api` | The Vercel function, which answers everything that is not a file. |
| `server` | The code of the function. |
| `web` | The home page and the admin page. |
| `dev` | Runs the function in Vite. |

## Deploy

Vercel deploys the `main` branch. For a new Vercel project:

1. Import the repository.
2. Under **Storage**, add **Upstash for Redis** in Sydney, where the function
   runs. This sets the address and token of the database.
3. Add the other settings.

## Settings

These are environment variables:

| Name | Value |
| --- | --- |
| `ADMIN_PASSWORD` | The password of the admin page. Changing it logs out every browser. |
| `SESSION_SECRET` | Signs the session cookies. Create one with `openssl rand -base64 32`. |
| `ADMIN_TOTP_SECRET` | Optional. Asks for a code of an authenticator app. Create one with `npm run create-totp-secret`. |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | The Redis database. |
| `TELEMETRY_URL`, `TELEMETRY_KEY` | Optional. The address of the telemetry service, and a service key of its project for this site. |
