import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Absolute site URL for social share images. Vercel exposes its production domain at build time.
const siteUrl = (
  process.env.VITE_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '')
).replace(/\/$/, '');

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'site-url',
      transformIndexHtml: (html: string) => html.split('%SITE_URL%').join(siteUrl),
    },
  ],
  define: {
    global: 'globalThis',
  },
  resolve: {
    alias: {
      '@': '/src',
    },
  },
});
