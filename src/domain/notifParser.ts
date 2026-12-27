import { formatAngka, isValidJumlah, parseRupiah } from './money.ts';

export interface NotifikasiMentah {
  id: string;
  packageName: string;
  title: string;
  text: string;
  postedAt: number;
}

export interface RawNotif {
  packageName: string;
  title: string;
  text: string;
  postedAt: number;
  id?: string;
}

export type ArahTransaksi = 'pengeluaran' | 'pemasukan';

export interface HasilParseNotif {
  arah: ArahTransaksi;
  jumlah: number;
  keterangan: string;
  sumberApp: string;
}

export interface ParsedPayment {
  direction: ArahTransaksi;
  amount: number;
  arah: ArahTransaksi;
  jumlah: number;
  keterangan: string;
  sumberApp: string;
}

export interface DiagnosticResult {
  matched: boolean;
  reason: string;
  parsed: ParsedPayment | null;
}

export interface AppPresetNotif {
  packageName: string;
  nama: string;
}

export const DAFTAR_APP_NOTIF: readonly AppPresetNotif[] = [
  { packageName: 'com.bca', nama: 'BCA mobile' },
  { packageName: 'com.bca.mybca.omni.android', nama: 'myBCA' },
  { packageName: 'id.co.bri.brimo', nama: 'BRImo' },
  { packageName: 'id.bmri.livin', nama: "Livin' Mandiri" },
  { packageName: 'src.com.bni', nama: 'BNI Mobile' },
  { packageName: 'id.bni.wondr', nama: 'wondr by BNI' },
  { packageName: 'com.gojek.app', nama: 'GoPay/Gojek' },
  { packageName: 'com.gojek.gopay', nama: 'GoPay App' },
  { packageName: 'id.dana', nama: 'DANA' },
  { packageName: 'ovo.id', nama: 'OVO' },
  { packageName: 'com.shopee.id', nama: 'ShopeePay/Shopee' },
  { packageName: 'com.shopeepay.id', nama: 'ShopeePay App' },
  { packageName: 'id.co.bankbkemobile.digitalbank', nama: 'SeaBank' },
  { packageName: 'com.jago.digitalBanking', nama: 'Bank Jago' },
  { packageName: 'com.btpn.dc', nama: 'Jenius' },
];

const PETA_APP = new Map<string, string>(
  DAFTAR_APP_NOTIF.map((app) => [app.packageName.toLowerCase(), app.nama]),
);

const POLA_PACKAGE_ID = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$/;

const POLA_NOISE: readonly RegExp[] = [
  /\botp\b/i,
  /kode verifikasi/i,
  /\bpin\b/i,
  /\bcashback\b/i,
  /\bdiskon\b/i,
  /\bpromo\b/i,
  /\bvoucher\b/i,
  /gratis ongkir/i,
  /\bundian\b/i,
  /\bhadiah\b/i,
  /\bgagal\b/i,
  /\bditolak\b/i,
  /\bdibatalkan\b/i,
  /\bkadaluarsa\b/i,
  /\bkedaluwarsa\b/i,
  /menunggu pembayaran/i,
];

const POLA_PENGELUARAN: readonly RegExp[] = [
  /\bpembayaran\s+berhasil\b/i,
  /\bpembayaran\s+sebesar\b/i,
  /\bpembayaran\b/i,
  /\btransaksi\s+berhasil\b/i,
  /\btransaksi\s+sukses\b/i,
  /\bbayar\b/i,
  /\bdibayar\b/i,
  /\bterbayar\b/i,
  /\bqris\b/i,
  /\bdebit\b/i,
  /\bterdebit\b/i,
  /\btransfer\s+keluar\b/i,
  /\bberhasil\s+dikirim\b/i,
  /\bberhasil\s+ditransfer\b/i,
  /\bkirim\s+uang\b/i,
  /\bterkirim\b/i,
  /\btransfer\s+ke\b/i,
  /\bpembelian\b/i,
  /\bbeli\b/i,
  /\bdipotong\b/i,
  /\bpotongan\b/i,
  /\bterpotong\b/i,
  /\bkeluar\s+dari\s+kantong\b/i,
  /\btarik\s+tunai\b/i,
  /\bpenarikan\b/i,
  /\bpengeluaran\b/i,
  /\btagihan\b/i,
  /\bbiaya\b/i,
  /\bpaid\b/i,
  /\bpayment\b/i,
  /\bpurchase\b/i,
  /\bdebited\b/i,
  /\bsent\s+to\b/i,
  /\bwithdraw(?:al)?\b/i,
];

const POLA_PEMASUKAN: readonly RegExp[] = [
  /\buang\s+masuk\b/i,
  /\bdana\s+masuk\b/i,
  /\btransfer\s+masuk\b/i,
  /\bberhasil\s+diterima\b/i,
  /\bkamu\s+menerima\b/i,
  /\bmenerima\b/i,
  /\bterima\b(?!\s+kasih\b)/i,
  /(?<!kartu\s)\bkredit\b/i,
  /\bterkredit\b/i,
  /\btop\s*up\s+berhasil\b/i,
  /\bisi\s+saldo\s+berhasil\b/i,
  /\bisi\s+saldo\b/i,
  /\bsaldo\s+bertambah\b/i,
  /\bmasuk\s+ke\s+kantong\b/i,
  /\bmasuk\s+ke\s+rekening\b/i,
  /\bterima\s+dana\b/i,
  /\btransfer\s+dari\b/i,
  /\bsaldo\s+masuk\b/i,
  /\bpemasukan\b/i,
  /\bsetor(?:an)?\b/i,
  /\brefund\b/i,
  /\bpengembalian\s+dana\b/i,
  /\breceived\b/i,
  /\bcredited\b/i,
  /\bdeposit\b/i,
  /\bincoming\b/i,
];

const POLA_JUMLAH_IDR = /(?:Rp\.?|IDR)\s*([0-9][0-9.,]*)/i;
const MAKS_RINGKASAN = 80;

export function labelSumberApp(packageName: string): string {
  const bersih = packageName.trim();
  if (!bersih) return 'Aplikasi';
  const dikenal = PETA_APP.get(bersih.toLowerCase());
  if (dikenal) return dikenal;
  const bagian = bersih.split('.').filter(Boolean);
  const akhir = bagian[bagian.length - 1] ?? bersih;
  return akhir.charAt(0).toUpperCase() + akhir.slice(1);
}

export function isValidPackageId(pkg: string): boolean {
  return typeof pkg === 'string' && POLA_PACKAGE_ID.test(pkg.trim());
}

export function parseJumlahIdr(teks: string): number | null {
  if (!teks) return null;
  const cocok = POLA_JUMLAH_IDR.exec(teks);
  if (!cocok) return null;
  const mentah = cocok[1].replace(/[.,]+$/, '').replace(/(?:,\d{1,2}|\.\d{2})$/, '');
  if (!mentah) return null;
  const nilai = parseRupiah(mentah);
  return nilai !== null && isValidJumlah(nilai) ? nilai : null;
}

function rapikanSpasi(teks: string): string {
  return teks.replace(/\s+/g, ' ').trim();
}

function buatKeterangan(sumberApp: string, title: string, text: string): string {
  const isi = rapikanSpasi(text || title);
  const ringkasan =
    isi.length > MAKS_RINGKASAN ? `${isi.slice(0, MAKS_RINGKASAN - 1).trimEnd()}…` : isi;
  return `[Auto · ${sumberApp}] ${ringkasan}`;
}

export function diagnoseNotification(raw: RawNotif, inAllowlist: boolean = true): DiagnosticResult {
  if (!inAllowlist) {
    return { matched: false, reason: 'Ditolak: Bukan allowlist', parsed: null };
  }

  const title = rapikanSpasi(raw.title ?? '');
  const text = rapikanSpasi(raw.text ?? '');
  const gabungan = rapikanSpasi(`${title} ${text}`);
  if (!gabungan) {
    return { matched: false, reason: 'Ditolak: Teks kosong', parsed: null };
  }

  for (const pola of POLA_NOISE) {
    if (pola.test(gabungan)) {
      return { matched: false, reason: 'Ditolak: Promo/OTP', parsed: null };
    }
  }

  const jumlah = parseJumlahIdr(gabungan);
  if (jumlah === null) {
    return { matched: false, reason: 'Ditolak: Nominal tidak ditemukan', parsed: null };
  }

  const adalahPengeluaran = POLA_PENGELUARAN.some((pola) => pola.test(gabungan));
  const adalahPemasukan = POLA_PEMASUKAN.some((pola) => pola.test(gabungan));
  if (adalahPengeluaran === adalahPemasukan) {
    return { matched: false, reason: 'Ditolak: Arah transaksi tidak jelas', parsed: null };
  }

  const arah: ArahTransaksi = adalahPengeluaran ? 'pengeluaran' : 'pemasukan';
  const sumberApp = labelSumberApp(raw.packageName ?? '');
  const keterangan = buatKeterangan(sumberApp, title, text);
  const parsed: ParsedPayment = {
    direction: arah,
    amount: jumlah,
    arah,
    jumlah,
    keterangan,
    sumberApp,
  };
  const labelArah = arah === 'pemasukan' ? 'Pemasukan' : 'Pengeluaran';

  return {
    matched: true,
    reason: `Cocok: ${labelArah} Rp${formatAngka(jumlah)}`,
    parsed,
  };
}

export function parsePaymentNotification(raw: RawNotif): ParsedPayment | null {
  return diagnoseNotification(raw, true).parsed;
}

export function parseNotifikasi(notif: NotifikasiMentah): HasilParseNotif | null {
  const parsed = parsePaymentNotification(notif);
  if (!parsed) return null;
  return {
    arah: parsed.arah,
    jumlah: parsed.jumlah,
    keterangan: parsed.keterangan,
    sumberApp: parsed.sumberApp,
  };
}
