export const MAKS_DIGIT = 13;
export const MAKS_RUPIAH = 9_999_999_999_999;

const formatMataUang = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
});
const formatBilangan = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });

export function isValidJumlah(nilai: unknown): nilai is number {
  return typeof nilai === 'number' && Number.isSafeInteger(nilai) && nilai >= 1 && nilai <= MAKS_RUPIAH;
}

export function formatRupiah(nilai: number): string {
  return formatMataUang.format(nilai).replace(/\u00a0/g, ' ');
}

export function formatAngka(nilai: number): string {
  return formatBilangan.format(nilai);
}

export function digitRupiah(teks: string): string {
  return teks.replace(/\D/g, '').replace(/^0+/, '').slice(0, MAKS_DIGIT);
}

export function formatInputRupiah(teks: string): string {
  const digit = digitRupiah(teks);
  return digit ? formatBilangan.format(Number(digit)) : '';
}

export function parseRupiah(teks: string): number | null {
  const digit = String(teks).replace(/\D/g, '').replace(/^0+/, '');
  if (!digit || digit.length > MAKS_DIGIT) return null;
  const nilai = Number(digit);
  return isValidJumlah(nilai) ? nilai : null;
}
