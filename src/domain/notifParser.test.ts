import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DAFTAR_APP_NOTIF,
  diagnoseNotification,
  isValidPackageId,
  labelSumberApp,
  parseJumlahIdr,
  parseNotifikasi,
  parsePaymentNotification,
  type NotifikasiMentah,
} from './notifParser.ts';

function buatNotif(override: Partial<NotifikasiMentah> = {}): NotifikasiMentah {
  return {
    id: 'n-1',
    packageName: 'com.bca',
    title: 'Transaksi Berhasil',
    text: 'Pembayaran QRIS sebesar Rp 45.000 di Kopi Kenangan berhasil.',
    postedAt: 1_700_000_000_000,
    ...override,
  };
}

test('DAFTAR_APP_NOTIF memuat 15 aplikasi bank dan e-wallet populer Indonesia', () => {
  assert.equal(DAFTAR_APP_NOTIF.length, 15);
  assert.equal(labelSumberApp('com.bca'), 'BCA mobile');
  assert.equal(labelSumberApp('com.bca.mybca.omni.android'), 'myBCA');
  assert.equal(labelSumberApp('id.co.bri.brimo'), 'BRImo');
  assert.equal(labelSumberApp('id.bmri.livin'), "Livin' Mandiri");
  assert.equal(labelSumberApp('src.com.bni'), 'BNI Mobile');
  assert.equal(labelSumberApp('id.bni.wondr'), 'wondr by BNI');
  assert.equal(labelSumberApp('com.gojek.app'), 'GoPay/Gojek');
  assert.equal(labelSumberApp('com.gojek.gopay'), 'GoPay App');
  assert.equal(labelSumberApp('id.dana'), 'DANA');
  assert.equal(labelSumberApp('ovo.id'), 'OVO');
  assert.equal(labelSumberApp('com.shopee.id'), 'ShopeePay/Shopee');
  assert.equal(labelSumberApp('com.shopeepay.id'), 'ShopeePay App');
  assert.equal(labelSumberApp('id.co.bankbkemobile.digitalbank'), 'SeaBank');
  assert.equal(labelSumberApp('com.jago.digitalBanking'), 'Bank Jago');
  assert.equal(labelSumberApp('com.btpn.dc'), 'Jenius');
  assert.equal(labelSumberApp('com.contoh.dompetku'), 'Dompetku');
  assert.equal(labelSumberApp(''), 'Aplikasi');
});

test('isValidPackageId memvalidasi format package Android', () => {
  assert.equal(isValidPackageId('com.bca'), true);
  assert.equal(isValidPackageId('id.co.bri.brimo'), true);
  assert.equal(isValidPackageId('com.jago.digitalBanking'), true);
  assert.equal(isValidPackageId('com.contoh_app.v2'), true);
  assert.equal(isValidPackageId('bca'), false);
  assert.equal(isValidPackageId('123.bca'), false);
  assert.equal(isValidPackageId('com.bca.'), false);
  assert.equal(isValidPackageId('com..bca'), false);
  assert.equal(isValidPackageId('com.bca-app'), false);
  assert.equal(isValidPackageId(''), false);
});

test('parseJumlahIdr menangani format Rp, IDR, titik/koma ribuan, sen, dan tanda baca akhir', () => {
  assert.equal(parseJumlahIdr('Rp 50.000'), 50_000);
  assert.equal(parseJumlahIdr('Rp. 1.250.000,00'), 1_250_000);
  assert.equal(parseJumlahIdr('IDR 75,000.00.'), 75_000);
  assert.equal(parseJumlahIdr('Rp25000,5'), 25_000);
  assert.equal(parseJumlahIdr('IDR 1.500.000,'), 1_500_000);
  assert.equal(parseJumlahIdr('Rp 0'), null);
  assert.equal(parseJumlahIdr('Rp 99.999.999.999.999'), null);
  assert.equal(parseJumlahIdr('Tanpa nominal'), null);
});

test('parseNotifikasi mem-parse pengeluaran dari berbagai bank dan e-wallet', () => {
  const hasil = parseNotifikasi(buatNotif());
  assert.ok(hasil);
  assert.equal(hasil.arah, 'pengeluaran');
  assert.equal(hasil.jumlah, 45_000);
  assert.equal(hasil.sumberApp, 'BCA mobile');
  assert.equal(
    hasil.keterangan,
    '[Auto · BCA mobile] Pembayaran QRIS sebesar Rp 45.000 di Kopi Kenangan berhasil.',
  );

  const kartuKredit = parseNotifikasi(
    buatNotif({
      packageName: 'id.bmri.livin',
      title: 'Pembayaran Kartu Kredit',
      text: 'Pembayaran kartu kredit sebesar Rp 1.200.000 berhasil.',
    }),
  );
  assert.ok(kartuKredit);
  assert.equal(kartuKredit.arah, 'pengeluaran');
  assert.equal(kartuKredit.jumlah, 1_200_000);
});

test('parseNotifikasi mem-parse pemasukan dengan benar', () => {
  const masuk = parseNotifikasi(
    buatNotif({
      packageName: 'id.co.bri.brimo',
      title: 'Transfer Masuk',
      text: 'Anda menerima dana sebesar IDR 2.500.000,00 dari Budi.',
    }),
  );
  assert.ok(masuk);
  assert.equal(masuk.arah, 'pemasukan');
  assert.equal(masuk.jumlah, 2_500_000);
  assert.equal(masuk.sumberApp, 'BRImo');

  const kredit = parseNotifikasi(
    buatNotif({
      packageName: 'com.bca',
      title: 'Mutasi Rekening',
      text: 'Rekening Anda dikredit / kredit sebesar Rp 500.000.',
    }),
  );
  assert.ok(kredit);
  assert.equal(kredit.arah, 'pemasukan');
  assert.equal(kredit.jumlah, 500_000);
});

test('parseNotifikasi menolak noise namun aman terhadap batas kata (shopping/topping/kopi pinang)', () => {
  const daftarNoise = [
    'Kode OTP Anda adalah 123456 untuk pembayaran Rp 50.000',
    'Kode verifikasi transaksi Rp 100.000 jangan dibagikan',
    'Masukkan PIN Anda untuk pembayaran Rp 50.000',
    'Dapatkan cashback Rp 20.000 untuk pembayaran QRIS',
    'Diskon spesial Rp 30.000 untuk pembelian hari ini',
    'Promo menarik pembayaran Rp 10.000',
    'Voucher belanja Rp 50.000 diterima',
    'Gratis ongkir Rp 15.000 untuk pembelian',
    'Menangkan undian Rp 1.000.000',
    'Hadiah saldo Rp 50.000 untuk Anda',
    'Pembayaran Rp 50.000 gagal diproses',
    'Transaksi debit Rp 50.000 ditolak',
    'Pembayaran Rp 50.000 dibatalkan',
    'Tagihan Rp 50.000 sudah kadaluarsa',
    'Tagihan Rp 50.000 sudah kedaluwarsa',
    'Menunggu pembayaran Rp 50.000',
  ];
  for (const text of daftarNoise) {
    assert.equal(parseNotifikasi(buatNotif({ text })), null, `Seharusnya ditolak: ${text}`);
  }

  // Word-boundary safe: "shopping", "topping", "kopi pinang" tidak boleh terkena \bpin\b
  const aman = [
    'Pembayaran Shopping Bag Rp 120.000 berhasil',
    'Pembelian Topping Keju Rp 15.000 berhasil',
    'Pembayaran QRIS Kopi Pinang Rp 28.000 berhasil',
  ];
  for (const text of aman) {
    const hasil = parseNotifikasi(buatNotif({ text }));
    assert.ok(hasil, `Seharusnya diterima: ${text}`);
    assert.equal(hasil.arah, 'pengeluaran');
  }
});

test('parseNotifikasi menolak notifikasi ambigu (kedua arah cocok) atau tanpa arah', () => {
  assert.equal(
    parseNotifikasi(
      buatNotif({
        title: 'Info',
        text: 'Pembayaran Rp 50.000 dan transfer masuk Rp 50.000',
      }),
    ),
    null,
  );
  assert.equal(
    parseNotifikasi(
      buatNotif({
        title: 'Info Saldo',
        text: 'Saldo Anda saat ini Rp 500.000',
      }),
    ),
    null,
  );
});

test('parseNotifikasi memangkas ringkasan keterangan maksimal 80 karakter', () => {
  const panjang = `Pembayaran QRIS sebesar Rp 50.000 di ${'Merchant Sangat Panjang Sekali '.repeat(4)}`;
  const hasil = parseNotifikasi(buatNotif({ text: panjang }));
  assert.ok(hasil);
  const awalan = '[Auto · BCA mobile] ';
  assert.ok(hasil.keterangan.startsWith(awalan));
  const ringkasan = hasil.keterangan.slice(awalan.length);
  assert.ok(ringkasan.length <= 80);
  assert.ok(ringkasan.endsWith('…'));
});

test('diagnoseNotification & parsePaymentNotification kasus 1: Bank Jago uang masuk Rp50.000', () => {
  const raw = {
    packageName: 'com.jago.digitalBanking',
    title: 'Uang Masuk',
    text: 'Kamu terima Rp50.000 ke Kantong Utama',
    postedAt: 1_700_000_000_001,
  };
  const diag = diagnoseNotification(raw);
  assert.equal(diag.matched, true);
  assert.equal(diag.reason, 'Cocok: Pemasukan Rp50.000');
  assert.ok(diag.parsed);
  assert.equal(diag.parsed.direction, 'pemasukan');
  assert.equal(diag.parsed.amount, 50_000);
  assert.deepEqual(parsePaymentNotification(raw), diag.parsed);
});

test('diagnoseNotification & parsePaymentNotification kasus 2: ShopeePay isi saldo Rp100.000,00', () => {
  const raw = {
    packageName: 'com.shopeepay.id',
    title: 'Isi Saldo Berhasil',
    text: 'Saldo bertambah Rp100.000,00 dari Bank Jago',
    postedAt: 1_700_000_000_002,
  };
  const diag = diagnoseNotification(raw);
  assert.equal(diag.matched, true);
  assert.equal(diag.reason, 'Cocok: Pemasukan Rp100.000');
  assert.ok(diag.parsed);
  assert.equal(diag.parsed.direction, 'pemasukan');
  assert.equal(diag.parsed.amount, 100_000);
});

test('diagnoseNotification & parsePaymentNotification kasus 3: Bank Jago kirim uang Rp25.000', () => {
  const raw = {
    packageName: 'com.jago.digitalBanking',
    title: 'Kirim Uang Berhasil',
    text: 'Transfer ke Warung Rp25.000 berhasil',
    postedAt: 1_700_000_000_003,
  };
  const diag = diagnoseNotification(raw);
  assert.equal(diag.matched, true);
  assert.equal(diag.reason, 'Cocok: Pengeluaran Rp25.000');
  assert.ok(diag.parsed);
  assert.equal(diag.parsed.direction, 'pengeluaran');
  assert.equal(diag.parsed.amount, 25_000);
});

test('diagnoseNotification kasus 4: menolak promo/cashback Shopee', () => {
  const raw = {
    packageName: 'com.shopee.id',
    title: 'Cashback Rp50.000',
    text: 'Promo spesial hari ini!',
    postedAt: 1_700_000_000_004,
  };
  const diag = diagnoseNotification(raw);
  assert.equal(diag.matched, false);
  assert.equal(diag.reason, 'Ditolak: Promo/OTP');
  assert.equal(diag.parsed, null);
  assert.equal(parsePaymentNotification(raw), null);
});

test('diagnoseNotification kasus 5: menolak notifikasi tanpa nominal', () => {
  const raw = {
    packageName: 'com.jago.digitalBanking',
    title: 'Info',
    text: 'Cek ringkasan bulanan kamu',
    postedAt: 1_700_000_000_005,
  };
  const diag = diagnoseNotification(raw);
  assert.equal(diag.matched, false);
  assert.equal(diag.reason, 'Ditolak: Nominal tidak ditemukan');
  assert.equal(diag.parsed, null);
});

test('diagnoseNotification kasus 6: menolak notifikasi di luar allowlist', () => {
  const raw = {
    packageName: 'com.unknown.app',
    title: 'Uang Masuk',
    text: 'Terima Rp10.000',
    postedAt: 1_700_000_000_006,
  };
  const diag = diagnoseNotification(raw, false);
  assert.equal(diag.matched, false);
  assert.equal(diag.reason, 'Ditolak: Bukan allowlist');
  assert.equal(diag.parsed, null);
});
