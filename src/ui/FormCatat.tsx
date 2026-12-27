import { useId, useState, type FormEvent } from 'react';
import { catatTransaksi } from '../data/db.ts';
import { evaluateAdvisor } from '../domain/advisor.ts';
import type { PermintaanTransaksi } from '../domain/ledger.ts';
import { parseRupiah } from '../domain/money.ts';
import type { Kantong, Transaksi } from '../domain/types.ts';
import { pesanGalat, type Jalankan } from '../state/useKantong.ts';
import { picuReaksiKana, putarSuaraKana } from './kanaAudio.ts';
import { JumlahInput } from './JumlahInput.tsx';
import { inputTeks, kelasGalat, labelField, labelRadio, tombolKedua, tombolUtama } from './gaya.ts';

type JenisForm = 'setor' | 'pengeluaran' | 'tarik' | 'transfer';

const LABEL_JENIS: Record<JenisForm, string> = {
  setor: 'Setor',
  pengeluaran: 'Pengeluaran',
  tarik: 'Tarik',
  transfer: 'Transfer',
};

interface Props {
  kantong: readonly Kantong[];
  transaksi: readonly Transaksi[];
  awalKantongId?: string;
  jalankan: Jalankan;
  onSukses?: (pesan: string) => void;
  onBatal?: () => void;
}

export function FormCatat({ kantong, transaksi, awalKantongId, jalankan, onSukses, onBatal }: Props) {
  const aktif = kantong.filter((k) => !k.arsip);
  const idAwal = aktif.find((k) => k.id === awalKantongId)?.id ?? aktif[0]?.id ?? '';
  const [kantongId, setKantongId] = useState(idAwal);
  const [jenis, setJenis] = useState<JenisForm>('setor');
  const [tujuanId, setTujuanId] = useState('');
  const [jumlah, setJumlah] = useState('');
  const [keterangan, setKeterangan] = useState('');
  const [galat, setGalat] = useState<string | null>(null);
  const [sibuk, setSibuk] = useState(false);
  const idDasar = useId();

  const sumber = aktif.find((k) => k.id === kantongId) ?? aktif[0];
  const opsiTujuan = aktif.filter((k) => k.id !== sumber?.id);
  const tujuan = opsiTujuan.find((k) => k.id === tujuanId) ?? opsiTujuan[0];
  const jenisTersedia: JenisForm[] =
    sumber?.jenis === 'anggaran' ? ['setor', 'pengeluaran', 'tarik', 'transfer'] : ['setor', 'tarik', 'transfer'];
  const jenisAktif: JenisForm = jenisTersedia.includes(jenis) ? jenis : 'setor';

  if (!sumber) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-redup">Belum ada kantong aktif. Tambah kantong dulu di tab Kantong.</p>
        {onBatal && (
          <button type="button" className={tombolKedua} onClick={onBatal}>
            Tutup
          </button>
        )}
      </div>
    );
  }

  function gantiKantong(id: string) {
    setKantongId(id);
    setGalat(null);
    const baru = aktif.find((k) => k.id === id);
    if (jenis === 'pengeluaran' && baru?.jenis !== 'anggaran') setJenis('setor');
  }

  async function kirim(e: FormEvent) {
    e.preventDefault();
    setGalat(null);
    if (!sumber) return;
    const nilai = parseRupiah(jumlah);
    if (nilai === null) {
      setGalat(jumlah ? 'Jumlah tidak valid. Maksimal 13 digit.' : 'Jumlah wajib diisi.');
      return;
    }
    if (jenisAktif === 'transfer' && !tujuan) {
      setGalat('Butuh minimal dua kantong aktif untuk transfer.');
      return;
    }
    const ket = keterangan.trim();
    const permintaan: PermintaanTransaksi =
      jenisAktif === 'transfer'
        ? { jenis: 'transfer', kantongId: sumber.id, tujuanId: tujuan?.id ?? '', jumlah: nilai, keterangan: ket }
        : { jenis: jenisAktif, kantongId: sumber.id, jumlah: nilai, keterangan: ket };
    try {
      setSibuk(true);
      const baris = await jalankan(() => catatTransaksi(permintaan));
      if (jenisAktif === 'pengeluaran') {
        const sesudah = evaluateAdvisor(kantong, [...transaksi, ...baris], Date.now());
        if (sesudah.mood === 'tegas' || sesudah.mood === 'khawatir') putarSuaraKana(sesudah.audioId);
      } else if (jenisAktif === 'transfer') {
        picuReaksiKana('transfer_sukses');
      }
      setJumlah('');
      setKeterangan('');
      onSukses?.('Tersimpan.');
    } catch (galatSimpan) {
      setGalat(pesanGalat(galatSimpan));
    } finally {
      setSibuk(false);
    }
  }

  return (
    <form onSubmit={kirim} className="space-y-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${idDasar}-kantong`} className={labelField}>
            Kantong
          </label>
          <select
            id={`${idDasar}-kantong`}
            value={sumber.id}
            onChange={(e) => gantiKantong(e.target.value)}
            className={inputTeks}
            disabled={sibuk}
          >
            {aktif.map((k) => (
              <option key={k.id} value={k.id}>
                {k.nama}
              </option>
            ))}
          </select>
        </div>
        <fieldset>
          <legend className={labelField}>Jenis</legend>
          <div className="flex flex-wrap gap-2">
            {jenisTersedia.map((j) => (
              <label key={j} className={labelRadio}>
                <input
                  type="radio"
                  name={`${idDasar}-jenis`}
                  value={j}
                  checked={jenisAktif === j}
                  onChange={() => {
                    setJenis(j);
                    setGalat(null);
                  }}
                  className="h-4 w-4 accent-utama"
                />
                {LABEL_JENIS[j]}
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      {jenisAktif === 'transfer' && (
        <div>
          <label htmlFor={`${idDasar}-tujuan`} className={labelField}>
            Ke kantong
          </label>
          <select
            id={`${idDasar}-tujuan`}
            value={tujuan?.id ?? ''}
            onChange={(e) => setTujuanId(e.target.value)}
            className={inputTeks}
            disabled={sibuk || !tujuan}
          >
            {opsiTujuan.map((k) => (
              <option key={k.id} value={k.id}>
                {k.nama}
              </option>
            ))}
          </select>
          {!tujuan && <p className="mt-1.5 text-sm text-redup">Butuh minimal dua kantong aktif untuk transfer.</p>}
        </div>
      )}

      <JumlahInput
        label="Jumlah"
        nilai={jumlah}
        onUbah={(digit) => {
          setJumlah(digit);
          setGalat(null);
        }}
        disabled={sibuk}
      />

      <div>
        <label htmlFor={`${idDasar}-ket`} className={labelField}>
          Keterangan (opsional)
        </label>
        <input
          id={`${idDasar}-ket`}
          type="text"
          value={keterangan}
          onChange={(e) => setKeterangan(e.target.value)}
          maxLength={80}
          className={inputTeks}
          placeholder="Contoh: makan siang"
          disabled={sibuk}
        />
      </div>

      {galat && (
        <p role="alert" className={kelasGalat}>
          {galat}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <button type="submit" className={tombolUtama} disabled={sibuk}>
          {sibuk ? 'Menyimpan...' : 'Simpan Transaksi'}
        </button>
        {onBatal && (
          <button type="button" className={tombolKedua} onClick={onBatal} disabled={sibuk}>
            Batal
          </button>
        )}
      </div>
    </form>
  );
}
