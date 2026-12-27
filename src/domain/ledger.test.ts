import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buatBarisTransaksi,
  cariSaldoNegatif,
  hitungSaldoSemua,
  saldoKantong,
  tanggalLokal,
  totalSaldo,
  validasiArsip,
  validasiHapusKantong,
  validasiPermintaan,
  validasiSisaSaldo,
} from './ledger.ts';
import type { Kantong, Preset, Transaksi } from './types.ts';

function kantong(id: string, nama: string, jenis: Kantong['jenis'] = 'anggaran', arsip = false): Kantong {
  return { id, nama, jenis, target: null, batas: null, warna: '#0F5132', arsip, dibuatPada: 1 };
}

function trx(
  id: string,
  kantongId: string,
  jenis: Transaksi['jenis'],
  jumlah: number,
  batchId: string | null = null,
): Transaksi {
  return { id, kantongId, jenis, jumlah, keterangan: '', tanggal: '2026-12-26', dibuatPada: 1, batchId };
}

const KEBUTUHAN = kantong('a', 'Kebutuhan');
const TABUNGAN = kantong('b', 'Tabungan', 'tabungan');
const BEBAS = kantong('c', 'Bebas');
const SEMUA = [KEBUTUHAN, TABUNGAN, BEBAS];

test('saldo diturunkan dari ledger: setor, bagi uang, transfer, pengeluaran', () => {
  const rows = [
    trx('1', 'a', 'setor', 500_000, 'batch-1'),
    trx('2', 'b', 'setor', 300_000, 'batch-1'),
    trx('3', 'c', 'setor', 200_000, 'batch-1'),
    trx('4', 'a', 'transferKeluar', 100_000, 'batch-2'),
    trx('5', 'b', 'transferMasuk', 100_000, 'batch-2'),
    trx('6', 'a', 'pengeluaran', 50_000),
  ];
  assert.deepEqual(hitungSaldoSemua(rows), { a: 350_000, b: 400_000, c: 200_000 });
  assert.equal(saldoKantong(rows, 'a'), 350_000);
  assert.equal(totalSaldo(rows), 950_000);
  assert.deepEqual(cariSaldoNegatif(rows), []);
});

test('transfer tidak mengubah total saldo', () => {
  const rows = [
    trx('1', 'a', 'setor', 500_000),
    trx('2', 'a', 'transferKeluar', 100_000, 't1'),
    trx('3', 'b', 'transferMasuk', 100_000, 't1'),
  ];
  assert.equal(totalSaldo(rows), 500_000);
  assert.equal(saldoKantong(rows, 'a'), 400_000);
  assert.equal(saldoKantong(rows, 'b'), 100_000);
});

test('validasiPermintaan memblokir saldo kurang dan transfer ke diri sendiri', () => {
  const rows = [trx('1', 'a', 'setor', 100_000)];
  assert.equal(validasiPermintaan({ jenis: 'tarik', kantongId: 'a', jumlah: 100_001 }, SEMUA, rows), 'Saldo tidak cukup. Saldo Kebutuhan tinggal Rp 100.000.');
  assert.equal(validasiPermintaan({ jenis: 'tarik', kantongId: 'a', jumlah: 100_000 }, SEMUA, rows), null);
  assert.equal(validasiPermintaan({ jenis: 'pengeluaran', kantongId: 'a', jumlah: 150_000 }, SEMUA, rows)?.startsWith('Saldo tidak cukup'), true);
  assert.equal(validasiPermintaan({ jenis: 'setor', kantongId: 'a', jumlah: 1 }, SEMUA, rows), null);
  assert.equal(validasiPermintaan({ jenis: 'transfer', kantongId: 'a', tujuanId: 'a', jumlah: 10_000 }, SEMUA, rows), 'Kantong tujuan harus berbeda dari kantong asal.');
  assert.equal(validasiPermintaan({ jenis: 'transfer', kantongId: 'a', tujuanId: 'zz', jumlah: 10_000 }, SEMUA, rows), 'Kantong tujuan tidak ditemukan.');
  assert.equal(validasiPermintaan({ jenis: 'transfer', kantongId: 'a', tujuanId: 'b', jumlah: 60_000 }, SEMUA, rows), null);
  assert.equal(validasiPermintaan({ jenis: 'setor', kantongId: 'a', jumlah: 0 }, SEMUA, rows), 'Jumlah tidak valid.');
  assert.equal(validasiPermintaan({ jenis: 'setor', kantongId: 'a', jumlah: 10_000_000_000_000 }, SEMUA, rows), 'Jumlah tidak valid.');
});

test('kantong arsip tidak bisa menerima transaksi baru', () => {
  const arsip = kantong('x', 'Lama', 'anggaran', true);
  assert.equal(validasiPermintaan({ jenis: 'setor', kantongId: 'x', jumlah: 1 }, [...SEMUA, arsip], []), 'Kantong "Lama" sudah diarsipkan.');
  assert.equal(validasiPermintaan({ jenis: 'transfer', kantongId: 'a', tujuanId: 'x', jumlah: 1 }, [...SEMUA, arsip], [trx('1', 'a', 'setor', 10)]), 'Kantong tujuan "Lama" sudah diarsipkan.');
});

test('buatBarisTransaksi: transfer menjadi dua baris dengan batchId sama', () => {
  let urutan = 0;
  const buatId = () => `id-${++urutan}`;
  const rows = buatBarisTransaksi(
    { jenis: 'transfer', kantongId: 'a', tujuanId: 'b', jumlah: 100_000, keterangan: '  pindah  ' },
    { tanggal: '2026-12-26', dibuatPada: 123, buatId },
  );
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map((r) => [r.kantongId, r.jenis, r.jumlah, r.batchId]), [
    ['a', 'transferKeluar', 100_000, 'id-1'],
    ['b', 'transferMasuk', 100_000, 'id-1'],
  ]);
  assert.equal(rows[0].keterangan, 'pindah');
  assert.equal(rows[0].dibuatPada, 123);
  const satu = buatBarisTransaksi({ jenis: 'setor', kantongId: 'a', jumlah: 1 }, { tanggal: '2026-12-26', dibuatPada: 1, buatId });
  assert.equal(satu.length, 1);
  assert.equal(satu[0].batchId, null);
  assert.equal(satu[0].jenis, 'setor');
});

test('arsip kantong diblokir selama saldo lebih dari nol', () => {
  const rows = [trx('1', 'a', 'setor', 500)];
  assert.equal(validasiArsip(KEBUTUHAN, rows), 'Saldo kantong masih Rp 500. Pindahkan dulu sebelum diarsipkan.');
  assert.equal(validasiArsip(KEBUTUHAN, []), null);
  assert.equal(validasiArsip({ ...KEBUTUHAN, arsip: true }, rows), null);
});

test('hapus kantong hanya untuk kantong yang belum pernah dipakai dan tidak ada di preset', () => {
  const preset: Preset = { id: 'p', nama: '50/30/20', daftar: [{ kantongId: 'a', persen: 100 }], isDefault: true, dibuatPada: 1 };
  assert.equal(validasiHapusKantong(KEBUTUHAN, [trx('1', 'a', 'setor', 10)], []), 'Kantong yang sudah punya transaksi hanya bisa diarsipkan.');
  assert.equal(validasiHapusKantong(KEBUTUHAN, [], [preset]), 'Kantong masih dipakai di preset "50/30/20". Ubah preset dulu.');
  assert.equal(validasiHapusKantong(KEBUTUHAN, [], []), null);
});

test('hapus transaksi ditolak jika membuat saldo kantong negatif', () => {
  const rows = [
    trx('setor', 'a', 'setor', 100_000, 'bagi'),
    trx('pakai', 'a', 'pengeluaran', 80_000),
    trx('sisa', 'a', 'setor', 30_000),
  ];
  // Menghapus setoran batch 'bagi' membuat saldo a = -50.000
  const setelahHapusBatch = rows.filter((r) => r.batchId !== 'bagi');
  assert.equal(validasiSisaSaldo(setelahHapusBatch, ['a'], SEMUA), 'Saldo kantong "Kebutuhan" tidak cukup untuk menghapus transaksi.');
  // Menghapus pengeluaran selalu aman
  const setelahHapusPengeluaran = rows.filter((r) => r.id !== 'pakai');
  assert.equal(validasiSisaSaldo(setelahHapusPengeluaran, ['a'], SEMUA), null);
});

test('tanggalLokal memakai tanggal setempat', () => {
  assert.equal(tanggalLokal(new Date(2026, 11, 26, 23, 59)), '2026-12-26');
  assert.equal(tanggalLokal(new Date(2026, 0, 1, 0, 0)), '2026-01-01');
});
