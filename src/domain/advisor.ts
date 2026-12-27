import { hitungSaldoSemua, tanggalLokal, totalSaldo } from './ledger.ts';
import { formatRupiah } from './money.ts';
import type { Kantong, Transaksi } from './types.ts';

export type MascotMood =
  | 'netral'
  | 'senang'
  | 'tegas'
  | 'khawatir'
  | 'malu'
  | 'smug'
  | 'kaget'
  | 'ngantuk'
  | 'humming';

export type TargetTabKana = 'bagiUang' | 'pengaturan';

export type SpriteKana =
  | 'netral'
  | 'netral_bicara'
  | 'netral_bicara_lebar'
  | 'blink_half'
  | 'blink'
  | 'senang_tutup'
  | 'senang_bicara'
  | 'senang_humming'
  | 'tegas'
  | 'tegas_bicara'
  | 'khawatir'
  | 'khawatir_bicara'
  | 'malu'
  | 'malu_bicara'
  | 'smug'
  | 'smug_bicara'
  | 'kaget'
  | 'ngantuk'
  | 'ngantuk_nguap';

export type AudioKana =
  | 'tap_1'
  | 'tap_2'
  | 'tap_3'
  | 'malu_1'
  | 'smug_1'
  | 'sapa_kosong'
  | 'sapa_pagi'
  | 'sapa_malam'
  | 'bagi_1'
  | 'bagi_2'
  | 'target_dekat'
  | 'tegas_1'
  | 'tegas_2'
  | 'khawatir_1'
  | 'khawatir_2'
  | 'backup_sukses'
  | 'transfer_sukses'
  | 'kaget_masuk'
  | 'kaget_keluar'
  | 'auto_gagal'
  | 'idle_hum'
  | 'idle_1'
  | 'idle_2'
  | 'idle_3';

export const AUDIO_KANA: readonly AudioKana[] = [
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
];

export const URUTAN_IDLE_KANA: readonly Extract<AudioKana, 'idle_hum' | 'idle_1' | 'idle_2' | 'idle_3'>[] = [
  'idle_hum',
  'idle_1',
  'idle_2',
  'idle_3',
];

export interface TimelineStepKana {
  atMs: number;
  mood: MascotMood;
  forceSprite?: SpriteKana;
}

// Teks subtitle Kana untuk seluruh 24 klip suara lokal.
export const TEKS_KANA: Record<AudioKana, string> = {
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

export const MOOD_DASAR_AUDIO: Record<AudioKana, MascotMood> = {
  tap_1: 'netral',
  tap_2: 'malu',
  tap_3: 'malu',
  malu_1: 'malu',
  smug_1: 'smug',
  sapa_kosong: 'netral',
  sapa_pagi: 'senang',
  sapa_malam: 'ngantuk',
  bagi_1: 'smug',
  bagi_2: 'malu',
  target_dekat: 'senang',
  tegas_1: 'tegas',
  tegas_2: 'tegas',
  khawatir_1: 'khawatir',
  khawatir_2: 'khawatir',
  backup_sukses: 'smug',
  transfer_sukses: 'netral',
  kaget_masuk: 'kaget',
  kaget_keluar: 'kaget',
  auto_gagal: 'kaget',
  idle_hum: 'humming',
  idle_1: 'smug',
  idle_2: 'ngantuk',
  idle_3: 'malu',
};

export const JUDUL_AUDIO: Record<AudioKana, string> = {
  tap_1: 'Kana melirik.',
  tap_2: 'Kana mengingatkan.',
  tap_3: 'Kana tersipu.',
  malu_1: 'Kana salah tingkah.',
  smug_1: 'Kana berbangga diri.',
  sapa_kosong: 'Kana menunggu.',
  sapa_pagi: 'Kana menyapa pagi.',
  sapa_malam: 'Kana mengingatkan tidur.',
  bagi_1: 'Kana puas (diam-diam).',
  bagi_2: 'Kana puas (diam-diam).',
  target_dekat: 'Kana terkesan (dikit).',
  tegas_1: 'Kana menegur keras.',
  tegas_2: 'Kana menegur keras.',
  khawatir_1: 'Kana mulai khawatir.',
  khawatir_2: 'Kana mulai khawatir.',
  backup_sukses: 'Kana lega.',
  transfer_sukses: 'Kana mengangguk puas.',
  kaget_masuk: 'Kana kaget senang!',
  kaget_keluar: 'Kana memergoki jajan!',
  auto_gagal: 'Kana memberi peringatan.',
  idle_hum: 'Kana bersenandung...',
  idle_1: 'Kana menyindir.',
  idle_2: 'Kana bosan.',
  idle_3: 'Kana merajuk.',
};

// Koreografi ekspresi tersinkron dengan awal klip; dibersihkan otomatis saat klip diinterupsi.
export const TIMELINE_KANA: Partial<Record<AudioKana, readonly TimelineStepKana[]>> = {
  target_dekat: [
    { atMs: 0, mood: 'senang' },
    { atMs: 2500, mood: 'smug' },
  ],
  idle_hum: [
    { atMs: 0, mood: 'humming' },
    { atMs: 2000, mood: 'kaget' },
    { atMs: 2700, mood: 'malu' },
  ],
  idle_1: [
    { atMs: 0, mood: 'smug' },
    { atMs: 3200, mood: 'malu' },
  ],
  idle_2: [
    { atMs: 0, mood: 'ngantuk' },
    { atMs: 200, mood: 'ngantuk', forceSprite: 'ngantuk_nguap' },
    { atMs: 1000, mood: 'ngantuk' },
    { atMs: 1250, mood: 'smug' },
  ],
  idle_3: [
    { atMs: 0, mood: 'malu' },
    { atMs: 2800, mood: 'tegas' },
    { atMs: 4300, mood: 'malu' },
  ],
  kaget_masuk: [
    { atMs: 0, mood: 'kaget' },
    { atMs: 900, mood: 'senang' },
  ],
  kaget_keluar: [
    { atMs: 0, mood: 'kaget' },
    { atMs: 900, mood: 'tegas' },
  ],
  auto_gagal: [
    { atMs: 0, mood: 'kaget' },
    { atMs: 900, mood: 'khawatir' },
  ],
  sapa_malam: [
    { atMs: 0, mood: 'ngantuk' },
    { atMs: 200, mood: 'ngantuk', forceSprite: 'ngantuk_nguap' },
    { atMs: 1000, mood: 'malu' },
  ],
  transfer_sukses: [
    { atMs: 0, mood: 'netral' },
    { atMs: 1200, mood: 'smug' },
  ],
};

export interface CtaKana {
  label: string;
  targetTab: TargetTabKana;
}

export interface NasihatKana {
  mood: MascotMood;
  audioId: AudioKana;
  headline: string;
  message: string;
  detailNote?: string;
  cta?: CtaKana;
  timeline?: readonly TimelineStepKana[];
}

export const SEHARI_MS = 24 * 60 * 60 * 1000;
export const TUJUH_HARI_MS = 7 * SEHARI_MS;

function dalamRentang(t: Transaksi, nowMs: number, rentangMs: number): boolean {
  return t.dibuatPada <= nowMs && t.dibuatPada >= nowMs - rentangMs;
}

interface BelanjaBerlebih {
  kantong: Kantong;
  total: number;
  batas: number;
}

// Aturan 1a: pengeluaran 24 jam terakhir > 50% batas kantong anggaran (strict, tepat 50% belum kena).
function cariBelanjaBerlebih(
  kantongList: readonly Kantong[],
  transaksiList: readonly Transaksi[],
  nowMs: number,
): BelanjaBerlebih | null {
  const peta = new Map(kantongList.map((k) => [k.id, k]));
  const total = new Map<string, number>();
  for (const t of transaksiList) {
    if (t.jenis !== 'pengeluaran' || !dalamRentang(t, nowMs, SEHARI_MS)) continue;
    const k = peta.get(t.kantongId);
    if (!k || k.jenis !== 'anggaran' || k.batas === null || k.batas <= 0) continue;
    total.set(k.id, (total.get(k.id) ?? 0) + t.jumlah);
  }
  let terburuk: BelanjaBerlebih | null = null;
  for (const [id, nilai] of total) {
    const k = peta.get(id);
    if (!k || k.batas === null) continue;
    if (nilai * 2 > k.batas) {
      if (!terburuk || nilai / k.batas > terburuk.total / terburuk.batas) {
        terburuk = { kantong: k, total: nilai, batas: k.batas };
      }
    }
  }
  return terburuk;
}

// Aturan 1b: total pengeluaran 7 hari terakhir > total setor 7 hari terakhir.
function pengeluaranMelebihiSetor(
  transaksiList: readonly Transaksi[],
  nowMs: number,
): { keluar: number; masuk: number } | null {
  if (transaksiList.length === 0) return null;
  let keluar = 0;
  let masuk = 0;
  for (const t of transaksiList) {
    if (!dalamRentang(t, nowMs, TUJUH_HARI_MS)) continue;
    if (t.jenis === 'pengeluaran') keluar += t.jumlah;
    else if (t.jenis === 'setor') masuk += t.jumlah;
  }
  return keluar > masuk ? { keluar, masuk } : null;
}

// Aturan 2a: kantong anggaran aktif dengan batas yang sisa saldonya < 20% batas (strict).
function cariAnggaranMenipis(
  kantongList: readonly Kantong[],
  saldo: Record<string, number>,
): { kantong: Kantong; sisa: number; batas: number } | null {
  let terburuk: { kantong: Kantong; sisa: number; batas: number } | null = null;
  for (const k of kantongList) {
    if (k.arsip || k.jenis !== 'anggaran' || k.batas === null || k.batas <= 0) continue;
    const sisa = saldo[k.id] ?? 0;
    if (sisa * 5 < k.batas) {
      if (!terburuk || sisa / k.batas < terburuk.sisa / terburuk.batas) {
        terburuk = { kantong: k, sisa, batas: k.batas };
      }
    }
  }
  return terburuk;
}

// Aturan 3b: kantong tabungan yang saldonya >= 80% target.
function cariTargetTercapai(
  kantongList: readonly Kantong[],
  saldo: Record<string, number>,
): { kantong: Kantong; saldo: number; target: number } | null {
  let terdekat: { kantong: Kantong; saldo: number; target: number } | null = null;
  for (const k of kantongList) {
    if (k.jenis !== 'tabungan' || k.target === null || k.target <= 0) continue;
    const s = saldo[k.id] ?? 0;
    if (s * 5 >= k.target * 4) {
      if (!terdekat || s / k.target > terdekat.saldo / terdekat.target) {
        terdekat = { kantong: k, saldo: s, target: k.target };
      }
    }
  }
  return terdekat;
}

function jumlahKantongAktif(kantongList: readonly Kantong[]): number {
  return kantongList.filter((k) => !k.arsip).length;
}

export function buatNasihatDariAudio(
  audioId: AudioKana,
  opsi?: { detailNote?: string; cta?: CtaKana; headline?: string },
): NasihatKana {
  const timeline = TIMELINE_KANA[audioId];
  return {
    mood: MOOD_DASAR_AUDIO[audioId],
    audioId,
    headline: opsi?.headline ?? JUDUL_AUDIO[audioId],
    message: TEKS_KANA[audioId],
    ...(opsi?.detailNote ? { detailNote: opsi.detailNote } : {}),
    ...(opsi?.cta ? { cta: opsi.cta } : {}),
    ...(timeline ? { timeline } : {}),
  };
}

// bagi_1 dan bagi_2 bergantian menurut jumlah batch Bagi Uang hari ini (batch ke-1, ke-3, ... = bagi_1).
export function audioBagiHariIni(transaksiList: readonly Transaksi[], nowMs: number): 'bagi_1' | 'bagi_2' | null {
  const hariIni = tanggalLokal(new Date(nowMs));
  const batch = new Set<string>();
  for (const t of transaksiList) {
    if (t.jenis === 'setor' && t.batchId !== null && t.tanggal === hariIni) batch.add(t.batchId);
  }
  if (batch.size === 0) return null;
  return batch.size % 2 === 1 ? 'bagi_1' : 'bagi_2';
}

// Klip setelah Bagi Uang berhasil: target_dekat bila ada target tabungan >= 80%, selain itu bagi_1/bagi_2.
export function pilihAudioSetelahBagi(
  kantongList: readonly Kantong[],
  transaksiList: readonly Transaksi[],
  nowMs: number,
): 'target_dekat' | 'bagi_1' | 'bagi_2' {
  const saldo = hitungSaldoSemua(transaksiList);
  if (totalSaldo(transaksiList) > 0 && cariTargetTercapai(kantongList, saldo)) return 'target_dekat';
  return audioBagiHariIni(transaksiList, nowMs) ?? 'bagi_1';
}

// Sapaan waktu lokal (pagi 05:00-10:59, malam 21:00-04:59); null di 11:00-20:59.
export function pilihSapaanWaktu(nowMs: number): 'sapa_pagi' | 'sapa_malam' | null {
  const jam = new Date(nowMs).getHours();
  if (jam >= 5 && jam < 11) return 'sapa_pagi';
  if (jam >= 21 || jam < 5) return 'sapa_malam';
  return null;
}

export function siklusIdleKana(langkah: number): NasihatKana {
  const idx = ((langkah % URUTAN_IDLE_KANA.length) + URUTAN_IDLE_KANA.length) % URUTAN_IDLE_KANA.length;
  return buatNasihatDariAudio(URUTAN_IDLE_KANA[idx]);
}

export function evaluateAdvisor(
  kantongList: readonly Kantong[],
  transaksiList: readonly Transaksi[],
  nowMs: number,
): NasihatKana {
  const saldo = hitungSaldoSemua(transaksiList);
  const total = totalSaldo(transaksiList);
  const aktif = jumlahKantongAktif(kantongList);

  // 1. tegas
  const belanja = cariBelanjaBerlebih(kantongList, transaksiList, nowMs);
  if (belanja) {
    return buatNasihatDariAudio('tegas_1', {
      detailNote: `Pengeluaran ${belanja.kantong.nama} ${formatRupiah(belanja.total)} dalam 24 jam, lewat setengah batas ${formatRupiah(belanja.batas)}.`,
    });
  }
  const arus = pengeluaranMelebihiSetor(transaksiList, nowMs);
  if (arus) {
    return buatNasihatDariAudio('tegas_2', {
      detailNote: `Pengeluaran 7 hari ${formatRupiah(arus.keluar)} melebihi pemasukan ${formatRupiah(arus.masuk)}.`,
    });
  }

  // 2. khawatir
  const menipis = cariAnggaranMenipis(kantongList, saldo);
  if (menipis) {
    return buatNasihatDariAudio('khawatir_1', {
      detailNote: `Sisa anggaran ${menipis.kantong.nama} tinggal ${formatRupiah(Math.max(0, menipis.sisa))} dari batas ${formatRupiah(menipis.batas)}.`,
      cta: { label: 'Tambah Dana', targetTab: 'bagiUang' },
    });
  }
  if (total === 0 && transaksiList.length > 0) {
    return buatNasihatDariAudio('khawatir_2', {
      detailNote: 'Total saldo Rp 0 padahal catatan transaksi sudah ada.',
      cta: { label: 'Tambah Dana', targetTab: 'bagiUang' },
    });
  }

  // 3. senang / apresiasi (target_dekat, bagi_1 -> smug, bagi_2 -> malu)
  if (total > 0) {
    const target = cariTargetTercapai(kantongList, saldo);
    if (target) {
      const persen = Math.floor((target.saldo * 100) / target.target);
      return buatNasihatDariAudio('target_dekat', {
        detailNote: `Kantong ${target.kantong.nama} sudah ${formatRupiah(target.saldo)} (${persen}%) dari target ${formatRupiah(target.target)}.`,
      });
    }
    const bagi = audioBagiHariIni(transaksiList, nowMs);
    if (bagi) {
      return buatNasihatDariAudio(bagi, {
        detailNote: `Total saldo ${formatRupiah(total)} tersebar di ${aktif} kantong aktif.`,
      });
    }
  }

  // 4. netral
  if (transaksiList.length === 0) {
    return barisTap('sapa_kosong', total, aktif);
  }
  return barisTap('tap_1', total, aktif);
}

type TapAudioId = Extract<AudioKana, 'sapa_kosong' | 'tap_1' | 'tap_2' | 'tap_3' | 'malu_1' | 'smug_1'>;

// Urutan klip 5 langkah saat Kana diketuk (ledger kosong mendahulukan sapa_kosong).
export function urutanKetukKana(transaksiList: readonly Transaksi[]): readonly TapAudioId[] {
  return transaksiList.length === 0
    ? ['sapa_kosong', 'tap_1', 'tap_2', 'tap_3', 'malu_1', 'smug_1']
    : ['tap_1', 'tap_2', 'tap_3', 'malu_1', 'smug_1'];
}

function barisTap(audioId: TapAudioId, total: number, aktif: number): NasihatKana {
  if (audioId === 'sapa_kosong') {
    return buatNasihatDariAudio('sapa_kosong', {
      cta: { label: 'Mulai Bagi Uang', targetTab: 'bagiUang' },
    });
  }
  if (audioId === 'tap_1') {
    return buatNasihatDariAudio('tap_1', {
      detailNote: `Total saldo ${formatRupiah(total)} tersebar di ${aktif} kantong aktif.`,
    });
  }
  return buatNasihatDariAudio(audioId);
}

// langkah 0 = ketukan pertama sesudah nasihat utama; berputar sesuai urutanKetukKana.
export function siklusKetukKana(
  kantongList: readonly Kantong[],
  transaksiList: readonly Transaksi[],
  langkah: number,
): NasihatKana {
  const urutan = urutanKetukKana(transaksiList);
  const idx = ((langkah % urutan.length) + urutan.length) % urutan.length;
  const audioId = urutan[idx];
  return barisTap(audioId, totalSaldo(transaksiList), jumlahKantongAktif(kantongList));
}
