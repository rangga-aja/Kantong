import { formatRupiah, isValidJumlah, MAKS_RUPIAH } from './money.ts';
import type { PresetItem } from './types.ts';

export interface Alokasi {
  kantongId: string;
  jumlah: number;
}

export function validasiPresetDaftar(daftar: readonly PresetItem[]): string | null {
  if (!Array.isArray(daftar) || daftar.length < 1 || daftar.length > 100) {
    return 'Preset harus berisi 1 sampai 100 kantong.';
  }
  const unik = new Set<string>();
  let total = 0;
  for (const item of daftar) {
    if (typeof item.kantongId !== 'string' || !item.kantongId) return 'Kantong pada preset tidak valid.';
    if (unik.has(item.kantongId)) return 'Kantong yang sama tidak boleh dipilih dua kali.';
    unik.add(item.kantongId);
    if (!Number.isInteger(item.persen) || item.persen < 1 || item.persen > 100) {
      return 'Persentase tiap kantong harus bilangan bulat 1 sampai 100.';
    }
    total += item.persen;
  }
  return total === 100 ? null : 'Total persentase harus 100%.';
}

// Floor per kantong, lalu sisa pembulatan diberikan ke kantong pertama agar jumlah selalu sama dengan total.
export function bagiPreset(total: number, daftar: readonly PresetItem[]): Alokasi[] {
  if (!isValidJumlah(total)) throw new Error('Jumlah uang masuk tidak valid.');
  const salah = validasiPresetDaftar(daftar);
  if (salah) throw new Error(salah);
  const hasil = daftar.map((item) => ({
    kantongId: item.kantongId,
    jumlah: Math.floor((total * item.persen) / 100),
  }));
  const sisa = total - hasil.reduce((jumlah, item) => jumlah + item.jumlah, 0);
  hasil[0].jumlah += sisa;
  return hasil;
}

export function alokasiPositif(alokasi: readonly Alokasi[]): Alokasi[] {
  return alokasi.filter((item) => item.jumlah > 0);
}

export function sisaManual(total: number, nominal: readonly Alokasi[]): number {
  return total - nominal.reduce((jumlah, item) => jumlah + item.jumlah, 0);
}

export function validasiAlokasi(total: number, alokasi: readonly Alokasi[]): string | null {
  if (!isValidJumlah(total)) return 'Jumlah uang masuk tidak valid.';
  if (!Array.isArray(alokasi)) return 'Alokasi tidak valid.';
  const unik = new Set<string>();
  let jumlahTotal = 0;
  for (const item of alokasi) {
    if (typeof item.kantongId !== 'string' || !item.kantongId) return 'Alokasi kantong tidak valid.';
    if (unik.has(item.kantongId)) return 'Kantong yang sama tidak boleh dipilih dua kali.';
    unik.add(item.kantongId);
    if (!Number.isSafeInteger(item.jumlah) || item.jumlah < 0 || item.jumlah > MAKS_RUPIAH) {
      return 'Nominal tiap kantong harus bilangan bulat rupiah.';
    }
    jumlahTotal += item.jumlah;
  }
  if (jumlahTotal === total) return null;
  if (jumlahTotal < total) return `Sisa belum dialokasikan: ${formatRupiah(total - jumlahTotal)}.`;
  return `Melebihi total: ${formatRupiah(jumlahTotal - total)}.`;
}
