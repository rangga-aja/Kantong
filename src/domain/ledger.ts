import { formatRupiah, isValidJumlah } from './money.ts';
import type { JenisTransaksi, Kantong, Preset, Transaksi } from './types.ts';

export const JENIS_TRANSAKSI: readonly JenisTransaksi[] = [
  'setor',
  'tarik',
  'pengeluaran',
  'transferKeluar',
  'transferMasuk',
];

const JENIS_MASUK: ReadonlySet<JenisTransaksi> = new Set(['setor', 'transferMasuk']);

export function hitungSaldoSemua(transaksi: readonly Transaksi[]): Record<string, number> {
  const saldo: Record<string, number> = {};
  for (const t of transaksi) {
    saldo[t.kantongId] = (saldo[t.kantongId] ?? 0) + (JENIS_MASUK.has(t.jenis) ? t.jumlah : -t.jumlah);
  }
  return saldo;
}

export function saldoKantong(transaksi: readonly Transaksi[], kantongId: string): number {
  let saldo = 0;
  for (const t of transaksi) {
    if (t.kantongId === kantongId) saldo += JENIS_MASUK.has(t.jenis) ? t.jumlah : -t.jumlah;
  }
  return saldo;
}

export function totalSaldo(transaksi: readonly Transaksi[]): number {
  let saldo = 0;
  for (const t of transaksi) saldo += JENIS_MASUK.has(t.jenis) ? t.jumlah : -t.jumlah;
  return saldo;
}

export function cariSaldoNegatif(transaksi: readonly Transaksi[]): { kantongId: string; saldo: number }[] {
  return Object.entries(hitungSaldoSemua(transaksi))
    .filter(([, saldo]) => saldo < 0)
    .map(([kantongId, saldo]) => ({ kantongId, saldo }));
}

export type PermintaanTransaksi =
  | {
      jenis: 'setor' | 'tarik' | 'pengeluaran';
      kantongId: string;
      jumlah: number;
      keterangan?: string;
    }
  | {
      jenis: 'transfer';
      kantongId: string;
      tujuanId: string;
      jumlah: number;
      keterangan?: string;
    };

export function validasiPermintaan(
  permintaan: PermintaanTransaksi,
  kantong: readonly Kantong[],
  transaksi: readonly Transaksi[],
): string | null {
  if (!isValidJumlah(permintaan.jumlah)) return 'Jumlah tidak valid.';
  const asal = kantong.find((k) => k.id === permintaan.kantongId);
  if (!asal) return 'Kantong tidak ditemukan.';
  if (asal.arsip) return `Kantong "${asal.nama}" sudah diarsipkan.`;
  if (permintaan.jenis === 'transfer') {
    if (permintaan.tujuanId === permintaan.kantongId) return 'Kantong tujuan harus berbeda dari kantong asal.';
    const tujuan = kantong.find((k) => k.id === permintaan.tujuanId);
    if (!tujuan) return 'Kantong tujuan tidak ditemukan.';
    if (tujuan.arsip) return `Kantong tujuan "${tujuan.nama}" sudah diarsipkan.`;
  }
  if (permintaan.jenis === 'setor') return null;
  const saldo = saldoKantong(transaksi, asal.id);
  if (saldo < permintaan.jumlah) {
    return `Saldo tidak cukup. Saldo ${asal.nama} tinggal ${formatRupiah(saldo)}.`;
  }
  return null;
}

export function tanggalLokal(waktu: Date = new Date()): string {
  const tahun = waktu.getFullYear();
  const bulan = String(waktu.getMonth() + 1).padStart(2, '0');
  const hari = String(waktu.getDate()).padStart(2, '0');
  return `${tahun}-${bulan}-${hari}`;
}

export function buatBarisTransaksi(
  permintaan: PermintaanTransaksi,
  opsi: { tanggal: string; dibuatPada: number; buatId: () => string },
): Transaksi[] {
  const dasar = {
    jumlah: permintaan.jumlah,
    keterangan: permintaan.keterangan?.trim() ?? '',
    tanggal: opsi.tanggal,
    dibuatPada: opsi.dibuatPada,
  };
  if (permintaan.jenis === 'transfer') {
    const batchId = opsi.buatId();
    return [
      { ...dasar, id: opsi.buatId(), kantongId: permintaan.kantongId, jenis: 'transferKeluar', batchId },
      { ...dasar, id: opsi.buatId(), kantongId: permintaan.tujuanId, jenis: 'transferMasuk', batchId },
    ];
  }
  return [
    { ...dasar, id: opsi.buatId(), kantongId: permintaan.kantongId, jenis: permintaan.jenis, batchId: null },
  ];
}

export function validasiSisaSaldo(
  transaksiTersisa: readonly Transaksi[],
  kantongTerdampak: readonly string[],
  kantong: readonly Kantong[],
): string | null {
  const saldo = hitungSaldoSemua(transaksiTersisa);
  for (const id of kantongTerdampak) {
    const nilai = saldo[id] ?? 0;
    if (nilai < 0) {
      const nama = kantong.find((k) => k.id === id)?.nama ?? id;
      return `Saldo kantong "${nama}" tidak cukup untuk menghapus transaksi.`;
    }
  }
  return null;
}

export function validasiArsip(kantong: Kantong, transaksi: readonly Transaksi[]): string | null {
  if (kantong.arsip) return null;
  const saldo = saldoKantong(transaksi, kantong.id);
  if (saldo > 0) {
    return `Saldo kantong masih ${formatRupiah(saldo)}. Pindahkan dulu sebelum diarsipkan.`;
  }
  return null;
}

export function validasiHapusKantong(
  kantong: Kantong,
  transaksi: readonly Transaksi[],
  preset: readonly Preset[],
): string | null {
  if (transaksi.some((t) => t.kantongId === kantong.id)) {
    return 'Kantong yang sudah punya transaksi hanya bisa diarsipkan.';
  }
  if (saldoKantong(transaksi, kantong.id) !== 0) {
    return 'Kosongkan saldo kantong dulu sebelum dihapus.';
  }
  const dipakai = preset.find((p) => p.daftar.some((item) => item.kantongId === kantong.id));
  if (dipakai) {
    return `Kantong masih dipakai di preset "${dipakai.nama}". Ubah preset dulu.`;
  }
  return null;
}
