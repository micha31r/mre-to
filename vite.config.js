// Builds the admin page (admin/) into public/admin/, which Vercel serves as
// static files. `npm run dev` runs this with hot reload on :5173 and sends API
// calls to the local server on :3000.
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const path = (p) => fileURLToPath(new URL(p, import.meta.url));

// In dev, serve the visitor pages' stylesheet at its production address,
// compiled live from admin/src/pages.css (?direct makes Vite send plain CSS).
const visitorPagesCss = {
  name: 'visitor-pages-css',
  configureServer(server) {
    server.middlewares.use((req, _res, next) => {
      if (req.url === '/admin/assets/pages.css') req.url = '/admin/src/pages.css?direct';
      next();
    });
  },
};

export default defineConfig({
  root: 'admin',
  base: '/admin/',
  plugins: [react(), tailwindcss(), visitorPagesCss],
  build: {
    outDir: '../public/admin',
    emptyOutDir: true,
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      // The admin app, plus the visitor pages' stylesheet (see admin/src/pages.css).
      input: { main: path('admin/index.html'), pages: path('admin/src/pages.css') },
      output: {
        // A fixed name, so the server-rendered pages can link to it.
        assetFileNames: (asset) => ((asset.names ?? [asset.name]).includes('pages.css') ? 'assets/pages.css' : 'assets/[name]-[hash][extname]'),
      },
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    // Everything except the admin page itself goes to the local server, so
    // short links copied from this page (e.g. localhost:5173/resume) work too.
    // Keep the original Host so the API's same-origin check sees one origin.
    proxy: {
      '/admin/api': { target: 'http://127.0.0.1:3000', changeOrigin: false },
      '^/(?!admin(/|$)|@|src/|node_modules/).*': { target: 'http://127.0.0.1:3000', changeOrigin: false },
    },
  },
});
