import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Capacitor } from '@capacitor/core';
import { eksporBackupJson } from '../data/backup.ts';
import { eksporData, hapusSemuaData, imporData, type DataKantong } from '../data/db.ts';
import {
  ambilLogDebugNotif,
  bersihkanLogDebugNotif,
  bukaPengaturanIzinNotifikasi,
  cekIzinNotifikasi,
  hapusSemuaFallback,
  muatConfigAuto,
  muatTemaAdaptif,
  simpanConfigAuto,
  simpanTemaAdaptif,
  simulasikanNotifikasi,
  sinkronConfigKeNative,
  terapkanTemaAdaptif,
  type DebugNotifLog,
} from '../data/notifBridge.ts';
import type { AksiPemasukan, ConfigAutoNotif } from '../domain/autoLedger.ts';
import { SCHEMA_VERSION, validasiBackup } from '../domain/backup.ts';
import { DAFTAR_APP_NOTIF, diagnoseNotification, isValidPackageId } from '../domain/notifParser.ts';
import { pesanGalat, type Jalankan } from '../state/useKantong.ts';
import { DialogKonfirmasi } from './DialogKonfirmasi.tsx';
import { picuReaksiKana } from './kanaAudio.ts';
import {
  inputTeks,
  kartu,
  kelasGalat,
  kelasInfo,
  kelasSukses,
  labelField,
  labelRadio,
  tombolBahaya,
  tombolHapusTeks,
  tombolKedua,
  tombolUtama,
} from './gaya.ts';

interface Props {
  data: DataKantong;
  jalankan: Jalankan;
  onUbahFallback: () => void;
}

const PRESET_PACKAGES = new Set(DAFTAR_APP_NOTIF.map((a) => a.packageName.toLowerCase()));

const FORMAT_WAKTU_LOG = new Intl.DateTimeFormat('id-ID', {
  day: '2-digit',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

function formatWaktuLog(postedAt: number): string {
  if (!Number.isFinite(postedAt) || postedAt <= 0) return '-';
  return FORMAT_WAKTU_LOG.format(new Date(postedAt));
}

export function PengaturanScreen({ data, jalankan, onUbahFallback }: Props) {
  const inputBerkas = useRef<HTMLInputElement>(null);
  const [galat, setGalat] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [konfirmasiImpor, setKonfirmasiImpor] = useState<{ nama: string; teks: string } | null>(null);
  const [konfirmasiReset, setKonfirmasiReset] = useState(false);
  const [sibuk, setSibuk] = useState(false);

  const [temaAdaptif, setTemaAdaptif] = useState<boolean>(() => muatTemaAdaptif());
  const [configAuto, setConfigAuto] = useState<ConfigAutoNotif>(() => muatConfigAuto());
  const [izinAktif, setIzinAktif] = useState<boolean | null>(null);
  const [cekIzinSibuk, setCekIzinSibuk] = useState(false);
  const [paketKustom, setPaketKustom] = useState('');
  const [galatPaket, setGalatPaket] = useState<string | null>(null);
  const [simulasiSibuk, setSimulasiSibuk] = useState(false);
  const [umpanSimulasi, setUmpanSimulasi] = useState<{
    jenis: 'sukses' | 'info' | 'galat';
    teks: string;
  } | null>(null);
  const [logDebug, setLogDebug] = useState<DebugNotifLog[]>([]);
  const [logDebugSibuk, setLogDebugSibuk] = useState(false);
  const [galatLogDebug, setGalatLogDebug] = useState<string | null>(null);

  const isNative = Capacitor.isNativePlatform();
  const kantongAktif = data.kantong.filter((k) => !k.arsip);
  const presetDefault = data.preset.find((p) => p.isDefault) ?? data.preset[0];

  const kantongPengeluaranId = kantongAktif.some((k) => k.id === configAuto.kantongPengeluaranId)
    ? (configAuto.kantongPengeluaranId ?? '')
    : (kantongAktif[0]?.id ?? '');

  const kantongPemasukanId = kantongAktif.some((k) => k.id === configAuto.kantongPemasukanId)
    ? (configAuto.kantongPemasukanId ?? '')
    : (kantongAktif[0]?.id ?? '');

  const paketKustomTerdaftar = configAuto.allowedPackages.filter(
    (pkg) => !PRESET_PACKAGES.has(pkg.toLowerCase()),
  );

  useEffect(() => {
    if (!isNative) return;
    let aktif = true;
    void cekIzinNotifikasi()
      .then((granted) => {
        if (aktif) setIzinAktif(granted);
      })
      .catch(() => {
        if (aktif) setIzinAktif(false);
      });
    return () => {
      aktif = false;
    };
  }, [isNative]);

  function ubahTemaAdaptif(aktif: boolean) {
    const tersimpan = simpanTemaAdaptif(aktif);
    setTemaAdaptif(tersimpan);
    void terapkanTemaAdaptif(tersimpan).catch(() => {});
  }

  function perbaruiConfigAuto(berikutnya: ConfigAutoNotif) {
    const tersimpan = simpanConfigAuto(berikutnya);
    setConfigAuto(tersimpan);
    void sinkronConfigKeNative(tersimpan).catch(() => {});
  }

  async function muatLogDebug() {
    setGalatLogDebug(null);
    setLogDebugSibuk(true);
    try {
      const items = await ambilLogDebugNotif();
      setLogDebug([...items].sort((a, b) => b.postedAt - a.postedAt));
    } catch {
      setGalatLogDebug('Gagal memuat log debug notifikasi.');
    } finally {
      setLogDebugSibuk(false);
    }
  }

  async function bersihkanLogDebug() {
    setGalatLogDebug(null);
    setLogDebugSibuk(true);
    try {
      await bersihkanLogDebugNotif();
      setLogDebug([]);
    } catch {
      setGalatLogDebug('Gagal membersihkan log debug notifikasi.');
    } finally {
      setLogDebugSibuk(false);
    }
  }

  function tambahPaketDariLog(pkg: string) {
    const bersih = pkg.trim();
    if (!isValidPackageId(bersih)) return;
    if (configAuto.allowedPackages.some((p) => p.toLowerCase() === bersih.toLowerCase())) return;
    perbaruiConfigAuto({
      ...configAuto,
      allowedPackages: [...configAuto.allowedPackages, bersih],
    });
  }

  async function periksaUlangIzin() {
    if (!isNative) return;
    setCekIzinSibuk(true);
    try {
      const granted = await cekIzinNotifikasi();
      setIzinAktif(granted);
    } catch {
      setIzinAktif(false);
    } finally {
      setCekIzinSibuk(false);
    }
  }

  function togglePackage(pkg: string) {
    const lower = pkg.toLowerCase();
    const ada = configAuto.allowedPackages.some((p) => p.toLowerCase() === lower);
    const allowedPackages = ada
      ? configAuto.allowedPackages.filter((p) => p.toLowerCase() !== lower)
      : [...configAuto.allowedPackages, pkg];
    perbaruiConfigAuto({ ...configAuto, allowedPackages });
  }

  function tambahPaketKustom(e: FormEvent) {
    e.preventDefault();
    setGalatPaket(null);
    const bersih = paketKustom.trim();
    if (!isValidPackageId(bersih)) {
      setGalatPaket('Format package ID tidak valid (contoh: com.bank.app).');
      return;
    }
    if (configAuto.allowedPackages.some((p) => p.toLowerCase() === bersih.toLowerCase())) {
      setGalatPaket('Package ID sudah ada di daftar.');
      return;
    }
    perbaruiConfigAuto({
      ...configAuto,
      allowedPackages: [...configAuto.allowedPackages, bersih],
    });
    setPaketKustom('');
  }

  async function jalankanSimulasi(contoh: {
    label: string;
    packageName: string;
    title: string;
    text: string;
  }) {
    setUmpanSimulasi(null);
    setSimulasiSibuk(true);
    try {
      const cfgEfektif: ConfigAutoNotif = {
        ...configAuto,
        kantongPengeluaranId: kantongPengeluaranId || null,
        kantongPemasukanId: kantongPemasukanId || null,
      };
      const hasil = await jalankan(() =>
        simulasikanNotifikasi(
          {
            id: `sim-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            packageName: contoh.packageName,
            title: contoh.title,
            text: contoh.text,
            postedAt: Date.now(),
          },
          cfgEfektif,
        ),
      );
      onUbahFallback();

      if (hasil.tercatat > 0) {
        if (hasil.tercatatMasuk > 0) picuReaksiKana('kaget_masuk');
        else if (hasil.tercatatKeluar > 0) picuReaksiKana('kaget_keluar');
        setUmpanSimulasi({
          jenis: 'sukses',
          teks: `${contoh.label}: berhasil dicatat ke transaksi.`,
        });
      } else if (hasil.jatuhKeFallback > 0) {
        picuReaksiKana('auto_gagal');
        setUmpanSimulasi({
          jenis: 'galat',
          teks: `${contoh.label}: gagal dicatat otomatis dan masuk ke Antrean Gagal Auto di tab Kantong.`,
        });
      } else if (hasil.duplikat > 0) {
        setUmpanSimulasi({
          jenis: 'info',
          teks: `${contoh.label}: diabaikan karena terdeteksi duplikat dalam 2 menit terakhir.`,
        });
      } else {
        setUmpanSimulasi({
          jenis: 'info',
          teks: `${contoh.label}: diabaikan (bukan transaksi valid, promo/OTP, atau tidak masuk daftar aplikasi).`,
        });
      }
    } catch (err) {
      setUmpanSimulasi({
        jenis: 'galat',
        teks: pesanGalat(err),
      });
    } finally {
      setSimulasiSibuk(false);
    }
  }

  async function ekspor() {
    setGalat(null);
    setStatus(null);
    try {
      const backup = await eksporData();
      const { namaBerkas, cara } = await eksporBackupJson(backup);
      picuReaksiKana('backup_sukses');
      setStatus(cara === 'bagikan' ? `Cadangan ${namaBerkas} siap disimpan atau dibagikan.` : `Cadangan diunduh sebagai ${namaBerkas}.`);
    } catch (err) {
      setGalat(pesanGalat(err));
    }
  }

  async function pilihBerkas(e: ChangeEvent<HTMLInputElement>) {
    const berkas = e.target.files?.[0];
    e.target.value = '';
    if (!berkas) return;
    setGalat(null);
    setStatus(null);
    let teks: string;
    try {
      teks = await berkas.text();
    } catch {
      setGalat('File tidak bisa dibaca.');
      return;
    }
    let mentah: unknown;
    try {
      mentah = JSON.parse(teks);
    } catch {
      setGalat('File tidak valid: bukan JSON yang bisa dibaca.');
      return;
    }
    const hasil = validasiBackup(mentah);
    if (!hasil.ok) {
      setGalat(hasil.error);
      return;
    }
    // Validasi lolos: minta konfirmasi sebelum menimpa data lokal.
    setKonfirmasiImpor({ nama: berkas.name, teks });
  }

  async function impor() {
    if (!konfirmasiImpor) return;
    setGalat(null);
    try {
      setSibuk(true);
      await jalankan(() => imporData(konfirmasiImpor.teks));
      setStatus(`Data dari ${konfirmasiImpor.nama} berhasil diimpor.`);
      setKonfirmasiImpor(null);
    } catch (err) {
      setKonfirmasiImpor(null);
      setGalat(pesanGalat(err));
    } finally {
      setSibuk(false);
    }
  }

  async function reset() {
    setGalat(null);
    try {
      setSibuk(true);
      await jalankan(() => hapusSemuaData());
      hapusSemuaFallback();
      onUbahFallback();
      setKonfirmasiReset(false);
      setStatus('Semua data dihapus dan diganti ke contoh awal.');
    } catch (err) {
      setKonfirmasiReset(false);
      setGalat(pesanGalat(err));
    } finally {
      setSibuk(false);
    }
  }

  return (
    <section className="mx-auto max-w-2xl space-y-5">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight">Pengaturan</h1>
        <p className="mt-1 text-sm text-redup">Cadangan data dan informasi aplikasi.</p>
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

      <div className={`${kartu} space-y-3 p-4 sm:p-5`}>
        <div>
          <h2 className="font-display text-xl font-bold">Tampilan</h2>
          <p className="mt-1 text-sm text-redup">
            Sesuaikan palet warna aplikasi dengan tema perangkat Anda.
          </p>
        </div>

        <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-xl border border-garis bg-kertas/60 px-3 py-2">
          <span className="text-sm font-medium text-tinta">Warna Adaptif Wallpaper</span>
          <input
            type="checkbox"
            checked={temaAdaptif}
            onChange={(e) => ubahTemaAdaptif(e.target.checked)}
            className="h-5 w-5 shrink-0 accent-utama"
          />
        </label>

        <p className="text-xs text-redup">
          Mengikuti warna wallpaper otomatis di Android 12+. Pada web dan Android di bawah versi 12,
          warna otomatis kembali ke tema bawaan krem dan hijau.
        </p>
      </div>

      <div className={`${kartu} space-y-4 p-4 sm:p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-bold">Catat Otomatis (Notifikasi)</h2>
            <p className="mt-1 text-sm text-redup">
              Baca notifikasi transaksi bank/e-wallet secara lokal tanpa koneksi internet.
            </p>
          </div>
          <span
            className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${
              configAuto.aktif ? 'bg-utama/15 text-utama' : 'bg-kertas text-redup'
            }`}
          >
            {configAuto.aktif ? 'Aktif' : 'Nonaktif'}
          </span>
        </div>

        <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-xl border border-garis bg-kertas/60 px-3 py-2">
          <span className="text-sm font-medium text-tinta">
            Aktifkan catat otomatis dari notifikasi
          </span>
          <input
            type="checkbox"
            checked={configAuto.aktif}
            onChange={(e) =>
              perbaruiConfigAuto({
                ...configAuto,
                aktif: e.target.checked,
                kantongPengeluaranId: kantongPengeluaranId || null,
                kantongPemasukanId: kantongPemasukanId || null,
              })
            }
            className="h-5 w-5 shrink-0 accent-utama"
          />
        </label>

        {isNative ? (
          <div className="space-y-3 rounded-xl border border-garis bg-kertas/50 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-tinta">
                Izin Notifikasi:{' '}
                <span className={izinAktif ? 'text-utama' : 'text-rempah'}>
                  {izinAktif ? 'Aktif' : 'Belum Aktif'}
                </span>
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={tombolUtama}
                onClick={() => void bukaPengaturanIzinNotifikasi()}
              >
                Buka Izin Notifikasi
              </button>
              <button
                type="button"
                className={tombolKedua}
                disabled={cekIzinSibuk}
                onClick={() => void periksaUlangIzin()}
              >
                {cekIzinSibuk ? 'Memeriksa...' : 'Periksa Ulang'}
              </button>
            </div>
          </div>
        ) : (
          <p className={kelasInfo}>
            Mode browser aktif. Pembacaan notifikasi Android hanya berjalan di aplikasi Android,
            namun Simulator Uji Notifikasi di bawah dapat dijalankan offline di browser.
          </p>
        )}

        <details className="rounded-xl border border-garis bg-kertas/40 px-3 py-2.5 text-sm">
          <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-tinta">
            Panduan Android 13+ Setelan Dibatasi (Restricted Settings)
          </summary>
          <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-redup">
            <li>Buka Setelan Android → Aplikasi → Kantong.</li>
            <li>Ketuk menu ⋮ di pojok kanan atas layar.</li>
            <li>
              Pilih <span className="font-semibold text-tinta">Izinkan setelan yang dibatasi</span>.
            </li>
            <li>
              Kembali ke <span className="font-semibold text-tinta">Akses Notifikasi</span> dan
              aktifkan <span className="font-semibold text-tinta">Kantong</span>.
            </li>
          </ol>
        </details>

        <div className="space-y-4 border-t border-garis pt-4">
          <div>
            <label htmlFor="kantong-default-pengeluaran" className={labelField}>
              Kantong Default Pengeluaran
            </label>
            <select
              id="kantong-default-pengeluaran"
              className={inputTeks}
              value={kantongPengeluaranId}
              disabled={kantongAktif.length === 0}
              onChange={(e) =>
                perbaruiConfigAuto({
                  ...configAuto,
                  kantongPengeluaranId: e.target.value || null,
                })
              }
            >
              {kantongAktif.length === 0 ? (
                <option value="">Belum ada kantong aktif</option>
              ) : (
                kantongAktif.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.nama}
                  </option>
                ))
              )}
            </select>
          </div>

          <fieldset className="space-y-2">
            <legend className={labelField}>Saat Ada Uang Masuk</legend>
            <div className="grid gap-2">
              {(
                [
                  {
                    nilai: 'bagi_default' as AksiPemasukan,
                    label: `Bagi otomatis pakai preset default (${presetDefault?.nama ?? 'Default'})`,
                  },
                  {
                    nilai: 'setor_kantong' as AksiPemasukan,
                    label: 'Setor ke satu kantong default',
                  },
                  {
                    nilai: 'abaikan' as AksiPemasukan,
                    label: 'Abaikan notifikasi pemasukan',
                  },
                ] as const
              ).map((opsi) => (
                <label key={opsi.nilai} className={labelRadio}>
                  <input
                    type="radio"
                    name="aksi-pemasukan-auto"
                    value={opsi.nilai}
                    checked={configAuto.aksiPemasukan === opsi.nilai}
                    onChange={() =>
                      perbaruiConfigAuto({
                        ...configAuto,
                        aksiPemasukan: opsi.nilai,
                      })
                    }
                    className="h-4 w-4 shrink-0 accent-utama"
                  />
                  <span>{opsi.label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {configAuto.aksiPemasukan === 'setor_kantong' && (
            <div>
              <label htmlFor="kantong-default-pemasukan" className={labelField}>
                Kantong Default Pemasukan
              </label>
              <select
                id="kantong-default-pemasukan"
                className={inputTeks}
                value={kantongPemasukanId}
                disabled={kantongAktif.length === 0}
                onChange={(e) =>
                  perbaruiConfigAuto({
                    ...configAuto,
                    kantongPemasukanId: e.target.value || null,
                  })
                }
              >
                {kantongAktif.length === 0 ? (
                  <option value="">Belum ada kantong aktif</option>
                ) : (
                  kantongAktif.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.nama}
                    </option>
                  ))
                )}
              </select>
            </div>
          )}
        </div>

        <div className="space-y-3 border-t border-garis pt-4">
          <div>
            <h3 className="text-sm font-semibold text-tinta">Aplikasi Sumber Notifikasi</h3>
            <p className="mt-0.5 text-xs text-redup">
              Hanya aplikasi yang dicentang yang notifikasinya akan ditangkap ke antrean pencatatan
              otomatis.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {DAFTAR_APP_NOTIF.map((app) => {
              const terpilih = configAuto.allowedPackages.some(
                (p) => p.toLowerCase() === app.packageName.toLowerCase(),
              );
              return (
                <label
                  key={app.packageName}
                  className="flex min-h-11 cursor-pointer items-center gap-2.5 overflow-hidden rounded-xl border border-garis bg-permukaan px-3 py-2 text-sm text-tinta transition-colors has-[:checked]:border-utama has-[:checked]:bg-utama/10"
                >
                  <input
                    type="checkbox"
                    checked={terpilih}
                    onChange={() => togglePackage(app.packageName)}
                    className="h-4 w-4 shrink-0 accent-utama"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-tinta">{app.nama}</span>
                    <span className="block truncate font-mono text-[11px] text-redup">
                      {app.packageName}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>

          <form onSubmit={tambahPaketKustom} className="space-y-2" noValidate>
            <label htmlFor="paket-kustom-notif" className={labelField}>
              Tambah Package ID Kustom
            </label>
            <div className="flex flex-wrap gap-2">
              <input
                id="paket-kustom-notif"
                type="text"
                value={paketKustom}
                onChange={(e) => {
                  setPaketKustom(e.target.value);
                  if (galatPaket) setGalatPaket(null);
                }}
                placeholder="contoh: com.bank.mobile"
                className={`${inputTeks} min-w-0 flex-1`}
              />
              <button type="submit" className={tombolKedua}>
                Tambah
              </button>
            </div>
            {galatPaket && (
              <p role="alert" className={kelasGalat}>
                {galatPaket}
              </p>
            )}
          </form>

          {paketKustomTerdaftar.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {paketKustomTerdaftar.map((pkg) => (
                <span
                  key={pkg}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-garis bg-kertas px-3 text-xs font-medium text-tinta"
                >
                  <span className="break-all">{pkg}</span>
                  <button
                    type="button"
                    className={tombolHapusTeks}
                    aria-label={`Hapus ${pkg}`}
                    onClick={() => togglePackage(pkg)}
                  >
                    Hapus
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-3 border-t border-garis pt-4">
          <div>
            <h3 className="text-sm font-semibold text-tinta">Simulator Uji Notifikasi</h3>
            <p className="mt-0.5 text-xs text-redup">
              Uji alur pencatatan otomatis langsung tanpa menunggu notifikasi asli.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={tombolKedua}
              disabled={simulasiSibuk}
              onClick={() =>
                void jalankanSimulasi({
                  label: 'Uji Pengeluaran',
                  packageName: 'com.bca',
                  title: 'Transaksi Berhasil',
                  text: 'Pembayaran QRIS Rp25.000,00 di Kopi Kenangan',
                })
              }
            >
              Uji Pengeluaran
            </button>
            <button
              type="button"
              className={tombolKedua}
              disabled={simulasiSibuk}
              onClick={() =>
                void jalankanSimulasi({
                  label: 'Uji Pemasukan',
                  packageName: 'id.bmri.livin',
                  title: 'Transfer Masuk',
                  text: 'Transfer masuk diterima IDR 150.000 dari Gaji',
                })
              }
            >
              Uji Pemasukan
            </button>
            <button
              type="button"
              className={tombolKedua}
              disabled={simulasiSibuk}
              onClick={() =>
                void jalankanSimulasi({
                  label: 'Uji Promo / OTP',
                  packageName: 'com.gojek.app',
                  title: 'Promo GoPay',
                  text: 'Promo cashback Rp50.000 kode OTP 123456',
                })
              }
            >
              Uji Promo / OTP
            </button>
          </div>
          {umpanSimulasi && (
            <p
              role={umpanSimulasi.jenis === 'galat' ? 'alert' : 'status'}
              className={
                umpanSimulasi.jenis === 'sukses'
                  ? kelasSukses
                  : umpanSimulasi.jenis === 'galat'
                    ? kelasGalat
                    : kelasInfo
              }
            >
              {umpanSimulasi.teks}
            </p>
          )}
        </div>

        <details
          className="rounded-xl border border-garis bg-kertas/40 px-3 py-2.5 text-sm"
          onToggle={(e) => {
            if (e.currentTarget.open) void muatLogDebug();
          }}
        >
          <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-tinta">
            Log Debug Notifikasi
          </summary>

          <div className="mt-3 space-y-3">
            <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-xl border border-garis bg-permukaan px-3 py-2">
              <span className="text-sm font-medium text-tinta">
                Rekam semua notif sementara (untuk cari Package ID)
              </span>
              <input
                type="checkbox"
                checked={configAuto.debugCaptureAll}
                onChange={(e) =>
                  perbaruiConfigAuto({
                    ...configAuto,
                    debugCaptureAll: e.target.checked,
                  })
                }
                className="h-5 w-5 shrink-0 accent-utama"
              />
            </label>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={tombolKedua}
                disabled={logDebugSibuk}
                onClick={() => void muatLogDebug()}
              >
                {logDebugSibuk ? 'Memuat...' : 'Muat Ulang Log'}
              </button>
              <button
                type="button"
                className={tombolKedua}
                disabled={logDebugSibuk}
                onClick={() => void bersihkanLogDebug()}
              >
                Bersihkan Log
              </button>
            </div>

            {galatLogDebug && (
              <p role="alert" className={kelasGalat}>
                {galatLogDebug}
              </p>
            )}

            {logDebug.length === 0 ? (
              <p className="rounded-xl border border-garis bg-permukaan px-3 py-3 text-xs text-redup">
                {isNative
                  ? 'Belum ada log notifikasi yang terekam. Aktifkan rekaman sementara lalu muat ulang log setelah ada notifikasi masuk.'
                  : 'Mode browser aktif. Log debug notifikasi hanya menangkap notifikasi masuk di perangkat Android.'}
              </p>
            ) : (
              <ul className="space-y-2.5">
                {logDebug.map((item, idx) => {
                  const pkgBersih = item.packageName.trim();
                  const isNowAllowlisted = configAuto.allowedPackages.some(
                    (p) => p.toLowerCase() === pkgBersih.toLowerCase(),
                  );
                  const diag = diagnoseNotification(item, isNowAllowlisted);
                  const tampilkanTambah = !isNowAllowlisted && isValidPackageId(pkgBersih);

                  return (
                    <li
                      key={`${item.postedAt}-${item.packageName}-${idx}`}
                      className="space-y-2 rounded-xl border border-garis bg-permukaan p-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <span className="min-w-0 font-mono text-xs font-semibold text-tinta break-all">
                          {item.packageName}
                        </span>
                        <span className="shrink-0 text-xs text-redup tabular-nums">
                          {formatWaktuLog(item.postedAt)}
                        </span>
                      </div>

                      {item.title && (
                        <p className="text-sm font-medium text-tinta break-words">{item.title}</p>
                      )}
                      {item.text && (
                        <p className="text-xs text-redup break-words">{item.text}</p>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span
                          className={`inline-flex max-w-full items-center rounded-lg px-2.5 py-1 text-xs font-semibold break-words ${
                            diag.matched
                              ? 'bg-utama/15 text-utama'
                              : 'bg-rempah-muda text-rempah'
                          }`}
                        >
                          {diag.reason}
                        </span>

                        {tampilkanTambah && (
                          <button
                            type="button"
                            className={tombolKedua}
                            onClick={() => tambahPaketDariLog(item.packageName)}
                          >
                            + Tambah ke Allowlist
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </details>
      </div>

      <div className={`${kartu} space-y-4 p-4 sm:p-5`}>
        <div>
          <h2 className="font-display text-xl font-bold">Cadangan Data</h2>
          <p className="mt-1 text-sm text-redup">
            Data hanya tersimpan di perangkat ini. Ekspor cadangan secara berkala agar tidak hilang.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={tombolUtama} onClick={() => void ekspor()}>
            Ekspor Data
          </button>
          <button type="button" className={tombolKedua} onClick={() => inputBerkas.current?.click()}>
            Impor Data
          </button>
          <input
            ref={inputBerkas}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => void pilihBerkas(e)}
            aria-label="Pilih file cadangan JSON"
          />
        </div>
        <p className="text-xs text-redup">
          Format cadangan: JSON versi {SCHEMA_VERSION} berisi kantong, transaksi, dan preset.
        </p>
      </div>

      <div className={`${kartu} space-y-3 p-4 sm:p-5`}>
        <h2 className="font-display text-xl font-bold">Data Tersimpan</h2>
        <p className="text-sm text-redup">
          {data.kantong.length} kantong · {data.transaksi.length} transaksi · {data.preset.length} preset
        </p>
        <button
          type="button"
          className={tombolBahaya}
          onClick={() => {
            setGalat(null);
            setStatus(null);
            setKonfirmasiReset(true);
          }}
        >
          Hapus Semua Data
        </button>
      </div>

      <div className={`${kartu} space-y-2 p-4 sm:p-5`}>
        <h2 className="font-display text-xl font-bold">Tentang Kantong</h2>
        <p className="text-sm text-redup">Versi 1.0.0. Berjalan 100% offline, tanpa akun dan tanpa sinkronisasi.</p>
      </div>

      <DialogKonfirmasi
        terbuka={konfirmasiImpor !== null}
        judul="Ganti semua data?"
        isi={
          konfirmasiImpor
            ? `Impor file "${konfirmasiImpor.nama}" akan mengganti seluruh data saat ini. Lanjutkan?`
            : ''
        }
        labelKonfirmasi="Ganti Data"
        sibuk={sibuk}
        onBatal={() => setKonfirmasiImpor(null)}
        onKonfirmasi={() => void impor()}
      />
      <DialogKonfirmasi
        terbuka={konfirmasiReset}
        judul="Hapus semua data?"
        isi="Semua kantong, transaksi, dan preset akan diganti ke contoh awal (Kebutuhan, Tabungan, Bebas). Tindakan ini tidak bisa dibatalkan."
        labelKonfirmasi="Hapus Semua Data"
        bahaya
        sibuk={sibuk}
        onBatal={() => setKonfirmasiReset(false)}
        onKonfirmasi={() => void reset()}
      />
    </section>
  );
}
