// Vite builds the three pages (kiosk, console, wallet) from app/web into app/dist, which the Python server serves.
// npm start = build + start the server. npm run dev = live-reload dev server; run python3 app/server.py next to it for the API.
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const here = p => fileURLToPath(new URL(p, import.meta.url));
const API = 'http://127.0.0.1:8000';
// Same short page URLs as the Python server (backend/routes.py PAGES).
const PAGES = { '/': '/kiosk.html', '/kiosk': '/kiosk.html', '/console': '/console.html', '/wallet': '/wallet.html' };

export default defineConfig({
  root: here('app/web'),
  build: {
    outDir: here('app/dist'),
    emptyOutDir: true,
    // public/vendor (MobileCLIP model, transformers.js + WASM, fonts, QR encoder: 86 MB) is not copied into dist;
    // the Python server serves /vendor/ straight from app/web/public/vendor.
    copyPublicDir: false,
    rollupOptions: { input: { kiosk: here('app/web/kiosk.html'), console: here('app/web/console.html'), wallet: here('app/web/wallet.html') } }
  },
  server: { port: 5173, proxy: { '/api': API, '/claim': API } },
  plugins: [{
    name: 'page-aliases',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const [path, query] = req.url.split('?');
        const to = PAGES[path.replace(/\/$/, '') || '/'];
        if (to) req.url = to + (query ? '?' + query : '');
        next();
      });
    }
  }]
});
