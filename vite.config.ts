import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

const DAFTAR_SPRITE_KANA = [
  'netral',
  'netral_bicara',
  'netral_bicara_lebar',
  'blink_half',
  'blink',
  'senang_tutup',
  'senang_bicara',
  'senang_humming',
  'tegas',
  'tegas_bicara',
  'khawatir',
  'khawatir_bicara',
  'malu',
  'malu_bicara',
  'smug',
  'smug_bicara',
  'kaget',
  'ngantuk',
  'ngantuk_nguap',
] as const;

// Pindai sprite Kana yang ada di public/mascot/kana (prioritas .webp lalu .png) agar tidak memicu 404.
const spriteKana = Object.fromEntries(
  DAFTAR_SPRITE_KANA.map((nama) => {
    const ext = ['webp', 'png'].find((e) => existsSync(resolve('public/mascot/kana', `${nama}.${e}`)));
    return [nama, ext ? `${nama}.${ext}` : null];
  }),
);

const audioKana = Object.fromEntries(
  [
    'tap_1',
    'tap_2',
    'tap_3',
    'malu_1',
    'smug_1',
    'sapa_kosong',
    'sapa_pagi',
    'sapa_malam',
    'bagi_1',
    'bagi_2',
    'target_dekat',
    'tegas_1',
    'tegas_2',
    'khawatir_1',
    'khawatir_2',
    'backup_sukses',
    'transfer_sukses',
    'kaget_masuk',
    'kaget_keluar',
    'auto_gagal',
    'idle_hum',
    'idle_1',
    'idle_2',
    'idle_3',
  ].map((nama) => [nama, existsSync(resolve('public/mascot/kana/audio', `${nama}.mp3`))]),
);

const bgKana =
  ['bg.webp', 'bg.png', 'bg.jpg', 'bg.jpeg']
    .map((nama) => `mascot/kana/${nama}`)
    .find((rel) => existsSync(resolve('public', rel))) ?? null;

export default defineConfig({
  base: './',
  define: {
    __KANA_SPRITES__: JSON.stringify(spriteKana),
    __KANA_AUDIO__: JSON.stringify(audioKana),
    __KANA_BG__: JSON.stringify(bgKana),
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: null,
      includeAssets: [
        'favicon.ico',
        'apple-touch-icon-180x180.png',
        'logo.svg',
        'mascot/kana/*.{webp,png,svg,jpg,jpeg}',
        'mascot/kana/audio/*.{mp3,ogg}',
      ],
      manifest: {
        name: 'Kantong - Catatan Keuangan',
        short_name: 'Kantong',
        description: 'Catat pemasukan, bagi ke kantong, 100% offline.',
        lang: 'id',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        theme_color: '#0F5132',
        background_color: '#F4EFE4',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,webmanifest}', 'mascot/kana/**/*.{webp,png,svg,jpg,jpeg,mp3,ogg}'],
        globIgnores: ['**/*.apk'],
        navigateFallback: 'index.html',
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      },
    }),
  ],
});
