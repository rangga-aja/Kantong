import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buatBackup, SCHEMA_VERSION, validasiBackup } from './backup.ts';
import type { Kantong, Preset, Transaksi } from './types.ts';

const KANTONG: Kantong[] = [
  { id: 'a', nama: 'Kebutuhan', jenis: 'anggaran', target: null, batas: null, warna: '#8A4B08', arsip: false, dibuatPada: 10 },
  { id: 'b', nama: 'Tabungan', jenis: 'tabungan', target: 1_000_000, batas: null, warna: '#0F5132', arsip: false, dibuatPada: 11 },
];

const TRANSAKSI: Transaksi[] = [
  { id: 't1', kantongId: 'a', jenis: 'setor', jumlah: 500_000, keterangan: 'Bagi Uang', tanggal: '2026-12-26', dibuatPada: 100, batchId: 'batch-1' },
  { id: 't2', kantongId: 'b', jenis: 'setor', jumlah: 300_000, keterangan: 'Bagi Uang', tanggal: '2026-12-26', dibuatPada: 100, batchId: 'batch-1' },
  { id: 't3', kantongId: 'a', jenis: 'transferKeluar', jumlah: 100_000, keterangan: '', tanggal: '2026-12-26', dibuatPada: 101, batchId: 'batch-2' },
  { id: 't4', kantongId: 'b', jenis: 'transferMasuk', jumlah: 100_000, keterangan: '', tanggal: '2026-12-26', dibuatPada: 101, batchId: 'batch-2' },
  { id: 't5', kantongId: 'a', jenis: 'pengeluaran', jumlah: 50_000, keterangan: 'Makan', tanggal: '2026-12-26', dibuatPada: 102, batchId: null },
];

const PRESET: Preset[] = [
  {
    id: 'p1',
    nama: 'Pembagian 50/30/20',
    daftar: [
      { kantongId: 'a', persen: 50 },
      { kantongId: 'b', persen: 50 },
    ],
    isDefault: true,
    dibuatPada: 10,
  },
];

function salinan(): Record<string, unknown> {
  return JSON.parse(JSON.stringify(buatBackup(KANTONG, TRANSAKSI, PRESET, '2026-12-26T10:00:00.000Z'))) as Record<string, unknown>;
}

test('ekspor berisi schemaVersion, kantong, transaksi, preset dan lolos validasi setelah bolak-balik JSON', () => {
  const backup = buatBackup(KANTONG, TRANSAKSI, PRESET);
  assert.equal(backup.schemaVersion, SCHEMA_VERSION);
  assert.deepEqual(Object.keys(backup).sort(), ['dieksporPada', 'kantong', 'preset', 'schemaVersion', 'transaksi']);
  const hasil = validasiBackup(JSON.parse(JSON.stringify(backup)));
  assert.equal(hasil.ok, true);
  if (hasil.ok) {
    assert.deepEqual(hasil.backup.kantong, KANTONG);
    assert.deepEqual(hasil.backup.transaksi, TRANSAKSI);
    assert.deepEqual(hasil.backup.preset, PRESET);
  }
});

test('menolak schemaVersion salah dan struktur dasar yang hilang', () => {
  const versi = salinan();
  versi.schemaVersion = 2;
  assert.deepEqual(validasiBackup(versi), { ok: false, error: 'File tidak valid: versi data tidak didukung.' });

  assert.equal(validasiBackup(null).ok, false);
  assert.equal(validasiBackup([]).ok, false);
  const tanpaPreset = salinan();
  delete tanpaPreset.preset;
  assert.deepEqual(validasiBackup(tanpaPreset), { ok: false, error: 'File tidak valid: kantong, transaksi, dan preset harus berupa daftar.' });
  const tanpaTanggal = salinan();
  delete tanpaTanggal.dieksporPada;
  assert.deepEqual(validasiBackup(tanpaTanggal), { ok: false, error: 'File tidak valid: tanggal ekspor tidak ada.' });
});

test('menolak saldo negatif hasil turunan ledger', () => {
  const data = salinan();
  (data.transaksi as Transaksi[]).push({
    id: 't6', kantongId: 'b', jenis: 'tarik', jumlah: 450_000, keterangan: '', tanggal: '2026-12-27', dibuatPada: 103, batchId: null,
  });
  const hasil = validasiBackup(data);
  assert.equal(hasil.ok, false);
  if (!hasil.ok) assert.equal(hasil.error, 'Data tidak valid: saldo kantong "Tabungan" akan negatif (-Rp 50.000).');
});

test('menolak transaksi yang merujuk kantong tidak ada, id ganda, dan field rusak', () => {
  const yatim = salinan();
  (yatim.transaksi as Transaksi[])[0].kantongId = 'hilang';
  assert.deepEqual(validasiBackup(yatim), { ok: false, error: 'Data tidak valid: transaksi ke-1 merujuk kantong yang tidak ada.' });

  const ganda = salinan();
  (ganda.transaksi as Transaksi[])[1].id = 't1';
  assert.equal(validasiBackup(ganda).ok, false);

  for (const rusak of [
    { jumlah: 1.5 },
    { jumlah: 0 },
    { jumlah: 10_000_000_000_000 },
    { tanggal: '2026-02-31' },
    { batchId: 12 },
    { jenis: 'hibah' },
    { keterangan: null },
  ]) {
    const data = salinan();
    Object.assign((data.transaksi as Transaksi[])[4], rusak);
    const hasil = validasiBackup(data);
    assert.equal(hasil.ok, false, JSON.stringify(rusak));
  }

  for (const rusak of [{ nama: '   ' }, { jenis: 'lain' }, { target: 0 }, { batas: 1.5 }, { arsip: 'tidak' }, { id: '' }]) {
    const data = salinan();
    Object.assign((data.kantong as Kantong[])[0], rusak);
    assert.equal(validasiBackup(data).ok, false, JSON.stringify(rusak));
  }
});

test('menolak preset rusak: persen tidak 100, rujukan hilang, dua default, isDefault bukan boolean', () => {
  const persen = salinan();
  (persen.preset as Preset[])[0].daftar = [{ kantongId: 'a', persen: 40 }, { kantongId: 'b', persen: 50 }];
  assert.deepEqual(validasiBackup(persen), { ok: false, error: 'Data tidak valid: preset ke-1: Total persentase harus 100%.' });

  const rujukan = salinan();
  (rujukan.preset as Preset[])[0].daftar[1].kantongId = 'hilang';
  assert.deepEqual(validasiBackup(rujukan), { ok: false, error: 'Data tidak valid: preset ke-1 merujuk kantong yang tidak ada.' });

  const duaDefault = salinan();
  (duaDefault.preset as Preset[]).push({ ...(duaDefault.preset as Preset[])[0], id: 'p2' });
  assert.deepEqual(validasiBackup(duaDefault), { ok: false, error: 'Data tidak valid: hanya boleh ada satu preset default.' });

  const tanpaFlag = salinan();
  delete ((tanpaFlag.preset as Preset[])[0] as unknown as Record<string, unknown>).isDefault;
  assert.equal(validasiBackup(tanpaFlag).ok, false);
});
