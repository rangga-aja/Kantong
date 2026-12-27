import { useState } from 'react';
import { hapusTransaksi, type DataKantong } from '../data/db.ts';
import { pesanGalat, type Jalankan } from '../state/useKantong.ts';
import {
  DaftarTransaksi,
  kelompokkanTransaksi,
  ringkasKelompok,
  type KelompokTransaksi,
} from './DaftarTransaksi.tsx';
import { DialogKonfirmasi } from './DialogKonfirmasi.tsx';
import { FormCatat } from './FormCatat.tsx';
import { inputTeks, kartu, kelasGalat, kelasSukses, labelField, tombolKedua } from './gaya.ts';

export function RiwayatScreen({ data, jalankan }: { data: DataKantong; jalankan: Jalankan }) {
  const [filter, setFilter] = useState('semua');
  const [catatTerbuka, setCatatTerbuka] = useState(false);
  const [hapus, setHapus] = useState<KelompokTransaksi | null>(null);
  const [galat, setGalat] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [sibuk, setSibuk] = useState(false);

  const peta = new Map(data.kantong.map((k) => [k.id, k]));
  const grup = kelompokkanTransaksi(data.transaksi).filter(
    (g) => filter === 'semua' || g.baris.some((t) => t.kantongId === filter),
  );
  const transaksiTampil = grup.flatMap((g) => g.baris);
  const ringkasanHapus = hapus ? ringkasKelompok(hapus, peta) : null;

  async function konfirmasiHapus() {
    if (!hapus) return;
    setGalat(null);
    try {
      setSibuk(true);
      await jalankan(() => hapusTransaksi(hapus.baris[0].id));
      setHapus(null);
      setStatus('Transaksi dihapus.');
    } catch (err) {
      setHapus(null);
      setGalat(pesanGalat(err));
    } finally {
      setSibuk(false);
    }
  }

  return (
    <section className="mx-auto max-w-2xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight">Riwayat</h1>
          <p className="mt-1 text-sm text-redup">Semua uang masuk dan keluar, urut dari yang terbaru.</p>
        </div>
        <button
          type="button"
          className={tombolKedua}
          onClick={() => {
            setCatatTerbuka((v) => !v);
            setStatus(null);
            setGalat(null);
          }}
          aria-expanded={catatTerbuka}
        >
          {catatTerbuka ? 'Tutup Catat' : 'Catat Transaksi'}
        </button>
      </div>

      {catatTerbuka && (
        <div className={`${kartu} p-4 sm:p-5`}>
          <h2 className="mb-4 font-display text-xl font-bold">Catat Transaksi</h2>
          <FormCatat
            kantong={data.kantong}
            transaksi={data.transaksi}
            awalKantongId={filter === 'semua' ? undefined : filter}
            jalankan={jalankan}
            onSukses={(pesan) => {
              setStatus(pesan);
              setGalat(null);
              setCatatTerbuka(false);
            }}
            onBatal={() => setCatatTerbuka(false)}
          />
        </div>
      )}

      <div>
        <label htmlFor="saring-kantong" className={labelField}>
          Saring kantong
        </label>
        <select
          id="saring-kantong"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className={inputTeks}
        >
          <option value="semua">Semua kantong</option>
          {data.kantong.map((k) => (
            <option key={k.id} value={k.id}>
              {k.nama}
              {k.arsip ? ' (diarsipkan)' : ''}
            </option>
          ))}
        </select>
      </div>

      {galat && (
        <p role="alert" className={kelasGalat}>
          {galat}
        </p>
      )}
      {status && (
        <p role="status" className={kelasSukses}>
          {status}
        </p>
      )}

      {grup.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-garis px-4 py-8 text-center text-sm text-redup">
          Belum ada transaksi. Mulai dari Bagi Uang atau Catat Transaksi.
        </p>
      ) : (
        <DaftarTransaksi
          transaksi={transaksiTampil}
          kantong={data.kantong}
          onHapus={(g) => {
            setGalat(null);
            setStatus(null);
            setHapus(g);
          }}
        />
      )}

      <DialogKonfirmasi
        terbuka={hapus !== null}
        judul="Hapus transaksi?"
        isi={
          hapus && ringkasanHapus
            ? hapus.baris.length > 1
              ? `Semua ${hapus.baris.length} catatan pada kelompok ini akan dihapus.`
              : `Transaksi ${ringkasanHapus.judul} sebesar ${ringkasanHapus.totalTeks} akan dihapus.`
            : ''
        }
        labelKonfirmasi="Hapus"
        bahaya
        sibuk={sibuk}
        onBatal={() => setHapus(null)}
        onKonfirmasi={() => void konfirmasiHapus()}
      />
    </section>
  );
}
