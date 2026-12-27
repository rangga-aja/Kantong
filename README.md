# Kantong

Aplikasi PWA dan Android (Capacitor) pencatatan keuangan pribadi berbahasa Indonesia yang berjalan 100% offline. Semua nominal dicatat dalam rupiah bulat dan disimpan di IndexedDB browser. Tidak ada akun, server, atau sinkronisasi cloud.

## Fitur

- Catat pemasukan, pengeluaran, dan transfer antar kantong.
- Kantong anggaran dan tabungan dengan target, batas anggaran, serta arsip kantong.
- Bagi Uang otomatis memakai preset atau nominal manual per kantong.
- Riwayat transaksi dengan filter per kantong dan hapus catatan.
- Kelola preset pembagian uang.
- Catat otomatis dari notifikasi bank/e-wallet Android secara 100% lokal (dengan Antrean Gagal Auto & Log Debug).
- Cadangkan dan pulihkan data lewat file JSON, atau reset ke contoh awal.
- Penasihat Kana offline: 19 sprite pseudo-L2D, 24 klip suara lokal, tombol bisu, reaksi transaksi, serta panel ringkas yang tersimpan lintas tab dan reload.
- Tema adaptif warna wallpaper Android 12+ (Material You) dengan fallback krem/hijau.
- Bisa dipasang sebagai PWA atau APK Android dan tetap berjalan tanpa koneksi.

## Teknologi

- React 19 dan TypeScript
- Vite 8 dan Tailwind CSS 4
- vite-plugin-pwa (Workbox) untuk precache offline
- Capacitor 9 untuk Android
- IndexedDB lewat `idb`
- Tes domain memakai `node:test`

## Menjalankan

Butuh Node.js versi LTS terbaru dan npm.

```bash
npm install
npm run dev
```

Server pengembangan berjalan di `http://localhost:5173`.

Perintah lain:

| Perintah | Fungsi |
| --- | --- |
| `npm test` | Menjalankan tes domain |
| `npm run build` | Cek TypeScript lalu build produksi ke `dist/` |
| `npm run preview` | Menyajikan hasil build di `http://localhost:4173` |
| `npm run android:sync` | Build produksi lalu sinkronisasi ke proyek Android |

## PWA dan Aset Offline

`vite.config.ts` memindai aset Kana saat build:

- Sprite WebP/PNG yang tersedia di `public/mascot/kana/` masuk ke precache service worker.
- Latar memakai salah satu dari `bg.webp`, `bg.png`, `bg.jpg`, atau `bg.jpeg` yang ada di `public/mascot/kana/`.
- Klip suara di `public/mascot/kana/audio/` dan ikon aplikasi ikut di-precache.
- Sprite yang tidak tersedia tidak diminta browser. Bila gambar gagal dimuat, tampilan memakai cadangan SVG lokal tanpa gambar rusak.

## Struktur Proyek

```text
public/               aset statis, ikon PWA, sprite/audio/latar Kana
src/data/             akses IndexedDB, backup JSON, bridge notifikasi Android
src/domain/           logika uang, ledger, pembagian, cadangan, parser notifikasi, penasihat, dan tes
src/state/            hook state aplikasi
src/ui/               layar dan komponen antarmuka (KanaStage, AdvisorCard, dll.)
src/App.tsx           kerangka aplikasi, header, kartu Kana, navigasi tab
src/index.css         gaya global, animasi, dan aturan reduced-motion
vite.config.ts        konfigurasi Vite, PWA, dan pemindaian aset Kana
android/              proyek Capacitor Android + plugin NotificationCapture lokal
```

## Lisensi

MIT. Lihat [LICENSE](LICENSE).
