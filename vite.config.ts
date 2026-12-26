import tailwindcss from "@tailwindcss/vite";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { defineConfig } from "vite";
import type { Plugin } from "vite";

import { HomePage } from "./src/home_page.tsx";


const { VERCEL_ENV, VERCEL_PROJECT_PRODUCTION_URL } = process.env;

/**
 * Puts the home page into index.html, so it needs no code in the browser.
 */
function renderHomePage(): Plugin {
  return {
    name: "render-home-page",
    transformIndexHtml: {
      order: "pre",
      handler(html) {
        return html.replace("<!-- home_page.tsx -->", renderToStaticMarkup(createElement(HomePage)));
      },
    },
  };
}

/**
 * Puts the CSS into the HTML, because the shortener can show the HTML of an earlier
 * deployment, whose CSS file is gone by then.
 */
function finishHtml(): Plugin {
  return {
    name: "finish-html",
    apply: "build",
    transformIndexHtml(html, { bundle = {} }) {
      const css = Object.values(bundle).find(({ fileName }) => fileName.endsWith(".css"));
      const photo = html.match(/og:image" content="(.*?)"/)?.[1];

      if (css?.type !== "asset" || photo === undefined) {
        throw new Error("The page has no CSS or no og:image.");
      }

      delete bundle[css.fileName];
      return html
        .replace(/<link rel="stylesheet".*?>/, () => `<style>${css.source}</style>`)
        // The data for search engines is the only place where Vite leaves this address.
        .replace("/src/icon.png", photo);
    },
  };
}

export default defineConfig({
  appType: "mpa",
  // The shortener shows the HTML under its own domain, so the files need this one.
  base: VERCEL_ENV === "production" ? `https://${VERCEL_PROJECT_PRODUCTION_URL}/` : "/",
  plugins: [tailwindcss(), renderHomePage(), finishHtml()],
});
