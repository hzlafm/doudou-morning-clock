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
      includeAssets: ['audio/*.mp3', 'scenes/*.png', 'scenes/*.webp', 'icons/*.png'],
      manifest: {
        lang: 'zh-CN',
        name: '豆豆兔早安座钟',
        short_name: '豆豆兔座钟',
        description: '同频小兔子早起闯关习惯座钟（纯本地离线版）',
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
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,mp3}'],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
      },
    }),
  ],
});
