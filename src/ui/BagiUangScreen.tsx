import { useId, useState, type FormEvent } from 'react';
import { bagikanUang, type DataKantong } from '../data/db.ts';
import { pilihAudioSetelahBagi } from '../domain/advisor.ts';
import { formatRupiah, parseRupiah } from '../domain/money.ts';
import { bagiPreset, sisaManual, validasiAlokasi, type Alokasi } from '../domain/split.ts';
import { pesanGalat, type Jalankan } from '../state/useKantong.ts';
import { picuReaksiKana } from './kanaAudio.ts';
import { JumlahInput } from './JumlahInput.tsx';
import { KelolaPreset } from './KelolaPreset.tsx';
import {
  inputTeks,
  kartu,
  kelasGalat,
  kelasInfo,
  kelasSukses,
  labelField,
  labelRadio,
  tombolKedua,
  tombolUtama,
} from './gaya.ts';

type Mode = 'preset' | 'manual';

export function BagiUangScreen({ data, jalankan }: { data: DataKantong; jalankan: Jalankan }) {
  const [totalDigit, setTotalDigit] = useState('');
  const [mode, setMode] = useState<Mode>('preset');
  const [presetId, setPresetId] = useState('');
  const [manual, setManual] = useState<Record<string, string>>({});
  const [kelola, setKelola] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [sibuk, setSibuk] = useState(false);
  const idDasar = useId();

  const aktif = data.kantong.filter((k) => !k.arsip);
  const peta = new Map(data.kantong.map((k) => [k.id, k]));
  const total = parseRupiah(totalDigit);
  const presetAktif =
    data.preset.find((p) => p.id === presetId) ?? data.preset.find((p) => p.isDefault) ?? data.preset[0];
  const idPreset = presetAktif?.id ?? '';

  let pratinjau: Alokasi[] = [];
  let masalahPreset: string | null = null;
  if (mode === 'preset') {
    if (!presetAktif) {
      masalahPreset = 'Belum ada preset. Buat preset lewat Kelola Preset.';
    } else if (total !== null) {
      try {
        pratinjau = bagiPreset(total, presetAktif.daftar);
      } catch (err) {
        masalahPreset = pesanGalat(err);
      }
      for (const item of pratinjau) {
        if (item.jumlah <= 0) continue;
        const k = peta.get(item.kantongId);
        if (!k) {
          masalahPreset = 'Preset merujuk kantong yang sudah tidak ada. Ubah preset dulu.';
          break;
        }
        if (k.arsip) {
          masalahPreset = `Kantong "${k.nama}" sudah diarsipkan. Ubah preset dulu.`;
          break;
        }
      }
    }
  }

  const nominalManual: Alokasi[] = aktif.map((k) => ({
    kantongId: k.id,
    jumlah: parseRupiah(manual[k.id] ?? '') ?? 0,
  }));
  const sisa = total !== null ? sisaManual(total, nominalManual) : null;
  const manualPas = total !== null && sisa === 0;
  const bisaBagikan =
    mode === 'preset'
      ? total !== null && presetAktif !== undefined && masalahPreset === null && pratinjau.some((a) => a.jumlah > 0)
      : manualPas;

  async function bagikan(e: FormEvent) {
    e.preventDefault();
    setGalat(null);
    setStatus(null);
    if (total === null) {
      setGalat('Jumlah uang masuk wajib diisi. Minimal Rp 1.');
      return;
    }
    let alokasi: Alokasi[];
    if (mode === 'preset') {
      if (!presetAktif) {
        setGalat('Belum ada preset.');
        return;
      }
      try {
        alokasi = bagiPreset(total, presetAktif.daftar);
      } catch (err) {
        setGalat(pesanGalat(err));
        return;
      }
    } else {
      alokasi = nominalManual;
    }
    const salah = validasiAlokasi(total, alokasi);
    if (salah) {
      setGalat(salah);
      return;
    }
    try {
      setSibuk(true);
      const baris = await jalankan(() => bagikanUang({ total, alokasi, keterangan: 'Bagi Uang' }));
      picuReaksiKana(pilihAudioSetelahBagi(data.kantong, [...data.transaksi, ...baris], Date.now()));
      setTotalDigit('');
      setManual({});
      setStatus(
        `Uang berhasil dibagikan ke ${baris.length} kantong, total ${formatRupiah(baris.reduce((s, b) => s + b.jumlah, 0))}.`,
      );
    } catch (err) {
      setGalat(pesanGalat(err));
    } finally {
      setSibuk(false);
    }
  }

  return (
    <section className="mx-auto max-w-2xl space-y-5">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight">Bagi Uang</h1>
        <p className="mt-1 text-sm text-redup">Pemasukan masuk ke beberapa kantong sekaligus, tanpa selisih.</p>
      </div>

      <form onSubmit={bagikan} className={`${kartu} space-y-4 p-4 sm:p-5`} noValidate>
        <JumlahInput
          label="Jumlah Uang Masuk"
          nilai={totalDigit}
          onUbah={(digit) => {
            setTotalDigit(digit);
            setGalat(null);
            setStatus(null);
          }}
          autoFocus
          disabled={sibuk}
        />

        <fieldset>
          <legend className={labelField}>Cara membagi</legend>
          <div className="grid grid-cols-2 gap-2">
            {(['preset', 'manual'] as const).map((m) => (
              <label key={m} className={labelRadio}>
                <input
                  type="radio"
                  name={`${idDasar}-mode`}
                  checked={mode === m}
                  onChange={() => {
                    setMode(m);
                    setGalat(null);
                    setStatus(null);
                  }}
                  className="h-4 w-4 accent-utama"
                />
                {m === 'preset' ? 'Preset Persentase' : 'Nominal Manual'}
              </label>
            ))}
          </div>
        </fieldset>

        {mode === 'preset' ? (
          data.preset.length === 0 ? (
            <p className={kelasInfo}>Belum ada preset. Buka Kelola Preset untuk membuat preset pertama.</p>
          ) : (
            <>
              <div>
                <label htmlFor={`${idDasar}-preset`} className={labelField}>
                  Preset
                </label>
                <select
                  id={`${idDasar}-preset`}
                  value={idPreset}
                  onChange={(e) => {
                    setPresetId(e.target.value);
                    setGalat(null);
                    setStatus(null);
                  }}
                  className={inputTeks}
                  disabled={sibuk}
                >
                  {data.preset.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nama}
                      {p.isDefault ? ' (default)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              {presetAktif && (
                <div>
                  <h2 className="mb-2 text-sm font-semibold text-tinta">Pratinjau Pembagian</h2>
                  {total === null ? (
                    <p className="text-sm text-redup">Isi jumlah uang masuk untuk melihat pembagian tiap kantong.</p>
                  ) : (
                    <>
                      <ul className="divide-y divide-garis overflow-hidden rounded-xl border border-garis">
                        {pratinjau.map((a, i) => {
                          const k = peta.get(a.kantongId);
                          const persen = presetAktif.daftar[i]?.persen;
                          const catatan = [
                            persen !== undefined ? `${persen}%` : '',
                            i === 0 && a.jumlah > 0 && pratinjau.length > 0 ? 'termasuk sisa pembulatan' : '',
                            a.jumlah === 0 ? 'dilewati' : '',
                            k?.arsip ? 'diarsipkan' : '',
                          ]
                            .filter(Boolean)
                            .join(' · ');
                          return (
                            <li key={`${a.kantongId}-${i}`} className="flex items-center justify-between gap-3 px-3 py-2.5">
                              <span className="min-w-0">
                                <span className="block truncate text-sm font-semibold text-tinta">
                                  {k?.nama ?? 'Kantong tidak ditemukan'}
                                </span>
                                <span className="block text-xs text-redup">{catatan}</span>
                              </span>
                              <span
                                className={`shrink-0 text-right text-sm font-semibold tabular-nums ${
                                  a.jumlah === 0 ? 'text-redup' : 'text-tinta'
                                }`}
                              >
                                {formatRupiah(a.jumlah)}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                      <p className="mt-2 text-sm text-redup">
                        Total:{' '}
                        <span className="font-semibold tabular-nums text-tinta">
                          {formatRupiah(pratinjau.reduce((s, a) => s + a.jumlah, 0))}
                        </span>
                      </p>
                    </>
                  )}
                </div>
              )}
              {masalahPreset && (
                <p role="alert" className={kelasGalat}>
                  {masalahPreset}
                </p>
              )}
            </>
          )
        ) : (
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-tinta">Nominal per Kantong</h2>
            {aktif.length === 0 ? (
              <p className="text-sm text-redup">Belum ada kantong aktif. Tambah kantong dulu di tab Kantong.</p>
            ) : (
              aktif.map((k) => (
                <JumlahInput
                  key={k.id}
                  label={k.nama}
                  nilai={manual[k.id] ?? ''}
                  onUbah={(digit) => {
                    setManual((m) => ({ ...m, [k.id]: digit }));
                    setGalat(null);
                    setStatus(null);
                  }}
                  disabled={sibuk}
                />
              ))
            )}
            {total !== null && sisa !== null && (
              sisa > 0 ? (
                <p role="status" className={kelasInfo}>
                  Sisa belum dialokasikan: {formatRupiah(sisa)}
                </p>
              ) : sisa < 0 ? (
                <p role="status" className={kelasGalat}>
                  Melebihi total: {formatRupiah(-sisa)}
                </p>
              ) : (
                <p role="status" className={kelasSukses}>
                  Pas: seluruh uang sudah dialokasikan.
                </p>
              )
            )}
          </div>
        )}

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
          <button type="submit" className={tombolUtama} disabled={sibuk || !bisaBagikan}>
            {sibuk ? 'Membagikan...' : 'Bagikan'}
          </button>
          <button
            type="button"
            className={tombolKedua}
            onClick={() => setKelola((v) => !v)}
            aria-expanded={kelola}
          >
            {kelola ? 'Tutup Kelola Preset' : 'Kelola Preset'}
          </button>
        </div>
      </form>

      {kelola && <KelolaPreset data={data} jalankan={jalankan} />}
    </section>
  );
}
