import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  AUDIO_KANA,
  audioBagiHariIni,
  buatNasihatDariAudio,
  evaluateAdvisor,
  pilihAudioSetelahBagi,
  pilihSapaanWaktu,
  SEHARI_MS,
  siklusIdleKana,
  siklusKetukKana,
  TEKS_KANA,
  TIMELINE_KANA,
  TUJUH_HARI_MS,
  URUTAN_IDLE_KANA,
  urutanKetukKana,
  type AudioKana,
  type MascotMood,
  type NasihatKana,
} from './advisor.ts';
import { tanggalLokal } from './ledger.ts';
import type { Kantong, Transaksi } from './types.ts';

const NOW = new Date(2026, 11, 26, 12, 0, 0).getTime();
const HARI_INI = tanggalLokal(new Date(NOW));
const KEMARIN = tanggalLokal(new Date(NOW - SEHARI_MS));

let urut = 0;

function kantong(atas: Partial<Kantong> & Pick<Kantong, 'id' | 'nama'>): Kantong {
  return {
    jenis: 'anggaran',
    target: null,
    batas: null,
    warna: '#0f5132',
    arsip: false,
    dibuatPada: NOW - 30 * SEHARI_MS,
    ...atas,
  };
}

function trx(atas: Partial<Transaksi> & Pick<Transaksi, 'kantongId' | 'jenis' | 'jumlah'>): Transaksi {
  urut += 1;
  return {
    id: `t${urut}`,
    keterangan: '',
    tanggal: HARI_INI,
    dibuatPada: NOW - 60_000,
    batchId: null,
    ...atas,
  };
}

// Mengunci seluruh 24 kutipan Kana persis sesuai spesifikasi.
const HARAPAN: Record<AudioKana, string> = {
  tegas_1:
    'Hei! Kamu beli apa lagi sih sampai habis sebanyak itu?! Jangan bikin aku kesel dong, rem dikit belanjaannya!',
  tegas_2:
    'Pengeluaranmu lebih gede dari pemasukan, lho! Mau sampai kapan boros terus? Awas ya kalau jajan aneh-aneh lagi.',
  khawatir_1:
    'Eh, kantong ini udah tipis banget, lho... Tahan dulu ya jajannya, aku gak tega kalau nanti kamu pusing sendiri.',
  khawatir_2:
    'Tuh kan, saldonya sampai nol... Dasar bandel. Ya udah sini, gak usah murung gitu, kita atur pelan-pelan lagi dari awal.',
  target_dekat:
    'Eh, bentar lagi targetnya tembus tuh! Hebat juga kamu... nanti kalau udah tercapai, traktir aku kue ya. Gak terima penolakan!',
  bagi_1:
    'Nah, gitu dong! Rapi kan kalau nurut sama aku. Sebagai hadiahnya... hm, nanti aja deh kalau aku lagi baik.',
  bagi_2:
    'Bagus deh udah dipisah-pisahin. Aku cuma gak suka lihat uangmu berantakan aja, jangan ge-er ya!',
  sapa_kosong:
    'Ih, kantongnya masih kosong melompong tuh. Ayo bagi uangmu sekarang, masa aku disuruh nungguin saldo nol?',
  tap_1: 'Hmph, colek-colek melulu. Mau jajan ya? Cek sisa kantongmu dulu sana, jangan manja.',
  tap_2:
    'Jangan lupa backup datanya, ya. Aku gak mau lihat kamu panik kalau hilang... bukan karena aku khawatir, lho.',
  tap_3:
    'Jangan salah paham ya! Aku bukan lagi muji kamu, cuma... lumayan juga sih lihat kamu rajin nabung.',
  malu_1:
    'Jangan dilihatin terus gitu dong, bikin salting aja... Tapi kamu hebat sih selalu rajin nyatat... eh, barusan anggap gak denger ya!',
  smug_1:
    'Hehe, bener kan, kamu tuh gak bisa rapi kalau gak ada aku di sebelahmu! Boleh lho lebih berterima kasih sama aku?',
  idle_hum:
    'Hmhmm~ hmm-hmm~ ...Eh?! Hei, barusan kamu dengerin ya?! Aku bukan lagi senang kok, jangan salah paham!',
  idle_1:
    'Hei, dari tadi bengong aja ngelihatin layar. Lagi terpana sama aku ya? ...Canda doang kok, buruan pencet sana.',
  idle_2:
    'Huwaa... bosen nih. Kalau udah beres ngatur uangnya, jalan beli kue manis yuk? Tentu aja kamu yang traktir ya!',
  idle_3:
    'Hmmph... hei, lihat sini dong. Jahat banget sih aku dicuekin terus. Aku gak kesepian kok! Cuma... pengen diperhatiin kamu dikit aja, gitu lho.',
  kaget_masuk:
    'Wah?! Ada uang masuk tuh! Keren juga kamu, sini langsung kubagiin rapi ke kantongnya!',
  kaget_keluar:
    'Eh?! Barusan jajan lagi?! Udah kucatat otomatis lho, awas aja kalau boros!',
  auto_gagal:
    'Wah?! Mau kucatat otomatis tapi saldo kantong default-nya kurang... Cek dulu mau potong dari kantong mana ya?',
  sapa_pagi:
    'Pagi! Bagus deh udah bangun. Sini, hari ini kuawasin biar gak boros lagi.',
  sapa_malam:
    'Huwaa... udah malam banget tahu. Kalau udah beres ngecek uang, cepetan tidur ya... Awas kalau besok ngantuk.',
  backup_sukses:
    'Nah, rajin kan udah di-backup. Aman deh sekarang. Bener kan kata aku?',
  transfer_sukses:
    'Pindah kantong beres. Hehe, makin pinter aja nih ngatur uangnya.',
};

const terlihat = new Set<AudioKana>();

function periksa(entri: NasihatKana, audioId: AudioKana, mood: MascotMood): NasihatKana {
  terlihat.add(entri.audioId);
  assert.equal(entri.audioId, audioId);
  assert.equal(entri.mood, mood);
  assert.equal(entri.message, HARAPAN[audioId], `subtitle ${audioId} harus sama persis`);
  assert.equal(entri.message, TEKS_KANA[audioId]);
  assert.ok(entri.headline.length > 0);
  if (entri.cta) assert.ok(['bagiUang', 'pengaturan'].includes(entri.cta.targetTab));
  return entri;
}

function nilai(
  kantongList: Kantong[],
  transaksiList: Transaksi[],
  audioId: AudioKana,
  mood: MascotMood,
  nowMs = NOW,
): NasihatKana {
  return periksa(evaluateAdvisor(kantongList, transaksiList, nowMs), audioId, mood);
}

const BEBAS = kantong({ id: 'bebas', nama: 'Bebas' });

test('sapa_kosong: ledger kosong, mood netral, ajakan Bagi Uang dengan CTA', () => {
  const hasil = nilai([BEBAS], [], 'sapa_kosong', 'netral');
  assert.deepEqual(hasil.cta, { label: 'Mulai Bagi Uang', targetTab: 'bagiUang' });
});

test('tap_1: netral sehat (ada transaksi, saldo > 0) menyertakan total rupiah di detailNote', () => {
  const hasil = nilai(
    [BEBAS],
    [trx({ kantongId: 'bebas', jenis: 'setor', jumlah: 250_000, tanggal: KEMARIN })],
    'tap_1',
    'netral',
  );
  assert.equal(hasil.cta, undefined);
  assert.match(hasil.detailNote ?? '', /Rp 250\.000/);
});

test('bagi_1 (smug) lalu bagi_2 (malu) bergantian secara deterministik per batch hari ini', () => {
  const batch1 = [
    trx({ kantongId: 'bebas', jenis: 'setor', jumlah: 60_000, batchId: 'bagi-1' }),
    trx({ kantongId: 'bebas', jenis: 'setor', jumlah: 40_000, batchId: 'bagi-1' }),
  ];
  const hasil1 = nilai([BEBAS], batch1, 'bagi_1', 'smug');
  assert.match(hasil1.detailNote ?? '', /Rp 100\.000/);
  assert.equal(audioBagiHariIni(batch1, NOW), 'bagi_1');

  const batch2 = [...batch1, trx({ kantongId: 'bebas', jenis: 'setor', jumlah: 25_000, batchId: 'bagi-2' })];
  nilai([BEBAS], batch2, 'bagi_2', 'malu');
  assert.equal(audioBagiHariIni(batch2, NOW), 'bagi_2');

  const batch3 = [...batch2, trx({ kantongId: 'bebas', jenis: 'setor', jumlah: 10_000, batchId: 'bagi-3' })];
  nilai([BEBAS], batch3, 'bagi_1', 'smug');
  assert.equal(audioBagiHariIni(batch3, NOW), 'bagi_1');
});

test('setor tunggal tanpa batchId, transfer, atau batch kemarin tidak memicu bagi', () => {
  nilai([BEBAS], [trx({ kantongId: 'bebas', jenis: 'setor', jumlah: 100_000 })], 'tap_1', 'netral');

  const transfer = [
    trx({ kantongId: 'bebas', jenis: 'setor', jumlah: 100_000, tanggal: KEMARIN }),
    trx({ kantongId: 'bebas', jenis: 'transferKeluar', jumlah: 50_000, batchId: 'trf-1' }),
    trx({ kantongId: 'lain', jenis: 'transferMasuk', jumlah: 50_000, batchId: 'trf-1' }),
  ];
  nilai([BEBAS, kantong({ id: 'lain', nama: 'Lain' })], transfer, 'tap_1', 'netral');
  assert.equal(audioBagiHariIni(transfer, NOW), null);

  const kemarin = [
    trx({ kantongId: 'bebas', jenis: 'setor', jumlah: 100_000, batchId: 'bagi-kemarin', tanggal: KEMARIN }),
  ];
  nilai([BEBAS], kemarin, 'tap_1', 'netral');
  assert.equal(audioBagiHariIni(kemarin, NOW), null);
});

test('target_dekat: target tabungan tepat 80% tercapai, 79.999 belum, dengan timeline senang -> smug', () => {
  const daftar = [
    kantong({ id: 'tabungan', nama: 'Tabungan', jenis: 'tabungan', target: 100_000 }),
    BEBAS,
  ];
  const pas = nilai(
    daftar,
    [trx({ kantongId: 'tabungan', jenis: 'setor', jumlah: 80_000, tanggal: KEMARIN })],
    'target_dekat',
    'senang',
  );
  assert.match(pas.detailNote ?? '', /Rp 80\.000/);
  assert.match(pas.detailNote ?? '', /80%/);
  assert.match(pas.detailNote ?? '', /Rp 100\.000/);
  assert.deepEqual(pas.timeline, [
    { atMs: 0, mood: 'senang' },
    { atMs: 2500, mood: 'smug' },
  ]);

  nilai(
    daftar,
    [trx({ kantongId: 'tabungan', jenis: 'setor', jumlah: 79_999, tanggal: KEMARIN })],
    'tap_1',
    'netral',
  );
});

test('target_dekat didahulukan daripada bagi_1 saat target tercapai', () => {
  const daftar = [kantong({ id: 'tabungan', nama: 'Tabungan', jenis: 'tabungan', target: 100_000 }), BEBAS];
  const transaksi = [trx({ kantongId: 'tabungan', jenis: 'setor', jumlah: 80_000, batchId: 'bagi-x' })];
  nilai(daftar, transaksi, 'target_dekat', 'senang');
});

test('total saldo 0 setelah bagi hari ini menjadi khawatir_2, bukan bagi', () => {
  const transaksi = [
    trx({ kantongId: 'bebas', jenis: 'setor', jumlah: 100_000, batchId: 'bagi-2' }),
    trx({ kantongId: 'bebas', jenis: 'tarik', jumlah: 100_000 }),
  ];
  const hasil = nilai([BEBAS], transaksi, 'khawatir_2', 'khawatir');
  assert.deepEqual(hasil.cta, { label: 'Tambah Dana', targetTab: 'bagiUang' });
});

test('khawatir_1: sisa anggaran tepat 20% batas aman, 19.999 khawatir', () => {
  const daftar = [kantong({ id: 'kebutuhan', nama: 'Kebutuhan', batas: 100_000 })];
  const dasar = [trx({ kantongId: 'kebutuhan', jenis: 'setor', jumlah: 100_000, tanggal: KEMARIN })];

  const pas = nilai(daftar, [...dasar, trx({ kantongId: 'kebutuhan', jenis: 'tarik', jumlah: 80_000 })], 'tap_1', 'netral');
  assert.match(pas.detailNote ?? '', /Rp 20\.000/);

  const kurang = nilai(
    daftar,
    [...dasar, trx({ kantongId: 'kebutuhan', jenis: 'tarik', jumlah: 80_001 })],
    'khawatir_1',
    'khawatir',
  );
  assert.match(kurang.detailNote ?? '', /Rp 19\.999/);
  assert.match(kurang.detailNote ?? '', /Rp 100\.000/);
  assert.deepEqual(kurang.cta, { label: 'Tambah Dana', targetTab: 'bagiUang' });
});

test('khawatir_1: kantong arsip dan kantong tabungan berbatas diabaikan', () => {
  const daftar = [
    kantong({ id: 'arsip', nama: 'Arsip', batas: 100_000, arsip: true }),
    kantong({ id: 'tabungan', nama: 'Tabungan', jenis: 'tabungan', batas: 100_000 }),
    BEBAS,
  ];
  nilai(daftar, [trx({ kantongId: 'bebas', jenis: 'setor', jumlah: 50_000, tanggal: KEMARIN })], 'tap_1', 'netral');
});

test('tegas_1: pengeluaran 24 jam tepat 50% batas belum kena, 50.001 kena', () => {
  const daftar = [kantong({ id: 'kebutuhan', nama: 'Kebutuhan', batas: 100_000 }), BEBAS];
  const dasar = [
    trx({ kantongId: 'kebutuhan', jenis: 'setor', jumlah: 100_000, tanggal: KEMARIN }),
    trx({ kantongId: 'bebas', jenis: 'setor', jumlah: 1_000_000, tanggal: KEMARIN }),
  ];

  nilai(daftar, [...dasar, trx({ kantongId: 'kebutuhan', jenis: 'pengeluaran', jumlah: 50_000 })], 'tap_1', 'netral');

  const lewat = nilai(
    daftar,
    [
      ...dasar,
      trx({ kantongId: 'kebutuhan', jenis: 'pengeluaran', jumlah: 50_000 }),
      trx({ kantongId: 'kebutuhan', jenis: 'pengeluaran', jumlah: 1 }),
    ],
    'tegas_1',
    'tegas',
  );
  assert.match(lewat.detailNote ?? '', /Kebutuhan/);
  assert.match(lewat.detailNote ?? '', /Rp 50\.001/);
  assert.match(lewat.detailNote ?? '', /Rp 100\.000/);
});

test('tegas_1: batas jendela 24 jam inklusif di now - 24 jam, eksklusif 1 ms lebih lama', () => {
  const daftar = [kantong({ id: 'kebutuhan', nama: 'Kebutuhan', batas: 100_000 }), BEBAS];
  const dasar = [
    trx({ kantongId: 'kebutuhan', jenis: 'setor', jumlah: 100_000, tanggal: KEMARIN }),
    trx({ kantongId: 'bebas', jenis: 'setor', jumlah: 1_000_000, tanggal: KEMARIN }),
  ];

  nilai(
    daftar,
    [...dasar, trx({ kantongId: 'kebutuhan', jenis: 'pengeluaran', jumlah: 60_000, dibuatPada: NOW - SEHARI_MS })],
    'tegas_1',
    'tegas',
  );
  nilai(
    daftar,
    [...dasar, trx({ kantongId: 'kebutuhan', jenis: 'pengeluaran', jumlah: 60_000, dibuatPada: NOW - SEHARI_MS - 1 })],
    'tap_1',
    'netral',
  );
  nilai(
    daftar,
    [...dasar, trx({ kantongId: 'kebutuhan', jenis: 'pengeluaran', jumlah: 60_000, dibuatPada: NOW + 1 })],
    'tap_1',
    'netral',
  );
});

test('tegas_2: pengeluaran 7 hari tepat sama dengan setor belum kena, lebih 1 rupiah kena', () => {
  const daftar = [BEBAS, kantong({ id: 'lain', nama: 'Lain' })];
  const setorLama = trx({
    kantongId: 'bebas',
    jenis: 'setor',
    jumlah: 100_000,
    tanggal: KEMARIN,
    dibuatPada: NOW - TUJUH_HARI_MS - 1,
  });
  const setorBaru = trx({
    kantongId: 'lain',
    jenis: 'setor',
    jumlah: 10_000,
    tanggal: KEMARIN,
    dibuatPada: NOW - 2 * SEHARI_MS,
  });

  nilai(daftar, [setorLama, setorBaru, trx({ kantongId: 'bebas', jenis: 'pengeluaran', jumlah: 10_000 })], 'tap_1', 'netral');

  const lewat = nilai(
    daftar,
    [setorLama, setorBaru, trx({ kantongId: 'bebas', jenis: 'pengeluaran', jumlah: 10_001 })],
    'tegas_2',
    'tegas',
  );
  assert.match(lewat.detailNote ?? '', /Rp 10\.001/);
  assert.match(lewat.detailNote ?? '', /Rp 10\.000/);
});

test('tegas_2: setor tepat di batas 7 hari ikut dihitung', () => {
  const daftar = [BEBAS, kantong({ id: 'lain', nama: 'Lain' })];
  nilai(
    daftar,
    [
      trx({ kantongId: 'lain', jenis: 'setor', jumlah: 50_000, tanggal: KEMARIN, dibuatPada: NOW - TUJUH_HARI_MS - 1 }),
      trx({ kantongId: 'bebas', jenis: 'setor', jumlah: 10_000, tanggal: KEMARIN, dibuatPada: NOW - TUJUH_HARI_MS }),
      trx({ kantongId: 'bebas', jenis: 'pengeluaran', jumlah: 10_001 }),
    ],
    'tegas_2',
    'tegas',
  );
});

test('prioritas: tegas mengalahkan khawatir dan khawatir mengalahkan bagi/senang', () => {
  nilai(
    [kantong({ id: 'kebutuhan', nama: 'Kebutuhan', batas: 100_000 })],
    [
      trx({ kantongId: 'kebutuhan', jenis: 'setor', jumlah: 100_000, tanggal: KEMARIN }),
      trx({ kantongId: 'kebutuhan', jenis: 'tarik', jumlah: 49_999 }),
      trx({ kantongId: 'kebutuhan', jenis: 'pengeluaran', jumlah: 50_001 }),
    ],
    'tegas_1',
    'tegas',
  );

  nilai(
    [kantong({ id: 'kebutuhan', nama: 'Kebutuhan', batas: 100_000 }), BEBAS],
    [
      trx({ kantongId: 'kebutuhan', jenis: 'setor', jumlah: 10_000, batchId: 'bagi-3' }),
      trx({ kantongId: 'bebas', jenis: 'setor', jumlah: 50_000, batchId: 'bagi-3' }),
    ],
    'khawatir_1',
    'khawatir',
  );
});

test('urutanKetukKana & siklusKetukKana: 5 langkah tap_1 -> tap_2 -> tap_3 -> malu_1 -> smug_1', () => {
  const daftar = [BEBAS];
  const transaksi = [trx({ kantongId: 'bebas', jenis: 'setor', jumlah: 50_000, tanggal: KEMARIN })];
  assert.deepEqual(urutanKetukKana(transaksi), ['tap_1', 'tap_2', 'tap_3', 'malu_1', 'smug_1']);

  const satu = periksa(siklusKetukKana(daftar, transaksi, 0), 'tap_1', 'netral');
  assert.match(satu.detailNote ?? '', /Rp 50\.000/);
  periksa(siklusKetukKana(daftar, transaksi, 1), 'tap_2', 'malu');
  periksa(siklusKetukKana(daftar, transaksi, 2), 'tap_3', 'malu');
  periksa(siklusKetukKana(daftar, transaksi, 3), 'malu_1', 'malu');
  periksa(siklusKetukKana(daftar, transaksi, 4), 'smug_1', 'smug');
  periksa(siklusKetukKana(daftar, transaksi, 5), 'tap_1', 'netral');
});

test('siklusKetukKana: ledger kosong mendahulukan sapa_kosong lalu 5 langkah tap', () => {
  assert.deepEqual(urutanKetukKana([]), ['sapa_kosong', 'tap_1', 'tap_2', 'tap_3', 'malu_1', 'smug_1']);
  const daftar = [BEBAS];
  const pertama = periksa(siklusKetukKana(daftar, [], 0), 'sapa_kosong', 'netral');
  assert.deepEqual(pertama.cta, { label: 'Mulai Bagi Uang', targetTab: 'bagiUang' });
  periksa(siklusKetukKana(daftar, [], 1), 'tap_1', 'netral');
  periksa(siklusKetukKana(daftar, [], 2), 'tap_2', 'malu');
  periksa(siklusKetukKana(daftar, [], 3), 'tap_3', 'malu');
  periksa(siklusKetukKana(daftar, [], 4), 'malu_1', 'malu');
  periksa(siklusKetukKana(daftar, [], 5), 'smug_1', 'smug');
  periksa(siklusKetukKana(daftar, [], 6), 'sapa_kosong', 'netral');
});

test('siklusIdleKana memutar 4 klip idle dengan koreografi lengkap', () => {
  assert.deepEqual(URUTAN_IDLE_KANA, ['idle_hum', 'idle_1', 'idle_2', 'idle_3']);
  const hum = periksa(siklusIdleKana(0), 'idle_hum', 'humming');
  assert.equal(hum.timeline?.length, 3);
  const i1 = periksa(siklusIdleKana(1), 'idle_1', 'smug');
  assert.equal(i1.timeline?.length, 2);
  const i2 = periksa(siklusIdleKana(2), 'idle_2', 'ngantuk');
  assert.equal(i2.timeline?.[1]?.forceSprite, 'ngantuk_nguap');
  const i3 = periksa(siklusIdleKana(3), 'idle_3', 'malu');
  assert.equal(i3.timeline?.length, 3);
  periksa(siklusIdleKana(4), 'idle_hum', 'humming');
});

test('pilihSapaanWaktu (05:00-10:59 pagi, 21:00-04:59 malam) & reaksi aksi', () => {
  assert.equal(pilihSapaanWaktu(new Date(2026, 11, 26, 5, 0).getTime()), 'sapa_pagi');
  assert.equal(pilihSapaanWaktu(new Date(2026, 11, 26, 10, 59).getTime()), 'sapa_pagi');
  assert.equal(pilihSapaanWaktu(new Date(2026, 11, 26, 11, 0).getTime()), null);
  assert.equal(pilihSapaanWaktu(new Date(2026, 11, 26, 20, 59).getTime()), null);
  assert.equal(pilihSapaanWaktu(new Date(2026, 11, 26, 21, 0).getTime()), 'sapa_malam');
  assert.equal(pilihSapaanWaktu(new Date(2026, 11, 26, 4, 59).getTime()), 'sapa_malam');

  periksa(buatNasihatDariAudio('sapa_pagi'), 'sapa_pagi', 'senang');
  const malam = periksa(buatNasihatDariAudio('sapa_malam'), 'sapa_malam', 'ngantuk');
  assert.deepEqual(malam.timeline, [
    { atMs: 0, mood: 'ngantuk' },
    { atMs: 200, mood: 'ngantuk', forceSprite: 'ngantuk_nguap' },
    { atMs: 1000, mood: 'malu' },
  ]);
  periksa(buatNasihatDariAudio('backup_sukses'), 'backup_sukses', 'smug');
  const trf = periksa(buatNasihatDariAudio('transfer_sukses'), 'transfer_sukses', 'netral');
  assert.deepEqual(trf.timeline, [
    { atMs: 0, mood: 'netral' },
    { atMs: 1200, mood: 'smug' },
  ]);
  periksa(buatNasihatDariAudio('kaget_masuk'), 'kaget_masuk', 'kaget');
  periksa(buatNasihatDariAudio('kaget_keluar'), 'kaget_keluar', 'kaget');
  periksa(buatNasihatDariAudio('auto_gagal'), 'auto_gagal', 'kaget');
});

test('pilihAudioSetelahBagi: target baru tercapai -> target_dekat, selain itu bagi_1/bagi_2', () => {
  const daftar = [
    kantong({ id: 'tabungan', nama: 'Tabungan', jenis: 'tabungan', target: 100_000 }),
    BEBAS,
  ];
  const baru = [
    trx({ kantongId: 'tabungan', jenis: 'setor', jumlah: 80_000, batchId: 'b1' }),
    trx({ kantongId: 'bebas', jenis: 'setor', jumlah: 20_000, batchId: 'b1' }),
  ];
  assert.equal(pilihAudioSetelahBagi(daftar, baru, NOW), 'target_dekat');

  const tanpaTarget = [BEBAS];
  assert.equal(pilihAudioSetelahBagi(tanpaTarget, baru.filter((t) => t.kantongId === 'bebas'), NOW), 'bagi_1');
  const batchKedua = [
    ...baru.filter((t) => t.kantongId === 'bebas'),
    trx({ kantongId: 'bebas', jenis: 'setor', jumlah: 5_000, batchId: 'b2' }),
  ];
  assert.equal(pilihAudioSetelahBagi(tanpaTarget, batchKedua, NOW), 'bagi_2');
  assert.equal(pilihAudioSetelahBagi(tanpaTarget, [], NOW), 'bagi_1');
});

test('semua 24 audioId terpakai, punya subtitle non-kosong, dan timeline valid', () => {
  assert.deepEqual([...terlihat].sort(), [...AUDIO_KANA].sort());
  assert.equal(AUDIO_KANA.length, 24);
  assert.equal(Object.keys(TEKS_KANA).length, 24);
  for (const id of AUDIO_KANA) {
    assert.ok(TEKS_KANA[id].trim().length > 0, `TEKS_KANA.${id} tidak boleh kosong`);
    const tl = TIMELINE_KANA[id];
    if (tl) {
      assert.ok(tl.length > 0);
      assert.equal(tl[0].atMs, 0);
    }
  }
});
