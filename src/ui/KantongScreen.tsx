import { useMemo, useState, type FormEvent } from 'react';
import {
  arsipkanKantong,
  catatTransaksi,
  hapusKantong,
  tambahKantong,
  type DataKantong,
} from '../data/db.ts';
import {
  hapusItemFallback,
  hapusSemuaFallback,
  muatFallbackAuto,
} from '../data/notifBridge.ts';
import type { ItemFallbackAuto } from '../domain/autoLedger.ts';
import { hitungSaldoSemua, totalSaldo } from '../domain/ledger.ts';
import { formatRupiah, parseRupiah } from '../domain/money.ts';
import type { JenisKantong, Kantong } from '../domain/types.ts';
import { pesanGalat, type Jalankan } from '../state/useKantong.ts';
import { DaftarTransaksi } from './DaftarTransaksi.tsx';
import { DialogKonfirmasi } from './DialogKonfirmasi.tsx';
import { FormCatat } from './FormCatat.tsx';
import { JumlahInput } from './JumlahInput.tsx';
import {
  inputTeks,
  kartu,
  kelasGalat,
  kelasSukses,
  labelField,
  labelRadio,
  tombolKedua,
  tombolHapusTeks,
  tombolTeks,
  tombolUtama,
} from './gaya.ts';

interface Props {
  data: DataKantong;
  jalankan: Jalankan;
  fallbackVersion: number;
  onUbahFallback: () => void;
}

export function KantongScreen({ data, jalankan, fallbackVersion, onUbahFallback }: Props) {
  const [pilihId, setPilihId] = useState<string | null>(null);
  const [tambahTerbuka, setTambahTerbuka] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [pilihanFallback, setPilihanFallback] = useState<Record<string, string>>({});
  const [galatFallback, setGalatFallback] = useState<Record<string, string>>({});
  const [sibukFallbackId, setSibukFallbackId] = useState<string | null>(null);

  const fallbackItems = useMemo(() => {
    void fallbackVersion;
    return muatFallbackAuto();
  }, [fallbackVersion]);

  const aktif = data.kantong.filter((k) => !k.arsip);
  const dipilih = pilihId ? (data.kantong.find((k) => k.id === pilihId) ?? null) : null;

  if (dipilih) {
    return (
      <DetailKantong
        key={dipilih.id}
        kantong={dipilih}
        data={data}
        jalankan={jalankan}
        onKembali={(pesan) => {
          setPilihId(null);
          setStatus(pesan ?? null);
        }}
      />
    );
  }

  const saldo = hitungSaldoSemua(data.transaksi);
  const total = totalSaldo(data.transaksi);

  async function catatItemFallback(item: ItemFallbackAuto) {
    const kantongId = pilihanFallback[item.id] ?? aktif[0]?.id ?? '';
    if (!kantongId) {
      setGalatFallback((prev) => ({ ...prev, [item.id]: 'Pilih kantong aktif terlebih dahulu.' }));
      return;
    }
    setGalatFallback((prev) => {
      const next = { ...prev };
      delete next[item.id];
      return next;
    });
    setSibukFallbackId(item.id);
    try {
      await jalankan(() =>
        catatTransaksi({
          jenis: item.arah === 'pengeluaran' ? 'pengeluaran' : 'setor',
          kantongId,
          jumlah: item.jumlah,
          keterangan: item.keterangan,
        }),
      );
      hapusItemFallback(item.id);
      onUbahFallback();
      setStatus(
        `${item.arah === 'pengeluaran' ? 'Pengeluaran' : 'Pemasukan'} ${formatRupiah(item.jumlah)} berhasil dicatat.`,
      );
    } catch (err) {
      setGalatFallback((prev) => ({ ...prev, [item.id]: pesanGalat(err) }));
    } finally {
      setSibukFallbackId(null);
    }
  }

  return (
    <section className="space-y-5">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight">Kantong</h1>
        <p className="mt-1 text-sm text-redup">Uang Anda dibagi ke kantong-kantong di bawah ini.</p>
      </div>

      <div className={`${kartu} p-5`}>
        <p className="text-sm font-medium text-redup">Total Saldo</p>
        <p className="mt-1 break-words font-display text-[clamp(1.5rem,7vw,2.5rem)] leading-tight font-bold tabular-nums text-utama">
          {formatRupiah(total)}
        </p>
        <p className="mt-2 text-sm text-redup">
          {aktif.length} kantong aktif · {data.kantong.length - aktif.length} diarsipkan
        </p>
      </div>

      {status && (
        <p role="status" className={kelasSukses}>
          {status}
        </p>
      )}

      {fallbackItems.length > 0 && (
        <div className={`${kartu} space-y-3 border-rempah/40 bg-rempah-muda/40 p-4 sm:p-5`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-lg font-bold text-tinta">Antrean Gagal Auto</h2>
              <span className="inline-flex items-center rounded-full bg-rempah/15 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-rempah">
                {fallbackItems.length}
              </span>
            </div>
            <button
              type="button"
              className={tombolTeks}
              onClick={() => {
                hapusSemuaFallback();
                onUbahFallback();
              }}
            >
              Tutup Semua
            </button>
          </div>

          <ul className="space-y-3">
            {fallbackItems.map((item) => {
              const terpilih = pilihanFallback[item.id] ?? aktif[0]?.id ?? '';
              const sedangSibuk = sibukFallbackId === item.id;
              const galatItem = galatFallback[item.id];
              return (
                <li
                  key={item.id}
                  className="space-y-2.5 rounded-xl border border-garis bg-permukaan p-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-semibold text-tinta">{item.sumberApp}</span>
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            item.arah === 'pengeluaran'
                              ? 'bg-bahaya-muda text-bahaya'
                              : 'bg-utama/10 text-utama'
                          }`}
                        >
                          {item.arah === 'pengeluaran' ? 'Pengeluaran' : 'Pemasukan'}
                        </span>
                      </div>
                      <p className="break-words text-sm text-tinta">{item.keterangan}</p>
                      <p className="break-words text-xs text-rempah">{item.alasan}</p>
                    </div>
                    <p className="shrink-0 font-semibold tabular-nums text-tinta">
                      {formatRupiah(item.jumlah)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label={`Pilih kantong untuk ${item.keterangan}`}
                      className={`${inputTeks} min-w-0 flex-1`}
                      value={terpilih}
                      disabled={aktif.length === 0 || sedangSibuk}
                      onChange={(e) =>
                        setPilihanFallback((prev) => ({ ...prev, [item.id]: e.target.value }))
                      }
                    >
                      {aktif.length === 0 ? (
                        <option value="">Belum ada kantong aktif</option>
                      ) : (
                        aktif.map((k) => (
                          <option key={k.id} value={k.id}>
                            {k.nama} ({formatRupiah(saldo[k.id] ?? 0)})
                          </option>
                        ))
                      )}
                    </select>
                    <button
                      type="button"
                      className={tombolUtama}
                      disabled={aktif.length === 0 || sedangSibuk}
                      onClick={() => void catatItemFallback(item)}
                    >
                      {sedangSibuk ? 'Mencatat...' : 'Catat'}
                    </button>
                    <button
                      type="button"
                      className={tombolKedua}
                      disabled={sedangSibuk}
                      onClick={() => {
                        hapusItemFallback(item.id);
                        onUbahFallback();
                      }}
                    >
                      Abaikan
                    </button>
                  </div>

                  {galatItem && (
                    <p role="alert" className={kelasGalat}>
                      {galatItem}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {tambahTerbuka && (
        <div className={`${kartu} p-4 sm:p-5`}>
          <h2 className="font-display text-xl font-bold">Kantong Baru</h2>
          <div className="mt-4">
            <FormTambahKantong
              jalankan={jalankan}
              onSukses={(kantong) => {
                setTambahTerbuka(false);
                setStatus(`Kantong "${kantong.nama}" berhasil ditambahkan.`);
              }}
              onBatal={() => setTambahTerbuka(false)}
            />
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-xl font-bold">Kantong Aktif</h2>
        {!tambahTerbuka && aktif.length > 0 && (
          <button
            type="button"
            className={tombolUtama}
            onClick={() => {
              setTambahTerbuka(true);
              setStatus(null);
            }}
          >
            Tambah Kantong
          </button>
        )}
      </div>

      {aktif.length === 0 ? (
        !tambahTerbuka && (
          <div className="rounded-2xl border border-dashed border-garis px-4 py-8 text-center">
            <p className="text-sm text-redup">Belum ada kantong. Buat kantong pertama Anda.</p>
            <button
              type="button"
              className={`${tombolUtama} mt-4`}
              onClick={() => {
                setTambahTerbuka(true);
                setStatus(null);
              }}
            >
              Tambah Kantong
            </button>
          </div>
        )
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {aktif.map((k) => (
            <li key={k.id}>
              <button
                type="button"
                onClick={() => {
                  setPilihId(k.id);
                  setStatus(null);
                }}
                className={`${kartu} flex min-h-16 w-full items-center gap-3 p-4 text-left transition-colors hover:border-utama/60`}
              >
                <span className="h-9 w-9 shrink-0 rounded-xl" style={{ backgroundColor: k.warna }} aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-tinta">{k.nama}</span>
                  <span className="block text-xs text-redup">
                    {k.jenis === 'tabungan' ? 'Tabungan' : 'Anggaran'}
                    {k.jenis === 'tabungan' && k.target !== null ? ` · Target ${formatRupiah(k.target)}` : ''}
                    {k.jenis === 'anggaran' && k.batas !== null ? ` · Batas ${formatRupiah(k.batas)}` : ''}
                  </span>
                </span>
                <span className="shrink-0 text-right font-semibold tabular-nums text-tinta">{formatRupiah(saldo[k.id] ?? 0)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function FormTambahKantong({
  jalankan,
  onSukses,
  onBatal,
}: {
  jalankan: Jalankan;
  onSukses: (kantong: Kantong) => void;
  onBatal: () => void;
}) {
  const [nama, setNama] = useState('');
  const [jenis, setJenis] = useState<JenisKantong>('anggaran');
  const [opsional, setOpsional] = useState('');
  const [galat, setGalat] = useState<string | null>(null);
  const [sibuk, setSibuk] = useState(false);

  async function kirim(e: FormEvent) {
    e.preventDefault();
    setGalat(null);
    const nilai = opsional ? parseRupiah(opsional) : null;
    if (opsional && nilai === null) {
      setGalat(jenis === 'tabungan' ? 'Target tidak valid.' : 'Batas tidak valid.');
      return;
    }
    try {
      setSibuk(true);
      const kantong = await jalankan(() =>
        tambahKantong({
          nama,
          jenis,
          target: jenis === 'tabungan' ? nilai : null,
          batas: jenis === 'anggaran' ? nilai : null,
        }),
      );
      onSukses(kantong);
    } catch (err) {
      setGalat(pesanGalat(err));
    } finally {
      setSibuk(false);
    }
  }

  return (
    <form onSubmit={kirim} className="space-y-4" noValidate>
      <div>
        <label htmlFor="nama-kantong-baru" className={labelField}>
          Nama Kantong
        </label>
        <input
          id="nama-kantong-baru"
          type="text"
          value={nama}
          onChange={(e) => setNama(e.target.value)}
          maxLength={40}
          className={inputTeks}
          placeholder="Contoh: Dana Darurat"
          disabled={sibuk}
          autoFocus
        />
      </div>
      <fieldset>
        <legend className={labelField}>Jenis Kantong</legend>
        <div className="flex flex-wrap gap-2">
          {(['tabungan', 'anggaran'] as const).map((j) => (
            <label key={j} className={labelRadio}>
              <input
                type="radio"
                name="jenis-kantong-baru"
                value={j}
                checked={jenis === j}
                onChange={() => setJenis(j)}
                className="h-4 w-4 accent-utama"
              />
              {j === 'tabungan' ? 'Tabungan' : 'Anggaran'}
            </label>
          ))}
        </div>
      </fieldset>
      <JumlahInput
        label={jenis === 'tabungan' ? 'Target (opsional)' : 'Batas (opsional)'}
        nilai={opsional}
        onUbah={setOpsional}
        keterangan={jenis === 'tabungan' ? 'Kosongkan jika belum ada target.' : 'Kosongkan jika belum ada batas.'}
        disabled={sibuk}
      />
      {galat && (
        <p role="alert" className={kelasGalat}>
          {galat}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={tombolUtama} disabled={sibuk}>
          {sibuk ? 'Menyimpan...' : 'Simpan Kantong'}
        </button>
        <button type="button" className={tombolKedua} onClick={onBatal} disabled={sibuk}>
          Batal
        </button>
      </div>
    </form>
  );
}

function DetailKantong({
  kantong,
  data,
  jalankan,
  onKembali,
}: {
  kantong: Kantong;
  data: DataKantong;
  jalankan: Jalankan;
  onKembali: (pesan?: string) => void;
}) {
  const [catatTerbuka, setCatatTerbuka] = useState(false);
  const [konfirmasi, setKonfirmasi] = useState<'arsip' | 'hapus' | null>(null);
  const [galat, setGalat] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [sibuk, setSibuk] = useState(false);

  const saldo = hitungSaldoSemua(data.transaksi)[kantong.id] ?? 0;
  const milik = data.transaksi.filter((t) => t.kantongId === kantong.id);
  const terpakai = data.transaksi.some((t) => t.kantongId === kantong.id);

  async function arsipkan() {
    setGalat(null);
    try {
      setSibuk(true);
      await jalankan(() => arsipkanKantong(kantong.id));
      onKembali(`Kantong "${kantong.nama}" diarsipkan.`);
    } catch (err) {
      setKonfirmasi(null);
      setGalat(pesanGalat(err));
    } finally {
      setSibuk(false);
    }
  }

  async function hapus() {
    setGalat(null);
    try {
      setSibuk(true);
      await jalankan(() => hapusKantong(kantong.id));
      onKembali(`Kantong "${kantong.nama}" dihapus.`);
    } catch (err) {
      setKonfirmasi(null);
      setGalat(pesanGalat(err));
    } finally {
      setSibuk(false);
    }
  }

  return (
    <section className="mx-auto max-w-2xl space-y-5">
      <button
        type="button"
        onClick={() => onKembali()}
        className={`${tombolTeks} -ml-2.5`}
      >
        ← Kembali ke daftar
      </button>

      <div>
        <h1 className="break-words font-display text-3xl font-bold tracking-tight">{kantong.nama}</h1>
        <p className="mt-1 text-sm text-redup">
          {kantong.jenis === 'tabungan' ? 'Kantong Tabungan' : 'Kantong Anggaran'}
          {kantong.jenis === 'tabungan' && kantong.target !== null ? ` · Target ${formatRupiah(kantong.target)}` : ''}
          {kantong.jenis === 'anggaran' && kantong.batas !== null ? ` · Batas ${formatRupiah(kantong.batas)}` : ''}
        </p>
      </div>

      <div className={`${kartu} p-5`}>
        <p className="text-sm font-medium text-redup">Saldo</p>
        <p className="mt-1 break-words font-display text-[clamp(1.5rem,7vw,2.25rem)] leading-tight font-bold tabular-nums text-utama">
          {formatRupiah(saldo)}
        </p>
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

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={tombolUtama}
          aria-expanded={catatTerbuka}
          onClick={() => {
            setCatatTerbuka((v) => !v);
            setStatus(null);
            setGalat(null);
          }}
        >
          {catatTerbuka ? 'Tutup Form Catat' : 'Catat'}
        </button>
        {!terpakai && (
          <button type="button" className={tombolHapusTeks} onClick={() => setKonfirmasi('hapus')}>
            Hapus Kantong
          </button>
        )}
        <button type="button" className={tombolKedua} onClick={() => setKonfirmasi('arsip')}>
          Arsipkan
        </button>
      </div>

      {catatTerbuka && (
        <div className={`${kartu} p-4 sm:p-5`}>
          <h2 className="mb-4 font-display text-xl font-bold">Catat Transaksi</h2>
          <FormCatat
            kantong={data.kantong}
            transaksi={data.transaksi}
            awalKantongId={kantong.id}
            jalankan={jalankan}
            onSukses={(pesan) => {
              setStatus(pesan);
              setGalat(null);
            }}
            onBatal={() => setCatatTerbuka(false)}
          />
        </div>
      )}

      <div>
        <h2 className="mb-3 font-display text-xl font-bold">Riwayat Kantong</h2>
        {milik.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-garis px-4 py-6 text-center text-sm text-redup">
            Belum ada transaksi di kantong ini.
          </p>
        ) : (
          <DaftarTransaksi transaksi={milik} kantong={data.kantong} />
        )}
      </div>

      <DialogKonfirmasi
        terbuka={konfirmasi !== null}
        judul={konfirmasi === 'hapus' ? 'Hapus kantong?' : 'Arsipkan kantong?'}
        isi={
          konfirmasi === 'hapus'
            ? `Kantong "${kantong.nama}" akan dihapus permanen.`
            : `Kantong "${kantong.nama}" akan disembunyikan dari daftar. Riwayat transaksinya tetap tersimpan.`
        }
        labelKonfirmasi={konfirmasi === 'hapus' ? 'Hapus Kantong' : 'Arsipkan'}
        bahaya={konfirmasi === 'hapus'}
        sibuk={sibuk}
        onBatal={() => setKonfirmasi(null)}
        onKonfirmasi={() => {
          if (konfirmasi === 'hapus') void hapus();
          else void arsipkan();
        }}
      />
    </section>
  );
}
