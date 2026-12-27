import { cariSaldoNegatif, JENIS_TRANSAKSI } from './ledger.ts';
import { formatRupiah, isValidJumlah } from './money.ts';
import { validasiPresetDaftar } from './split.ts';
import type { JenisKantong, Kantong, Preset, Transaksi } from './types.ts';

export const SCHEMA_VERSION = 1;

export interface Backup {
  schemaVersion: typeof SCHEMA_VERSION;
  dieksporPada: string;
  kantong: Kantong[];
  transaksi: Transaksi[];
  preset: Preset[];
}

export type HasilValidasi = { ok: true; backup: Backup } | { ok: false; error: string };

const JENIS_KANTONG: readonly JenisKantong[] = ['tabungan', 'anggaran'];

export function buatBackup(
  kantong: readonly Kantong[],
  transaksi: readonly Transaksi[],
  preset: readonly Preset[],
  dieksporPada: string = new Date().toISOString(),
): Backup {
  return {
    schemaVersion: SCHEMA_VERSION,
    dieksporPada,
    kantong: [...kantong],
    transaksi: [...transaksi],
    preset: [...preset],
  };
}

function objek(nilai: unknown): nilai is Record<string, unknown> {
  return typeof nilai === 'object' && nilai !== null && !Array.isArray(nilai);
}

function teks(nilai: unknown): nilai is string {
  return typeof nilai === 'string';
}

function waktu(nilai: unknown): nilai is number {
  return typeof nilai === 'number' && Number.isFinite(nilai) && nilai >= 0;
}

function tanggalValid(nilai: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(nilai)) return false;
  const tanggal = new Date(`${nilai}T00:00:00Z`);
  return !Number.isNaN(tanggal.getTime()) && tanggal.toISOString().slice(0, 10) === nilai;
}

function parseKantong(nilai: unknown, ke: number): Kantong | string {
  const rusak = `Data tidak valid: kantong ke-${ke} rusak.`;
  if (!objek(nilai)) return rusak;
  const { id, nama, jenis, target, batas, warna, arsip, dibuatPada } = nilai;
  if (!teks(id) || !id) return rusak;
  if (!teks(nama) || !nama.trim()) return rusak;
  if (!JENIS_KANTONG.includes(jenis as JenisKantong)) return rusak;
  if (!(target === null || isValidJumlah(target))) return rusak;
  if (!(batas === null || isValidJumlah(batas))) return rusak;
  if (!teks(warna)) return rusak;
  if (typeof arsip !== 'boolean') return rusak;
  if (!waktu(dibuatPada)) return rusak;
  return {
    id,
    nama,
    jenis: jenis as JenisKantong,
    target: target as number | null,
    batas: batas as number | null,
    warna,
    arsip,
    dibuatPada,
  };
}

function parseTransaksi(nilai: unknown, ke: number): Transaksi | string {
  const rusak = `Data tidak valid: transaksi ke-${ke} rusak.`;
  if (!objek(nilai)) return rusak;
  const { id, kantongId, jenis, jumlah, keterangan, tanggal, dibuatPada, batchId } = nilai;
  if (!teks(id) || !id) return rusak;
  if (!teks(kantongId) || !kantongId) return rusak;
  if (!JENIS_TRANSAKSI.includes(jenis as Transaksi['jenis'])) return rusak;
  if (!isValidJumlah(jumlah)) return rusak;
  if (!teks(keterangan)) return rusak;
  if (!teks(tanggal) || !tanggalValid(tanggal)) return rusak;
  if (!waktu(dibuatPada)) return rusak;
  if (!(batchId === null || (teks(batchId) && batchId.length > 0))) return rusak;
  return {
    id,
    kantongId,
    jenis: jenis as Transaksi['jenis'],
    jumlah,
    keterangan,
    tanggal,
    dibuatPada,
    batchId,
  };
}

function parsePreset(nilai: unknown, ke: number): Preset | string {
  const rusak = `Data tidak valid: preset ke-${ke} rusak.`;
  if (!objek(nilai)) return rusak;
  const { id, nama, daftar, isDefault, dibuatPada } = nilai;
  if (!teks(id) || !id) return rusak;
  if (!teks(nama) || !nama.trim()) return rusak;
  if (typeof isDefault !== 'boolean') return rusak;
  if (!waktu(dibuatPada)) return rusak;
  if (!Array.isArray(daftar)) return rusak;
  const item: Preset['daftar'] = [];
  for (const baris of daftar) {
    if (!objek(baris) || !teks(baris.kantongId) || typeof baris.persen !== 'number') return rusak;
    item.push({ kantongId: baris.kantongId, persen: baris.persen });
  }
  const salahDaftar = validasiPresetDaftar(item);
  if (salahDaftar) return `Data tidak valid: preset ke-${ke}: ${salahDaftar}`;
  return { id, nama, daftar: item, isDefault, dibuatPada };
}

export function validasiBackup(data: unknown): HasilValidasi {
  if (!objek(data)) return { ok: false, error: 'File tidak valid: isi file bukan data Kantong.' };
  if (data.schemaVersion !== SCHEMA_VERSION) {
    return { ok: false, error: 'File tidak valid: versi data tidak didukung.' };
  }
  if (!teks(data.dieksporPada) || Number.isNaN(Date.parse(data.dieksporPada))) {
    return { ok: false, error: 'File tidak valid: tanggal ekspor tidak ada.' };
  }
  if (!Array.isArray(data.kantong) || !Array.isArray(data.transaksi) || !Array.isArray(data.preset)) {
    return { ok: false, error: 'File tidak valid: kantong, transaksi, dan preset harus berupa daftar.' };
  }

  const kantong: Kantong[] = [];
  const idKantong = new Set<string>();
  for (let i = 0; i < data.kantong.length; i++) {
    const hasil = parseKantong(data.kantong[i], i + 1);
    if (typeof hasil === 'string') return { ok: false, error: hasil };
    if (idKantong.has(hasil.id)) return { ok: false, error: `Data tidak valid: id kantong ganda (${hasil.id}).` };
    idKantong.add(hasil.id);
    kantong.push(hasil);
  }

  const transaksi: Transaksi[] = [];
  const idTransaksi = new Set<string>();
  for (let i = 0; i < data.transaksi.length; i++) {
    const hasil = parseTransaksi(data.transaksi[i], i + 1);
    if (typeof hasil === 'string') return { ok: false, error: hasil };
    if (idTransaksi.has(hasil.id)) {
      return { ok: false, error: `Data tidak valid: id transaksi ganda (${hasil.id}).` };
    }
    if (!idKantong.has(hasil.kantongId)) {
      return { ok: false, error: `Data tidak valid: transaksi ke-${i + 1} merujuk kantong yang tidak ada.` };
    }
    idTransaksi.add(hasil.id);
    transaksi.push(hasil);
  }

  const preset: Preset[] = [];
  const idPreset = new Set<string>();
  let jumlahDefault = 0;
  for (let i = 0; i < data.preset.length; i++) {
    const hasil = parsePreset(data.preset[i], i + 1);
    if (typeof hasil === 'string') return { ok: false, error: hasil };
    if (idPreset.has(hasil.id)) return { ok: false, error: `Data tidak valid: id preset ganda (${hasil.id}).` };
    const itemHilang = hasil.daftar.find((item) => !idKantong.has(item.kantongId));
    if (itemHilang) {
      return { ok: false, error: `Data tidak valid: preset ke-${i + 1} merujuk kantong yang tidak ada.` };
    }
    if (hasil.isDefault) jumlahDefault += 1;
    idPreset.add(hasil.id);
    preset.push(hasil);
  }
  if (jumlahDefault > 1) return { ok: false, error: 'Data tidak valid: hanya boleh ada satu preset default.' };

  const negatif = cariSaldoNegatif(transaksi);
  if (negatif.length > 0) {
    const nama = kantong.find((k) => k.id === negatif[0].kantongId)?.nama ?? negatif[0].kantongId;
    return {
      ok: false,
      error: `Data tidak valid: saldo kantong "${nama}" akan negatif (${formatRupiah(negatif[0].saldo)}).`,
    };
  }

  return { ok: true, backup: { schemaVersion: SCHEMA_VERSION, dieksporPada: data.dieksporPada, kantong, transaksi, preset } };
}
