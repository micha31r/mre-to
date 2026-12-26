import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { defineConfig } from "vite";
import type { Plugin } from "vite";

import { serveFunction } from "./dev/serve_function.ts";
import { HomePage } from "./web/src/home_page.tsx";


/**
 * Puts the home page into index.html, so it needs no code in the browser.
 */
function renderHomePage(): Plugin {
  return {
    name: "render-home-page",
    transformIndexHtml(html) {
      return html.replace("<!-- home_page.tsx -->", renderToStaticMarkup(createElement(HomePage)));
    },
  };
}

export default defineConfig({
  root: "web",
  appType: "mpa",
  plugins: [react(), tailwindcss(), renderHomePage(), serveFunction()],
  build: {
    outDir: "../dist",
    emptyOutDir: true,
    rolldownOptions: {
      input: ["index.html", "admin.html"].map((file) => `${import.meta.dirname}/web/${file}`),
      output: {
        // server/pages.ts needs the name of index.css.
        entryFileNames: "assets/[name].js",
        chunkFileNames: "assets/[name].js",
        assetFileNames: "assets/[name][extname]",
      },
    },
  },
});
