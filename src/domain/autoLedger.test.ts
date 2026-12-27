import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  catatSeen,
  defaultConfigAuto,
  kunciDedupNotif,
  normalisasiConfigAuto,
  prosesBatchNotifikasi,
  sudahDiproses,
  type ConfigAutoNotif,
  type DepsProsesAuto,
  type ItemFallbackAuto,
  type SeenNotifEntry,
} from './autoLedger.ts';
import type { NotifikasiMentah } from './notifParser.ts';
import type { Preset } from './types.ts';

function buatNotif(override: Partial<NotifikasiMentah> = {}): NotifikasiMentah {
  return {
    id: 'n-1',
    packageName: 'com.bca',
    title: 'Pembayaran',
    text: 'Pembayaran QRIS sebesar Rp 50.000 berhasil.',
    postedAt: 1_700_000_000_000,
    ...override,
  };
}

function buatPresetDefault(): Preset {
  return {
    id: 'p-1',
    nama: '50/30/20',
    daftar: [
      { kantongId: 'k-kebutuhan', persen: 50 },
      { kantongId: 'k-tabungan', persen: 30 },
      { kantongId: 'k-bebas', persen: 20 },
    ],
    isDefault: true,
    dibuatPada: 1,
  };
}

function buatDepsMock(override: Partial<DepsProsesAuto> = {}): {
  deps: DepsProsesAuto;
  logTransaksi: unknown[];
  logBagi: unknown[];
} {
  const logTransaksi: unknown[] = [];
  const logBagi: unknown[] = [];
  let counter = 0;

  const deps: DepsProsesAuto = {
    seen: [],
    fallback: [],
    ambilSemua: async () => ({
      kantong: [],
      transaksi: [],
      preset: [buatPresetDefault()],
    }),
    catatTransaksi: async (masukan) => {
      logTransaksi.push(masukan);
    },
    bagikanUang: async (masukan) => {
      logBagi.push(masukan);
    },
    buatId: () => `fb-${++counter}`,
    sekarang: () => 1_700_000_000_500,
    ...override,
  };

  return { deps, logTransaksi, logBagi };
}

test('normalisasiConfigAuto membersihkan input korup dan memfilter package invalid', () => {
  assert.deepEqual(normalisasiConfigAuto(null), defaultConfigAuto());
  const hasil = normalisasiConfigAuto({
    aktif: true,
    allowedPackages: ['com.bca', 'com.bca', 'invalid-pkg', ' id.dana ', 123],
    kantongPengeluaranId: ' k-1 ',
    aksiPemasukan: 'setor_kantong',
    kantongPemasukanId: '',
  });
  assert.deepEqual(hasil, {
    aktif: true,
    allowedPackages: ['com.bca', 'id.dana'],
    kantongPengeluaranId: 'k-1',
    aksiPemasukan: 'setor_kantong',
    kantongPemasukanId: null,
    debugCaptureAll: false,
  });
  assert.equal(normalisasiConfigAuto({ debugCaptureAll: true }).debugCaptureAll, true);
});

test('kunciDedupNotif, sudahDiproses, dan catatSeen menjaga FIFO cap 200', () => {
  const n1 = buatNotif({ id: 'a', postedAt: 10_000 });
  const n2 = buatNotif({ id: 'b', postedAt: 20_000 });
  const n3 = buatNotif({ id: 'c', postedAt: 200_000 });
  assert.equal(kunciDedupNotif(n1), kunciDedupNotif(n2));

  let seen: SeenNotifEntry[] = [];
  seen = catatSeen(seen, n1);
  assert.equal(sudahDiproses(n1, seen), true);
  assert.equal(sudahDiproses(n2, seen, 60_000), true);
  assert.equal(sudahDiproses(n3, seen, 60_000), false);

  for (let i = 0; i < 205; i += 1) {
    seen = catatSeen(seen, buatNotif({ id: `id-${i}`, postedAt: 1000 + i }));
  }
  assert.equal(seen.length, 200);
  assert.equal(seen[0].id, 'id-5');
  assert.equal(seen[199].id, 'id-204');
});

test('prosesBatchNotifikasi tidak memproses saat toggle nonaktif kecuali abaikanToggle=true', async () => {
  const config: ConfigAutoNotif = {
    ...defaultConfigAuto(),
    aktif: false,
    kantongPengeluaranId: 'k-1',
  };
  const { deps, logTransaksi } = buatDepsMock();

  const nonaktif = await prosesBatchNotifikasi([buatNotif()], config, deps);
  assert.equal(nonaktif.tercatat, 0);
  assert.equal(nonaktif.ackIds.length, 0);
  assert.equal(logTransaksi.length, 0);

  const simulasi = await prosesBatchNotifikasi([buatNotif()], config, deps, {
    abaikanToggle: true,
  });
  assert.equal(simulasi.tercatat, 1);
  assert.deepEqual(simulasi.ackIds, ['n-1']);
  assert.equal(logTransaksi.length, 1);
});

test('prosesBatchNotifikasi mencatat pengeluaran dan jatuh ke fallback saat saldo tidak cukup atau kantong kosong', async () => {
  const config: ConfigAutoNotif = {
    aktif: true,
    allowedPackages: ['com.bca'],
    kantongPengeluaranId: 'k-1',
    aksiPemasukan: 'bagi_default',
    kantongPemasukanId: null,
    debugCaptureAll: false,
  };

  const { deps } = buatDepsMock({
    catatTransaksi: async () => {
      throw new Error('Saldo tidak cukup.');
    },
  });

  const hasil = await prosesBatchNotifikasi([buatNotif({ id: 'n-err' })], config, deps);
  assert.equal(hasil.tercatat, 0);
  assert.equal(hasil.jatuhKeFallback, 1);
  assert.deepEqual(hasil.ackIds, ['n-err']);
  assert.equal(hasil.fallbackBaru.length, 1);
  assert.equal(hasil.fallbackBaru[0].notifId, 'n-err');
  assert.equal(hasil.fallbackBaru[0].alasan, 'Saldo tidak cukup.');

  const tanpaKantong = await prosesBatchNotifikasi(
    [buatNotif({ id: 'n-null' })],
    { ...config, kantongPengeluaranId: null },
    buatDepsMock().deps,
  );
  assert.equal(tanpaKantong.jatuhKeFallback, 1);
  assert.equal(tanpaKantong.fallbackBaru[0].notifId, 'n-null');
});

test('prosesBatchNotifikasi menangani 3 mode pemasukan: bagi_default, setor_kantong, dan abaikan', async () => {
  const notifMasuk = buatNotif({
    id: 'm-1',
    title: 'Transfer Masuk',
    text: 'Anda menerima dana sebesar Rp 100.000 dari Andi.',
  });

  // 1. bagi_default
  const mockBagi = buatDepsMock();
  const resBagi = await prosesBatchNotifikasi(
    [notifMasuk],
    { ...defaultConfigAuto(), aktif: true, aksiPemasukan: 'bagi_default' },
    mockBagi.deps,
  );
  assert.equal(resBagi.tercatat, 1);
  assert.equal(mockBagi.logBagi.length, 1);
  assert.deepEqual(mockBagi.logBagi[0], {
    total: 100_000,
    alokasi: [
      { kantongId: 'k-kebutuhan', jumlah: 50_000 },
      { kantongId: 'k-tabungan', jumlah: 30_000 },
      { kantongId: 'k-bebas', jumlah: 20_000 },
    ],
    keterangan: '[Auto · BCA mobile] Anda menerima dana sebesar Rp 100.000 dari Andi.',
  });

  // 2. setor_kantong
  const mockSetor = buatDepsMock();
  const resSetor = await prosesBatchNotifikasi(
    [notifMasuk],
    {
      ...defaultConfigAuto(),
      aktif: true,
      aksiPemasukan: 'setor_kantong',
      kantongPemasukanId: 'k-tabungan',
    },
    mockSetor.deps,
  );
  assert.equal(resSetor.tercatat, 1);
  assert.equal(mockSetor.logTransaksi.length, 1);
  assert.deepEqual(mockSetor.logTransaksi[0], {
    jenis: 'setor',
    kantongId: 'k-tabungan',
    jumlah: 100_000,
    keterangan: '[Auto · BCA mobile] Anda menerima dana sebesar Rp 100.000 dari Andi.',
  });

  // 3. abaikan
  const mockAbaikan = buatDepsMock();
  const resAbaikan = await prosesBatchNotifikasi(
    [notifMasuk],
    { ...defaultConfigAuto(), aktif: true, aksiPemasukan: 'abaikan' },
    mockAbaikan.deps,
  );
  assert.equal(resAbaikan.tercatat, 0);
  assert.equal(resAbaikan.diabaikan, 1);
  assert.deepEqual(resAbaikan.ackIds, ['m-1']);
});

test('prosesBatchNotifikasi membatasi fallback maksimal 50 item dan dedupe berdasarkan notifId', async () => {
  const fallbackAwal: ItemFallbackAuto[] = Array.from({ length: 50 }, (_, i) => ({
    id: `old-${i}`,
    notifId: `notif-old-${i}`,
    packageName: 'com.bca',
    sumberApp: 'BCA mobile',
    arah: 'pengeluaran',
    jumlah: 10_000,
    keterangan: '[Auto · BCA mobile] test',
    alasan: 'Saldo tidak cukup',
    dibuatPada: i,
  }));

  const { deps } = buatDepsMock({
    fallback: fallbackAwal,
    catatTransaksi: async () => {
      throw new Error('Saldo tidak cukup');
    },
  });

  const hasil = await prosesBatchNotifikasi(
    [buatNotif({ id: 'notif-baru' })],
    { ...defaultConfigAuto(), aktif: true, kantongPengeluaranId: 'k-1' },
    deps,
  );
  assert.equal(hasil.fallbackBaru.length, 50);
  assert.equal(hasil.fallbackBaru[0].notifId, 'notif-old-1');
  assert.equal(hasil.fallbackBaru[49].notifId, 'notif-baru');
});

test('prosesBatchNotifikasi melewati filter allowlist saat abaikanAllowlist=true', async () => {
  const config: ConfigAutoNotif = {
    ...defaultConfigAuto(),
    aktif: true,
    allowedPackages: ['com.jago.digitalBanking'],
    kantongPengeluaranId: 'k-1',
  };
  const notifLain = buatNotif({ id: 'sim-1', packageName: 'com.bca' });

  const ditolakMock = buatDepsMock();
  const ditolak = await prosesBatchNotifikasi([notifLain], config, ditolakMock.deps);
  assert.equal(ditolak.tercatat, 0);
  assert.equal(ditolak.diabaikan, 1);
  assert.equal(ditolakMock.logTransaksi.length, 0);

  const simulasiMock = buatDepsMock();
  const simulasi = await prosesBatchNotifikasi([notifLain], config, simulasiMock.deps, {
    abaikanAllowlist: true,
  });
  assert.equal(simulasi.tercatat, 1);
  assert.equal(simulasi.diabaikan, 0);
  assert.equal(simulasiMock.logTransaksi.length, 1);
});
