import { useState, type FormEvent } from 'react';
import { hapusPreset, simpanPreset, type DataKantong } from '../data/db.ts';
import { validasiPresetDaftar } from '../domain/split.ts';
import type { Preset, PresetItem } from '../domain/types.ts';
import { pesanGalat, type Jalankan } from '../state/useKantong.ts';
import { DialogKonfirmasi } from './DialogKonfirmasi.tsx';
import {
  inputTeks,
  kartu,
  kelasGalat,
  kelasInfo,
  kelasSukses,
  labelField,
  tombolHapusTeks,
  tombolKedua,
  tombolTeks,
  tombolUtama,
} from './gaya.ts';

interface Suntingan {
  id?: string;
  nama: string;
  persen: Record<string, string>;
  isDefault: boolean;
}

export function KelolaPreset({ data, jalankan }: { data: DataKantong; jalankan: Jalankan }) {
  const [sunting, setSunting] = useState<Suntingan | null>(null);
  const [galat, setGalat] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [hapus, setHapus] = useState<Preset | null>(null);
  const [sibuk, setSibuk] = useState(false);

  const aktif = data.kantong.filter((k) => !k.arsip);
  const peta = new Map(data.kantong.map((k) => [k.id, k]));

  function mulaiBaru() {
    setGalat(null);
    setStatus(null);
    setSunting({ nama: '', persen: {}, isDefault: data.preset.length === 0 });
  }

  function mulaiUbah(preset: Preset) {
    setGalat(null);
    setStatus(null);
    // Kantong arsip/hilang tidak ditampilkan di editor, jadi jangan ikut dihitung di total persen.
    setSunting({
      id: preset.id,
      nama: preset.nama,
      persen: Object.fromEntries(
        preset.daftar
          .filter((item) => {
            const k = peta.get(item.kantongId);
            return k !== undefined && !k.arsip;
          })
          .map((item) => [item.kantongId, String(item.persen)]),
      ),
      isDefault: preset.isDefault,
    });
  }

  function ubahSertaan(kantongId: string, sertakan: boolean) {
    if (!sunting) return;
    const persen = { ...sunting.persen };
    if (sertakan) persen[kantongId] = persen[kantongId] ?? '';
    else delete persen[kantongId];
    setSunting({ ...sunting, persen });
  }

  function ubahPersen(kantongId: string, teks: string) {
    if (!sunting) return;
    setSunting({ ...sunting, persen: { ...sunting.persen, [kantongId]: teks.replace(/\D/g, '').slice(0, 3) } });
  }

  async function simpan(e: FormEvent) {
    e.preventDefault();
    if (!sunting) return;
    setGalat(null);
    const daftar: PresetItem[] = aktif
      .filter((k) => sunting.persen[k.id] !== undefined)
      .map((k) => ({ kantongId: k.id, persen: Number(sunting.persen[k.id] || '0') }));
    const salah = validasiPresetDaftar(daftar);
    if (salah) {
      setGalat(salah);
      return;
    }
    try {
      setSibuk(true);
      await jalankan(() =>
        simpanPreset({ id: sunting.id, nama: sunting.nama, daftar, isDefault: sunting.isDefault }),
      );
      setSunting(null);
      setStatus('Preset tersimpan.');
    } catch (err) {
      setGalat(pesanGalat(err));
    } finally {
      setSibuk(false);
    }
  }

  async function jadikanDefault(preset: Preset) {
    setGalat(null);
    setStatus(null);
    try {
      setSibuk(true);
      await jalankan(() =>
        simpanPreset({ id: preset.id, nama: preset.nama, daftar: preset.daftar, isDefault: true }),
      );
      setStatus(`"${preset.nama}" dijadikan preset default.`);
    } catch (err) {
      setGalat(pesanGalat(err));
    } finally {
      setSibuk(false);
    }
  }

  async function konfirmasiHapus() {
    if (!hapus) return;
    setGalat(null);
    try {
      setSibuk(true);
      await jalankan(() => hapusPreset(hapus.id));
      setStatus(`Preset "${hapus.nama}" dihapus.`);
      setHapus(null);
    } catch (err) {
      setHapus(null);
      setGalat(pesanGalat(err));
    } finally {
      setSibuk(false);
    }
  }

  const totalPersen = sunting ? Object.values(sunting.persen).reduce((s, d) => s + (Number(d) || 0), 0) : 0;
  const kunciDefault =
    sunting !== null &&
    (data.preset.length === 0 ||
      (sunting.id !== undefined && data.preset.find((p) => p.id === sunting.id)?.isDefault === true));

  return (
    <div className={`${kartu} p-4 sm:p-5`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-lg font-bold">Kelola Preset</h3>
        {!sunting && (
          <button type="button" className={tombolKedua} onClick={mulaiBaru}>
            Preset Baru
          </button>
        )}
      </div>

      {sunting ? (
        <form onSubmit={simpan} className="mt-4 space-y-4" noValidate>
          <div>
            <label htmlFor="nama-preset" className={labelField}>
              Nama Preset
            </label>
            <input
              id="nama-preset"
              type="text"
              value={sunting.nama}
              onChange={(e) => setSunting({ ...sunting, nama: e.target.value })}
              maxLength={50}
              className={inputTeks}
              placeholder="Contoh: Pembagian 50/30/20"
              disabled={sibuk}
              autoFocus
            />
          </div>

          <fieldset>
            <legend className={labelField}>Kantong dan Persentase</legend>
            {aktif.length === 0 ? (
              <p className="text-sm text-redup">Belum ada kantong aktif. Tambah kantong dulu di tab Kantong.</p>
            ) : (
              <ul className="space-y-2">
                {aktif.map((k) => {
                  const ada = sunting.persen[k.id] !== undefined;
                  return (
                    <li key={k.id} className="flex items-center gap-3 rounded-xl border border-garis px-3 py-1.5">
                      <label className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-sm font-medium">
                        <input
                          type="checkbox"
                          checked={ada}
                          onChange={() => ubahSertaan(k.id, !ada)}
                          className="h-4 w-4 shrink-0 accent-utama"
                          disabled={sibuk}
                        />
                        <span className="truncate">{k.nama}</span>
                      </label>
                      <div className="flex shrink-0 items-center gap-1">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={sunting.persen[k.id] ?? ''}
                          disabled={!ada || sibuk}
                          onChange={(e) => ubahPersen(k.id, e.target.value)}
                          maxLength={3}
                          aria-label={`Persentase ${k.nama}`}
                          className="min-h-11 w-16 rounded-xl border border-garis bg-permukaan px-2 text-right text-base tabular-nums text-tinta disabled:opacity-50"
                        />
                        <span className="text-sm text-redup" aria-hidden="true">
                          %
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </fieldset>

          <p
            className={`text-sm font-semibold ${totalPersen === 100 ? 'text-utama' : 'text-bahaya'}`}
            aria-live="polite"
          >
            Total persentase: {totalPersen}%{totalPersen !== 100 ? ' (harus 100%)' : ''}
          </p>

          <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              checked={sunting.isDefault}
              onChange={(e) => setSunting({ ...sunting, isDefault: e.target.checked })}
              className="h-4 w-4 accent-utama"
              disabled={kunciDefault || sibuk}
            />
            Jadikan preset default
          </label>

          {galat && (
            <p role="alert" className={kelasGalat}>
              {galat}
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              className={tombolUtama}
              disabled={sibuk || totalPersen !== 100 || aktif.length === 0}
            >
              {sibuk ? 'Menyimpan...' : 'Simpan Preset'}
            </button>
            <button
              type="button"
              className={tombolKedua}
              onClick={() => {
                setSunting(null);
                setGalat(null);
              }}
              disabled={sibuk}
            >
              Batal
            </button>
          </div>
        </form>
      ) : (
        <>
          {galat && (
            <p role="alert" className={`${kelasGalat} mt-3`}>
              {galat}
            </p>
          )}
          {status && (
            <p role="status" className={`${kelasSukses} mt-3`}>
              {status}
            </p>
          )}
          <ul className="mt-4 space-y-3">
            {data.preset.length === 0 && (
              <li className={kelasInfo}>Belum ada preset. Buat preset pertama dengan tombol &quot;Preset Baru&quot;.</li>
            )}
            {data.preset.map((preset) => (
              <li key={preset.id} className="rounded-xl border border-garis p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold text-tinta">{preset.nama}</p>
                  {preset.isDefault && (
                    <span className="rounded-md bg-utama/10 px-2 py-0.5 text-xs font-semibold text-utama">Default</span>
                  )}
                </div>
                <p className="mt-1 break-words text-sm text-redup">
                  {preset.daftar
                    .map((item) => `${peta.get(item.kantongId)?.nama ?? 'Kantong tidak ditemukan'} ${item.persen}%`)
                    .join(' · ')}
                </p>
                {preset.daftar.some((item) => {
                  const k = peta.get(item.kantongId);
                  return !k || k.arsip;
                }) && (
                  <p className="mt-1 text-sm text-rempah">
                    Ada kantong yang diarsipkan atau tidak ditemukan. Ubah preset untuk memetakan ulang.
                  </p>
                )}
                <div className="mt-2 flex flex-wrap items-center gap-1">
                  <button type="button" className={tombolTeks} onClick={() => mulaiUbah(preset)} disabled={sibuk}>
                    Ubah
                  </button>
                  {!preset.isDefault && (
                    <button
                      type="button"
                      className={tombolTeks}
                      onClick={() => void jadikanDefault(preset)}
                      disabled={sibuk}
                    >
                      Jadikan Default
                    </button>
                  )}
                  {data.preset.length > 1 ? (
                    <button
                      type="button"
                      className={tombolHapusTeks}
                      onClick={() => {
                        setGalat(null);
                        setStatus(null);
                        setHapus(preset);
                      }}
                      disabled={sibuk}
                    >
                      Hapus
                    </button>
                  ) : (
                    <span className="px-2.5 py-2 text-xs text-redup">Preset terakhir tidak bisa dihapus.</span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      <DialogKonfirmasi
        terbuka={hapus !== null}
        judul="Hapus preset?"
        isi={hapus ? `Preset "${hapus.nama}" akan dihapus.` : ''}
        labelKonfirmasi="Hapus"
        bahaya
        sibuk={sibuk}
        onBatal={() => setHapus(null)}
        onKonfirmasi={() => void konfirmasiHapus()}
      />
    </div>
  );
}
