import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { buatBackup, validasiBackup, type Backup } from '../domain/backup.ts';
import {
  buatBarisTransaksi,
  tanggalLokal,
  validasiArsip,
  validasiHapusKantong,
  validasiPermintaan,
  validasiSisaSaldo,
  type PermintaanTransaksi,
} from '../domain/ledger.ts';
import { isValidJumlah } from '../domain/money.ts';
import { alokasiPositif, validasiAlokasi, validasiPresetDaftar, type Alokasi } from '../domain/split.ts';
import type { JenisKantong, Kantong, Preset, PresetItem, Transaksi } from '../domain/types.ts';

export interface DataKantong {
  kantong: Kantong[];
  transaksi: Transaksi[];
  preset: Preset[];
}

interface SkemaKantong extends DBSchema {
  kantong: { key: string; value: Kantong };
  transaksi: {
    key: string;
    value: Transaksi;
    indexes: { 'oleh-kantong': string; 'oleh-batch': string; 'oleh-tanggal': string };
  };
  preset: { key: string; value: Preset };
}

const NAMA_DB = 'kantong-db';
const WARNA_KANTONG = ['#8A4B08', '#0F5132', '#3B6EA5', '#7A3E65'];

function buatId(): string {
  return crypto.randomUUID();
}

export function buatSeed(sekarang: number = Date.now()): { kantong: Kantong[]; preset: Preset } {
  const kebutuhan: Kantong = {
    id: buatId(),
    nama: 'Kebutuhan',
    jenis: 'anggaran',
    target: null,
    batas: null,
    warna: WARNA_KANTONG[0],
    arsip: false,
    dibuatPada: sekarang,
  };
  const tabungan: Kantong = {
    id: buatId(),
    nama: 'Tabungan',
    jenis: 'tabungan',
    target: null,
    batas: null,
    warna: WARNA_KANTONG[1],
    arsip: false,
    dibuatPada: sekarang,
  };
  const bebas: Kantong = {
    id: buatId(),
    nama: 'Bebas',
    jenis: 'anggaran',
    target: null,
    batas: null,
    warna: WARNA_KANTONG[2],
    arsip: false,
    dibuatPada: sekarang,
  };
  const preset: Preset = {
    id: buatId(),
    nama: 'Pembagian 50/30/20',
    daftar: [
      { kantongId: kebutuhan.id, persen: 50 },
      { kantongId: tabungan.id, persen: 30 },
      { kantongId: bebas.id, persen: 20 },
    ],
    isDefault: true,
    dibuatPada: sekarang,
  };
  return { kantong: [kebutuhan, tabungan, bebas], preset };
}

let janjiDb: Promise<IDBPDatabase<SkemaKantong>> | null = null;

function bukaDb(): Promise<IDBPDatabase<SkemaKantong>> {
  janjiDb ??= openDB<SkemaKantong>(NAMA_DB, 1, {
    upgrade(db, _versiLama, _versiBaru, tx) {
      db.createObjectStore('kantong', { keyPath: 'id' });
      const tokoTransaksi = db.createObjectStore('transaksi', { keyPath: 'id' });
      tokoTransaksi.createIndex('oleh-kantong', 'kantongId');
      tokoTransaksi.createIndex('oleh-batch', 'batchId');
      tokoTransaksi.createIndex('oleh-tanggal', 'tanggal');
      db.createObjectStore('preset', { keyPath: 'id' });
      const seed = buatSeed();
      for (const kantong of seed.kantong) void tx.objectStore('kantong').put(kantong);
      void tx.objectStore('preset').put(seed.preset);
    },
  });
  return janjiDb;
}

export async function ambilSemua(): Promise<DataKantong> {
  const db = await bukaDb();
  const tx = db.transaction(['kantong', 'transaksi', 'preset'], 'readonly');
  const [kantong, transaksi, preset] = await Promise.all([
    tx.objectStore('kantong').getAll(),
    tx.objectStore('transaksi').getAll(),
    tx.objectStore('preset').getAll(),
  ]);
  await tx.done;
  return { kantong, transaksi, preset };
}

export interface MasukanKantong {
  nama: string;
  jenis: JenisKantong;
  target: number | null;
  batas: number | null;
}

export async function tambahKantong(masukan: MasukanKantong): Promise<Kantong> {
  const nama = masukan.nama.trim();
  if (!nama) throw new Error('Nama kantong wajib diisi.');
  if (masukan.jenis !== 'tabungan' && masukan.jenis !== 'anggaran') throw new Error('Jenis kantong tidak valid.');
  if (masukan.jenis === 'tabungan' && masukan.target !== null && !isValidJumlah(masukan.target)) {
    throw new Error('Target tidak valid.');
  }
  if (masukan.jenis === 'anggaran' && masukan.batas !== null && !isValidJumlah(masukan.batas)) {
    throw new Error('Batas tidak valid.');
  }
  const db = await bukaDb();
  const tx = db.transaction('kantong', 'readwrite');
  const semua = await tx.store.getAll();
  const kantong: Kantong = {
    id: buatId(),
    nama,
    jenis: masukan.jenis,
    target: masukan.jenis === 'tabungan' ? masukan.target : null,
    batas: masukan.jenis === 'anggaran' ? masukan.batas : null,
    warna: WARNA_KANTONG[semua.length % WARNA_KANTONG.length],
    arsip: false,
    dibuatPada: Date.now(),
  };
  await tx.store.put(kantong);
  await tx.done;
  return kantong;
}

export async function arsipkanKantong(id: string): Promise<void> {
  const db = await bukaDb();
  const tx = db.transaction(['kantong', 'transaksi'], 'readwrite');
  const tokoKantong = tx.objectStore('kantong');
  const kantong = await tokoKantong.get(id);
  if (!kantong) throw new Error('Kantong tidak ditemukan.');
  const baris = await tx.objectStore('transaksi').index('oleh-kantong').getAll(id);
  const salah = validasiArsip(kantong, baris);
  if (salah) throw new Error(salah);
  if (!kantong.arsip) await tokoKantong.put({ ...kantong, arsip: true });
  await tx.done;
}

export async function hapusKantong(id: string): Promise<void> {
  const db = await bukaDb();
  const tx = db.transaction(['kantong', 'transaksi', 'preset'], 'readwrite');
  const kantong = await tx.objectStore('kantong').get(id);
  if (!kantong) throw new Error('Kantong tidak ditemukan.');
  const [baris, preset] = await Promise.all([
    tx.objectStore('transaksi').index('oleh-kantong').getAll(id),
    tx.objectStore('preset').getAll(),
  ]);
  const salah = validasiHapusKantong(kantong, baris, preset);
  if (salah) throw new Error(salah);
  await tx.objectStore('kantong').delete(id);
  await tx.done;
}

export async function catatTransaksi(masukan: PermintaanTransaksi): Promise<Transaksi[]> {
  const db = await bukaDb();
  const tx = db.transaction(['kantong', 'transaksi'], 'readwrite');
  const [kantong, transaksi] = await Promise.all([
    tx.objectStore('kantong').getAll(),
    tx.objectStore('transaksi').getAll(),
  ]);
  const salah = validasiPermintaan(masukan, kantong, transaksi);
  if (salah) throw new Error(salah);
  const baris = buatBarisTransaksi(masukan, {
    tanggal: tanggalLokal(),
    dibuatPada: Date.now(),
    buatId,
  });
  for (const item of baris) await tx.objectStore('transaksi').put(item);
  await tx.done;
  return baris;
}

export interface MasukanBagiUang {
  total: number;
  alokasi: Alokasi[];
  keterangan?: string;
}

// Semua baris setor dari satu pembagian ditulis dengan batchId yang sama dalam satu transaksi readwrite.
export async function bagikanUang(masukan: MasukanBagiUang): Promise<Transaksi[]> {
  const salah = validasiAlokasi(masukan.total, masukan.alokasi);
  if (salah) throw new Error(salah);
  const positif = alokasiPositif(masukan.alokasi);
  if (positif.length === 0) throw new Error('Belum ada kantong yang menerima bagian.');
  const db = await bukaDb();
  const tx = db.transaction(['kantong', 'transaksi'], 'readwrite');
  const kantong = await tx.objectStore('kantong').getAll();
  const peta = new Map(kantong.map((k) => [k.id, k]));
  for (const item of positif) {
    const tujuan = peta.get(item.kantongId);
    if (!tujuan) throw new Error('Kantong tidak ditemukan.');
    if (tujuan.arsip) throw new Error(`Kantong "${tujuan.nama}" sudah diarsipkan.`);
  }
  const batchId = buatId();
  const sekarang = Date.now();
  const tanggal = tanggalLokal();
  const keterangan = masukan.keterangan?.trim() || 'Bagi Uang';
  const baris: Transaksi[] = positif.map((item) => ({
    id: buatId(),
    kantongId: item.kantongId,
    jenis: 'setor',
    jumlah: item.jumlah,
    keterangan,
    tanggal,
    dibuatPada: sekarang,
    batchId,
  }));
  for (const item of baris) await tx.objectStore('transaksi').put(item);
  await tx.done;
  return baris;
}

export async function hapusTransaksi(id: string): Promise<void> {
  const db = await bukaDb();
  const tx = db.transaction(['kantong', 'transaksi'], 'readwrite');
  const toko = tx.objectStore('transaksi');
  const target = await toko.get(id);
  if (!target) {
    await tx.done;
    return;
  }
  const semua = await toko.getAll();
  const akanDihapus = target.batchId ? semua.filter((t) => t.batchId === target.batchId) : [target];
  const idHapus = new Set(akanDihapus.map((t) => t.id));
  const tersisa = semua.filter((t) => !idHapus.has(t.id));
  const terdampak = [...new Set(akanDihapus.map((t) => t.kantongId))];
  const kantong = await tx.objectStore('kantong').getAll();
  const salah = validasiSisaSaldo(tersisa, terdampak, kantong);
  if (salah) throw new Error(salah);
  for (const item of akanDihapus) await toko.delete(item.id);
  await tx.done;
}

export interface MasukanPreset {
  id?: string;
  nama: string;
  daftar: PresetItem[];
  isDefault: boolean;
}

export async function simpanPreset(masukan: MasukanPreset): Promise<Preset> {
  const nama = masukan.nama.trim();
  if (!nama) throw new Error('Nama preset wajib diisi.');
  const salahDaftar = validasiPresetDaftar(masukan.daftar);
  if (salahDaftar) throw new Error(salahDaftar);
  const db = await bukaDb();
  const tx = db.transaction(['preset', 'kantong'], 'readwrite');
  const toko = tx.objectStore('preset');
  const [lama, kantong] = await Promise.all([toko.getAll(), tx.objectStore('kantong').getAll()]);
  const idKantong = new Set(kantong.map((k) => k.id));
  if (masukan.daftar.some((item) => !idKantong.has(item.kantongId))) {
    throw new Error('Kantong pada preset tidak ditemukan.');
  }
  const ada = masukan.id ? lama.find((p) => p.id === masukan.id) : undefined;
  const id = ada?.id ?? buatId();
  const lainnya = lama.filter((p) => p.id !== id);
  const adaDefaultLain = lainnya.some((p) => p.isDefault);
  // Selalu tepat satu preset default selama preset ada.
  const isDefault = masukan.isDefault || !adaDefaultLain;
  const baru: Preset = {
    id,
    nama,
    daftar: masukan.daftar.map((item) => ({ kantongId: item.kantongId, persen: item.persen })),
    isDefault,
    dibuatPada: ada?.dibuatPada ?? Date.now(),
  };
  if (isDefault) {
    for (const lain of lainnya) {
      if (lain.isDefault) await toko.put({ ...lain, isDefault: false });
    }
  }
  await toko.put(baru);
  await tx.done;
  return baru;
}

export async function hapusPreset(id: string): Promise<void> {
  const db = await bukaDb();
  const tx = db.transaction('preset', 'readwrite');
  const semua = await tx.store.getAll();
  const target = semua.find((p) => p.id === id);
  if (!target) {
    await tx.done;
    return;
  }
  if (semua.length <= 1) throw new Error('Preset terakhir tidak bisa dihapus.');
  await tx.store.delete(id);
  if (target.isDefault) {
    const pengganti = semua.find((p) => p.id !== id);
    if (pengganti) await tx.store.put({ ...pengganti, isDefault: true });
  }
  await tx.done;
}

export async function eksporData(): Promise<Backup> {
  const data = await ambilSemua();
  return buatBackup(data.kantong, data.transaksi, data.preset);
}

export async function imporData(teks: string): Promise<Backup> {
  let mentah: unknown;
  try {
    mentah = JSON.parse(teks);
  } catch {
    throw new Error('File tidak valid: bukan JSON yang bisa dibaca.');
  }
  const hasil = validasiBackup(mentah);
  if (!hasil.ok) throw new Error(hasil.error);
  const { backup } = hasil;
  const db = await bukaDb();
  const tx = db.transaction(['kantong', 'transaksi', 'preset'], 'readwrite');
  await Promise.all([
    tx.objectStore('kantong').clear(),
    tx.objectStore('transaksi').clear(),
    tx.objectStore('preset').clear(),
  ]);
  for (const kantong of backup.kantong) await tx.objectStore('kantong').put(kantong);
  for (const transaksi of backup.transaksi) await tx.objectStore('transaksi').put(transaksi);
  for (const preset of backup.preset) await tx.objectStore('preset').put(preset);
  await tx.done;
  return backup;
}

export async function hapusSemuaData(): Promise<void> {
  const db = await bukaDb();
  const tx = db.transaction(['kantong', 'transaksi', 'preset'], 'readwrite');
  await Promise.all([
    tx.objectStore('kantong').clear(),
    tx.objectStore('transaksi').clear(),
    tx.objectStore('preset').clear(),
  ]);
  const seed = buatSeed();
  for (const kantong of seed.kantong) await tx.objectStore('kantong').put(kantong);
  await tx.objectStore('preset').put(seed.preset);
  await tx.done;
}
