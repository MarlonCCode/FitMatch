import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'FitMatch — Personalised Exercise Matching',
        short_name: 'FitMatch',
        description:
          'Deterministic, explainable exercise and workout recommendations from a 1,324-exercise dataset. Works offline; your data stays on your device.',
        theme_color: '#0B0F14',
        background_color: '#0B0F14',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // The app shell and dataset are precached. Exercise media is large
        // (~137 MB), so it is cached lazily as the user encounters it rather
        // than forced onto the device up front.
        globPatterns: ['**/*.{js,css,html,svg,woff2}'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        runtimeCaching: [
          {
            urlPattern: /\/media\/.*\.(gif|jpg|jpeg|png)$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'fitmatch-exercise-media',
              expiration: { maxEntries: 600, maxAgeSeconds: 60 * 60 * 24 * 30 },
            },
          },
        ],
      },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        // The exercise catalogue is ~1.1 MB and changes only when the dataset
        // is rebuilt, while app code changes constantly. Splitting them lets a
        // returning user re-download the app shell without the catalogue.
        manualChunks: (id: string) =>
          id.includes('src/data/exercises.json') ? 'exercise-catalogue' : undefined,
      },
    },
    chunkSizeWarningLimit: 1200,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
