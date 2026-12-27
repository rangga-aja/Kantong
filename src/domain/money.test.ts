import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  digitRupiah,
  formatAngka,
  formatInputRupiah,
  formatRupiah,
  isValidJumlah,
  MAKS_RUPIAH,
  parseRupiah,
} from './money.ts';

test('formatRupiah memakai format IDR tanpa desimal', () => {
  assert.equal(formatRupiah(1_250_000), 'Rp 1.250.000');
  assert.equal(formatRupiah(1), 'Rp 1');
  assert.equal(formatAngka(1_000_000), '1.000.000');
});

test('digitRupiah membuang non-digit, nol di depan, dan membatasi 13 digit', () => {
  assert.equal(digitRupiah('Rp 1.000.000'), '1000000');
  assert.equal(digitRupiah('00012'), '12');
  assert.equal(digitRupiah('0'), '');
  assert.equal(digitRupiah('12345678901234'), '1234567890123');
});

test('formatInputRupiah menampilkan pemisah ribuan langsung saat mengetik', () => {
  assert.equal(formatInputRupiah('1000000'), '1.000.000');
  assert.equal(formatInputRupiah('1.0.0.0'), '1.000');
  assert.equal(formatInputRupiah(''), '');
});

test('parseRupiah menolak nol, kosong, dan lebih dari 13 digit', () => {
  assert.equal(parseRupiah('Rp 1.250.000'), 1_250_000);
  assert.equal(parseRupiah('9999999999999'), MAKS_RUPIAH);
  assert.equal(parseRupiah('0'), null);
  assert.equal(parseRupiah(''), null);
  assert.equal(parseRupiah('10000000000000'), null);
});

test('isValidJumlah hanya menerima bilangan bulat 1 sampai 13 digit', () => {
  assert.equal(isValidJumlah(1), true);
  assert.equal(isValidJumlah(MAKS_RUPIAH), true);
  assert.equal(isValidJumlah(MAKS_RUPIAH + 1), false);
  assert.equal(isValidJumlah(0), false);
  assert.equal(isValidJumlah(-5), false);
  assert.equal(isValidJumlah(1.5), false);
  assert.equal(isValidJumlah(Number.NaN), false);
  assert.equal(isValidJumlah('5000'), false);
});
