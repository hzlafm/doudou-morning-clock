import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const basePath = process.env.VITE_BASE_PATH || '/';

export default defineConfig({
  base: basePath,
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        lang: 'zh-CN',
        name: '乖乖柚小家',
        short_name: '乖乖柚小家',
        description: '乖乖兔与柚柚的全天同频生活小家（纯本地离线版）',
        theme_color: '#F2E4D1',
        background_color: '#F2E4D1',
        display: 'standalone',
        orientation: 'landscape',
        start_url: basePath,
        scope: basePath,
        icons: [
          {
            src: 'icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: 'icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,webp}'],
        globIgnores: ['**/bunny-demo.html'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        runtimeCaching: [
          {
            urlPattern: /\/(?:audio|music)\/.*\.mp3$/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'guaiguai-audio-v2',
              rangeRequests: true,
              cacheableResponse: {
                statuses: [200],
              },
              expiration: {
                maxEntries: 1400,
                maxAgeSeconds: 90 * 24 * 60 * 60,
              },
            },
          },
        ],
      },
    }),
  ],
});
