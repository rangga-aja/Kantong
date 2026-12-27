import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAKS_RUPIAH } from './money.ts';
import {
  alokasiPositif,
  bagiPreset,
  sisaManual,
  validasiAlokasi,
  validasiPresetDaftar,
} from './split.ts';
import type { PresetItem } from './types.ts';

const DAFTAR: PresetItem[] = [
  { kantongId: 'kebutuhan', persen: 50 },
  { kantongId: 'tabungan', persen: 30 },
  { kantongId: 'bebas', persen: 20 },
];

test('preset 50/30/20 membagi Rp1.000.000 tanpa selisih', () => {
  const hasil = bagiPreset(1_000_000, DAFTAR);
  assert.deepEqual(hasil, [
    { kantongId: 'kebutuhan', jumlah: 500_000 },
    { kantongId: 'tabungan', jumlah: 300_000 },
    { kantongId: 'bebas', jumlah: 200_000 },
  ]);
  assert.equal(hasil.reduce((s, a) => s + a.jumlah, 0), 1_000_000);
});

test('preset 50/30/20 membagi Rp100.001: sisa pembulatan ke kantong pertama', () => {
  const hasil = bagiPreset(100_001, DAFTAR);
  assert.deepEqual(hasil, [
    { kantongId: 'kebutuhan', jumlah: 50_001 },
    { kantongId: 'tabungan', jumlah: 30_000 },
    { kantongId: 'bebas', jumlah: 20_000 },
  ]);
  assert.equal(hasil.reduce((s, a) => s + a.jumlah, 0), 100_001);
});

test('nominal kecil: kantong bersaham 0 dilewati, minimal satu kantong menerima dan jumlah tetap sama', () => {
  assert.deepEqual(alokasiPositif(bagiPreset(1, DAFTAR)), [{ kantongId: 'kebutuhan', jumlah: 1 }]);
  assert.deepEqual(alokasiPositif(bagiPreset(2, DAFTAR)), [{ kantongId: 'kebutuhan', jumlah: 2 }]);
  assert.deepEqual(alokasiPositif(bagiPreset(3, DAFTAR)), [{ kantongId: 'kebutuhan', jumlah: 3 }]);
  assert.deepEqual(alokasiPositif(bagiPreset(4, DAFTAR)), [
    { kantongId: 'kebutuhan', jumlah: 3 },
    { kantongId: 'tabungan', jumlah: 1 },
  ]);
  assert.deepEqual(alokasiPositif(bagiPreset(5, DAFTAR)), [
    { kantongId: 'kebutuhan', jumlah: 3 },
    { kantongId: 'tabungan', jumlah: 1 },
    { kantongId: 'bebas', jumlah: 1 },
  ]);
});

test('tidak ada selisih pembulatan untuk banyak nominal dan preset tidak rata', () => {
  const preset: PresetItem[] = [
    { kantongId: 'a', persen: 33 },
    { kantongId: 'b', persen: 33 },
    { kantongId: 'c', persen: 34 },
  ];
  const nominal = [1, 2, 3, 7, 99, 100, 101, 999, 1_001, 12_345, 100_001, 777_777, 9_999_999];
  for (const total of nominal) {
    for (const daftar of [DAFTAR, preset]) {
      const hasil = bagiPreset(total, daftar);
      assert.equal(hasil.reduce((s, a) => s + a.jumlah, 0), total);
      assert.equal(hasil.every((a) => Number.isSafeInteger(a.jumlah) && a.jumlah >= 0), true);
      const positif = alokasiPositif(hasil);
      assert.equal(positif.length >= 1, true);
      assert.equal(positif.reduce((s, a) => s + a.jumlah, 0), total);
    }
  }
});

test('batas 13 digit tetap aman di integer JS', () => {
  const hasil = bagiPreset(MAKS_RUPIAH, DAFTAR);
  assert.equal(hasil.every((a) => Number.isSafeInteger(a.jumlah)), true);
  assert.deepEqual(hasil, [
    { kantongId: 'kebutuhan', jumlah: 5_000_000_000_001 },
    { kantongId: 'tabungan', jumlah: 2_999_999_999_999 },
    { kantongId: 'bebas', jumlah: 1_999_999_999_999 },
  ]);
  assert.equal(hasil.reduce((s, a) => s + a.jumlah, 0), MAKS_RUPIAH);
});

test('validasiPresetDaftar menuntut total tepat 100% dan persen 1..100', () => {
  assert.equal(validasiPresetDaftar(DAFTAR), null);
  assert.equal(validasiPresetDaftar([{ kantongId: 'a', persen: 50 }, { kantongId: 'b', persen: 40 }]), 'Total persentase harus 100%.');
  assert.equal(validasiPresetDaftar([{ kantongId: 'a', persen: 0 }, { kantongId: 'b', persen: 100 }]), 'Persentase tiap kantong harus bilangan bulat 1 sampai 100.');
  assert.equal(validasiPresetDaftar([{ kantongId: 'a', persen: 50.5 }, { kantongId: 'b', persen: 49.5 }]), 'Persentase tiap kantong harus bilangan bulat 1 sampai 100.');
  assert.equal(validasiPresetDaftar([{ kantongId: 'a', persen: 50 }, { kantongId: 'a', persen: 50 }]), 'Kantong yang sama tidak boleh dipilih dua kali.');
  assert.equal(validasiPresetDaftar([]), 'Preset harus berisi 1 sampai 100 kantong.');
});

test('mode nominal manual: sisa dan validasi', () => {
  const total = 1_000_000;
  assert.equal(sisaManual(total, [{ kantongId: 'a', jumlah: 600_000 }, { kantongId: 'b', jumlah: 300_000 }]), 100_000);
  assert.equal(validasiAlokasi(total, [{ kantongId: 'a', jumlah: 600_000 }, { kantongId: 'b', jumlah: 300_000 }]), 'Sisa belum dialokasikan: Rp 100.000.');
  assert.equal(validasiAlokasi(total, [{ kantongId: 'a', jumlah: 700_000 }, { kantongId: 'b', jumlah: 400_000 }]), 'Melebihi total: Rp 100.000.');
  assert.equal(validasiAlokasi(total, [{ kantongId: 'a', jumlah: 600_000 }, { kantongId: 'b', jumlah: 400_000 }]), null);
  assert.equal(validasiAlokasi(total, [{ kantongId: 'a', jumlah: 0 }, { kantongId: 'b', jumlah: 0 }]), 'Sisa belum dialokasikan: Rp 1.000.000.');
  assert.equal(validasiAlokasi(0, [{ kantongId: 'a', jumlah: 0 }]), 'Jumlah uang masuk tidak valid.');
  assert.equal(validasiAlokasi(total, [{ kantongId: 'a', jumlah: 1.5 }]), 'Nominal tiap kantong harus bilangan bulat rupiah.');
  assert.equal(validasiAlokasi(total, [{ kantongId: 'a', jumlah: -1 }]), 'Nominal tiap kantong harus bilangan bulat rupiah.');
  assert.equal(validasiAlokasi(total, [{ kantongId: 'a', jumlah: 1_000_000 }, { kantongId: 'a', jumlah: 0 }]), 'Kantong yang sama tidak boleh dipilih dua kali.');
});
