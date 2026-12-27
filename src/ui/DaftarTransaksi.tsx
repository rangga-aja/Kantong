import { formatRupiah } from '../domain/money.ts';
import type { Kantong, Transaksi } from '../domain/types.ts';
import { formatTanggal } from './format.ts';
import { kartu, tombolHapusTeks } from './gaya.ts';

export interface KelompokTransaksi {
  kunci: string;
  baris: Transaksi[];
}

export interface RingkasanKelompok {
  judul: string;
  totalTeks: string;
  nada: 'masuk' | 'keluar' | 'netral';
  sub: { nama: string; teks: string }[];
  catatan: string;
}

const JUDUL_TUNGGAL: Record<Transaksi['jenis'], string> = {
  setor: 'Setor',
  tarik: 'Tarik',
  pengeluaran: 'Pengeluaran',
  transferKeluar: 'Transfer Keluar',
  transferMasuk: 'Transfer Masuk',
};

export function kelompokkanTransaksi(transaksi: readonly Transaksi[]): KelompokTransaksi[] {
  const urut = [...transaksi].sort((a, b) => b.dibuatPada - a.dibuatPada || (a.id < b.id ? 1 : -1));
  const peta = new Map<string, KelompokTransaksi>();
  const hasil: KelompokTransaksi[] = [];
  for (const baris of urut) {
    const kunci = baris.batchId ? `batch:${baris.batchId}` : `baris:${baris.id}`;
    const ada = peta.get(kunci);
    if (ada) ada.baris.push(baris);
    else {
      const baru = { kunci, baris: [baris] };
      peta.set(kunci, baru);
      hasil.push(baru);
    }
  }
  return hasil;
}

function tandaJumlah(baris: Transaksi): string {
  const tanda = baris.jenis === 'setor' || baris.jenis === 'transferMasuk' ? '+' : '−';
  return `${tanda}${formatRupiah(baris.jumlah)}`;
}

export function ringkasKelompok(grup: KelompokTransaksi, petaKantong: Map<string, Kantong>): RingkasanKelompok {
  const nama = (id: string) => petaKantong.get(id)?.nama ?? 'Kantong tidak ditemukan';
  const baris = grup.baris;
  if (baris.length === 1) {
    const t = baris[0];
    const masuk = t.jenis === 'setor' || t.jenis === 'transferMasuk';
    return {
      judul: JUDUL_TUNGGAL[t.jenis],
      totalTeks: `${masuk ? '+' : '−'}${formatRupiah(t.jumlah)}`,
      nada: masuk ? 'masuk' : 'keluar',
      sub: [{ nama: nama(t.kantongId), teks: '' }],
      catatan: t.keterangan,
    };
  }
  const semuaSetor = baris.every((t) => t.jenis === 'setor');
  const keluar = baris.find((t) => t.jenis === 'transferKeluar');
  const masuk = baris.find((t) => t.jenis === 'transferMasuk');
  const keterangan = baris[0].keterangan;
  if (semuaSetor) {
    const total = baris.reduce((jumlah, t) => jumlah + t.jumlah, 0);
    return {
      judul: 'Bagi Uang',
      totalTeks: `+${formatRupiah(total)}`,
      nada: 'masuk',
      sub: baris.map((t) => ({ nama: nama(t.kantongId), teks: `+${formatRupiah(t.jumlah)}` })),
      catatan: keterangan === 'Bagi Uang' ? '' : keterangan,
    };
  }
  if (keluar && masuk && baris.length === 2) {
    return {
      judul: 'Transfer',
      totalTeks: formatRupiah(keluar.jumlah),
      nada: 'netral',
      sub: [{ nama: `${nama(keluar.kantongId)} → ${nama(masuk.kantongId)}`, teks: '' }],
      catatan: keterangan,
    };
  }
  const total = baris.reduce(
    (jumlah, t) => jumlah + (t.jenis === 'setor' || t.jenis === 'transferMasuk' ? t.jumlah : -t.jumlah),
    0,
  );
  return {
    judul: 'Kelompok transaksi',
    totalTeks: total > 0 ? `+${formatRupiah(total)}` : total < 0 ? `−${formatRupiah(-total)}` : formatRupiah(0),
    nada: 'netral',
    sub: baris.map((t) => ({ nama: nama(t.kantongId), teks: tandaJumlah(t) })),
    catatan: keterangan,
  };
}

interface Props {
  transaksi: readonly Transaksi[];
  kantong: readonly Kantong[];
  onHapus?: (grup: KelompokTransaksi) => void;
}

export function DaftarTransaksi({ transaksi, kantong, onHapus }: Props) {
  const petaKantong = new Map(kantong.map((k) => [k.id, k]));
  const grup = kelompokkanTransaksi(transaksi);
  return (
    <ul className="space-y-3">
      {grup.map((item) => {
        const r = ringkasKelompok(item, petaKantong);
        return (
          <li key={item.kunci} className={`${kartu} p-4`}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-redup">{formatTanggal(item.baris[0].tanggal)}</p>
                <p className="mt-0.5 font-semibold text-tinta">{r.judul}</p>
              </div>
              <p className={`shrink-0 text-right font-semibold tabular-nums ${r.nada === 'masuk' ? 'text-utama' : 'text-tinta'}`}>
                {r.totalTeks}
              </p>
            </div>
            {r.sub.length > 0 && (
              <ul className="mt-2 space-y-1 border-t border-garis pt-2">
                {r.sub.map((s, i) => (
                  <li key={i} className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="min-w-0 break-words text-redup">{s.nama}</span>
                    {s.teks && (
                      <span className={`shrink-0 tabular-nums ${s.teks.startsWith('+') ? 'text-utama' : 'text-tinta'}`}>
                        {s.teks}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {(r.catatan || onHapus) && (
              <div className="mt-2 flex items-center justify-between gap-3">
                <p className="min-w-0 break-words text-xs text-redup">{r.catatan}</p>
                {onHapus && (
                  <button
                    type="button"
                    onClick={() => onHapus(item)}
                    className={`${tombolHapusTeks} shrink-0`}
                    aria-label={`Hapus ${r.judul} ${r.totalTeks}`}
                  >
                    Hapus
                  </button>
                )}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
