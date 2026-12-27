export type JenisKantong = 'tabungan' | 'anggaran';

export interface Kantong {
  id: string;
  nama: string;
  jenis: JenisKantong;
  target: number | null;
  batas: number | null;
  warna: string;
  arsip: boolean;
  dibuatPada: number;
}

export type JenisTransaksi = 'setor' | 'tarik' | 'pengeluaran' | 'transferKeluar' | 'transferMasuk';

export interface Transaksi {
  id: string;
  kantongId: string;
  jenis: JenisTransaksi;
  jumlah: number;
  keterangan: string;
  tanggal: string;
  dibuatPada: number;
  batchId: string | null;
}

export interface PresetItem {
  kantongId: string;
  persen: number;
}

export interface Preset {
  id: string;
  nama: string;
  daftar: PresetItem[];
  isDefault: boolean;
  dibuatPada: number;
}
