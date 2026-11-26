// Builds the admin page (admin/) into public/admin/, which Vercel serves as
// static files. `npm run dev` runs this with hot reload on :5173 and sends API
// calls to the local server on :3000.
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  root: 'admin',
  base: '/admin/',
  plugins: [react(), tailwindcss()],
  build: { outDir: '../public/admin', emptyOutDir: true, chunkSizeWarningLimit: 1200 },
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
