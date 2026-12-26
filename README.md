# mre.to

A personal home page with a description and projects. The build turns it into
one HTML file, which has no framework code in the browser.

The [shortener](https://github.com/micha31r/mre-shortener) serves `mre.to`. Its
setting `HOME_URL` is the address of this page, which it shows at
`https://mre.to/`. The pictures and fonts are loaded from this project's own
address.

## Change the page

The description and the links at the end are in `src/home_page.tsx`, and the
page's title and data for search engines are in `index.html`.

To add a project:

1. Build its preview in `src/project_previews.tsx`. A preview moves with the CSS
   in `src/project_previews.css`.
2. Add the project to `src/projects.ts`, with the sentence around its name.

A smaller project only goes into the second list of `src/projects.ts`.

## Develop

```sh
npm install
npm run dev
npm run build
```

`npm run dev` serves the page on `http://localhost:5173`.

## Deploy

Vercel deploys the `main` branch. A change is on `mre.to` after about a minute,
from the second visit on.

For a new Vercel project:

1. Import the repository. Keep **Enable access to System Environment Variables**
   on, because the build reads the project's own address from them.
2. Set `HOME_URL` of the shortener to the project's `https://….vercel.app`
   address, and redeploy the shortener.

Redeploy this project after changing its domain, so that the addresses of the
pictures and fonts are right.

## Licence

The code is under the [MIT licence](LICENSE). The description and the pictures
of me are not.
