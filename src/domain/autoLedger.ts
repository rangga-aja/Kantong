import {
  isValidPackageId,
  parseNotifikasi,
  type ArahTransaksi,
  type NotifikasiMentah,
} from './notifParser.ts';
import { bagiPreset, type Alokasi } from './split.ts';
import type { Kantong, Preset, Transaksi } from './types.ts';

export type AksiPemasukan = 'bagi_default' | 'setor_kantong' | 'abaikan';

export interface ConfigAutoNotif {
  aktif: boolean;
  allowedPackages: string[];
  kantongPengeluaranId: string | null;
  aksiPemasukan: AksiPemasukan;
  kantongPemasukanId: string | null;
  debugCaptureAll: boolean;
}

export interface ItemFallbackAuto {
  id: string;
  notifId: string;
  packageName: string;
  sumberApp: string;
  arah: ArahTransaksi;
  jumlah: number;
  keterangan: string;
  alasan: string;
  dibuatPada: number;
}

export interface SeenNotifEntry {
  id: string;
  key: string;
  ts: number;
}

export interface DepsProsesAuto {
  seen: readonly SeenNotifEntry[];
  fallback: readonly ItemFallbackAuto[];
  ambilSemua: () => Promise<{ kantong: Kantong[]; transaksi: Transaksi[]; preset: Preset[] }>;
  catatTransaksi: (masukan: {
    jenis: 'setor' | 'pengeluaran';
    kantongId: string;
    jumlah: number;
    keterangan?: string;
  }) => Promise<unknown>;
  bagikanUang: (masukan: {
    total: number;
    alokasi: Alokasi[];
    keterangan?: string;
  }) => Promise<unknown>;
  buatId?: () => string;
  sekarang?: () => number;
}

export interface OpsiProsesAuto {
  abaikanToggle?: boolean;
  abaikanAllowlist?: boolean;
}

export interface HasilProsesAuto {
  ackIds: string[];
  seenBaru: SeenNotifEntry[];
  fallbackBaru: ItemFallbackAuto[];
  tercatat: number;
  tercatatMasuk: number;
  tercatatKeluar: number;
  jatuhKeFallback: number;
  diabaikan: number;
  duplikat: number;
}

const MAKS_SEEN_DEFAULT = 200;
const MAKS_FALLBACK = 50;
const JENDELA_DEDUP_DEFAULT_MS = 120_000;

export function defaultConfigAuto(): ConfigAutoNotif {
  return {
    aktif: false,
    allowedPackages: [],
    kantongPengeluaranId: null,
    aksiPemasukan: 'bagi_default',
    kantongPemasukanId: null,
    debugCaptureAll: false,
  };
}

function isAksiPemasukan(nilai: unknown): nilai is AksiPemasukan {
  return nilai === 'bagi_default' || nilai === 'setor_kantong' || nilai === 'abaikan';
}

export function normalisasiConfigAuto(raw: unknown): ConfigAutoNotif {
  const dasar = defaultConfigAuto();
  if (!raw || typeof raw !== 'object') return dasar;
  const obj = raw as Record<string, unknown>;

  const allowedPackages = Array.isArray(obj.allowedPackages)
    ? [
        ...new Set(
          obj.allowedPackages
            .filter((item): item is string => typeof item === 'string')
            .map((item) => item.trim())
            .filter((item) => isValidPackageId(item)),
        ),
      ]
    : dasar.allowedPackages;

  const kantongPengeluaranId =
    typeof obj.kantongPengeluaranId === 'string' && obj.kantongPengeluaranId.trim()
      ? obj.kantongPengeluaranId.trim()
      : null;

  const kantongPemasukanId =
    typeof obj.kantongPemasukanId === 'string' && obj.kantongPemasukanId.trim()
      ? obj.kantongPemasukanId.trim()
      : null;

  return {
    aktif: typeof obj.aktif === 'boolean' ? obj.aktif : dasar.aktif,
    allowedPackages,
    kantongPengeluaranId,
    aksiPemasukan: isAksiPemasukan(obj.aksiPemasukan) ? obj.aksiPemasukan : dasar.aksiPemasukan,
    kantongPemasukanId,
    debugCaptureAll:
      typeof obj.debugCaptureAll === 'boolean' ? obj.debugCaptureAll : dasar.debugCaptureAll,
  };
}

export function kunciDedupNotif(notif: NotifikasiMentah): string {
  const pkg = notif.packageName.trim().toLowerCase();
  const title = notif.title.replace(/\s+/g, ' ').trim().toLowerCase();
  const text = notif.text.replace(/\s+/g, ' ').trim().toLowerCase();
  return `${pkg}|${title}|${text}`;
}

export function sudahDiproses(
  notif: NotifikasiMentah,
  seen: readonly SeenNotifEntry[],
  windowMs: number = JENDELA_DEDUP_DEFAULT_MS,
): boolean {
  const kunci = kunciDedupNotif(notif);
  for (const entri of seen) {
    if (entri.id === notif.id) return true;
    if (entri.key === kunci && Math.abs(notif.postedAt - entri.ts) <= windowMs) {
      return true;
    }
  }
  return false;
}

export function catatSeen(
  seen: readonly SeenNotifEntry[],
  notif: NotifikasiMentah,
  maks: number = MAKS_SEEN_DEFAULT,
): SeenNotifEntry[] {
  const batas = Math.max(1, maks);
  const entri: SeenNotifEntry = {
    id: notif.id,
    key: kunciDedupNotif(notif),
    ts: notif.postedAt,
  };
  const gabungan = [...seen, entri];
  return gabungan.length > batas ? gabungan.slice(gabungan.length - batas) : gabungan;
}

function tambahFallback(
  daftar: readonly ItemFallbackAuto[],
  item: ItemFallbackAuto,
): ItemFallbackAuto[] {
  const tanpaDuplikat = daftar.filter((lama) => lama.notifId !== item.notifId);
  const gabungan = [...tanpaDuplikat, item];
  return gabungan.length > MAKS_FALLBACK
    ? gabungan.slice(gabungan.length - MAKS_FALLBACK)
    : gabungan;
}

function pesanError(err: unknown, bawaan: string): string {
  return err instanceof Error && err.message ? err.message : bawaan;
}

export async function prosesBatchNotifikasi(
  batch: readonly NotifikasiMentah[],
  config: ConfigAutoNotif,
  deps: DepsProsesAuto,
  opsi?: OpsiProsesAuto,
): Promise<HasilProsesAuto> {
  let seenSaatIni = [...deps.seen];
  let fallbackSaatIni = [...deps.fallback];
  const ackIds: string[] = [];
  let tercatat = 0;
  let tercatatMasuk = 0;
  let tercatatKeluar = 0;
  let jatuhKeFallback = 0;
  let diabaikan = 0;
  let duplikat = 0;

  if (!config.aktif && !opsi?.abaikanToggle) {
    return {
      ackIds,
      seenBaru: seenSaatIni,
      fallbackBaru: fallbackSaatIni,
      tercatat,
      tercatatMasuk,
      tercatatKeluar,
      jatuhKeFallback,
      diabaikan,
      duplikat,
    };
  }

  const buatId = deps.buatId ?? (() => crypto.randomUUID());
  const sekarang = deps.sekarang ?? (() => Date.now());
  const paketDiizinkan = new Set(config.allowedPackages.map((p) => p.toLowerCase()));

  for (const notif of batch) {
    if (
      !opsi?.abaikanAllowlist &&
      paketDiizinkan.size > 0 &&
      !paketDiizinkan.has(notif.packageName.trim().toLowerCase())
    ) {
      diabaikan += 1;
      ackIds.push(notif.id);
      continue;
    }

    if (sudahDiproses(notif, seenSaatIni)) {
      duplikat += 1;
      ackIds.push(notif.id);
      continue;
    }

    const parsed = parseNotifikasi(notif);
    if (!parsed) {
      diabaikan += 1;
      seenSaatIni = catatSeen(seenSaatIni, notif);
      ackIds.push(notif.id);
      continue;
    }

    const catatFallback = (alasan: string): void => {
      fallbackSaatIni = tambahFallback(fallbackSaatIni, {
        id: buatId(),
        notifId: notif.id,
        packageName: notif.packageName,
        sumberApp: parsed.sumberApp,
        arah: parsed.arah,
        jumlah: parsed.jumlah,
        keterangan: parsed.keterangan,
        alasan,
        dibuatPada: sekarang(),
      });
      jatuhKeFallback += 1;
    };

    if (parsed.arah === 'pengeluaran') {
      if (!config.kantongPengeluaranId) {
        catatFallback('Kantong pengeluaran otomatis belum dipilih.');
      } else {
        try {
          await deps.catatTransaksi({
            jenis: 'pengeluaran',
            kantongId: config.kantongPengeluaranId,
            jumlah: parsed.jumlah,
            keterangan: parsed.keterangan,
          });
          tercatat += 1;
          tercatatKeluar += 1;
        } catch (err) {
          catatFallback(pesanError(err, 'Gagal mencatat pengeluaran otomatis.'));
        }
      }
      seenSaatIni = catatSeen(seenSaatIni, notif);
      ackIds.push(notif.id);
      continue;
    }

    // Pemasukan
    if (config.aksiPemasukan === 'abaikan') {
      diabaikan += 1;
      seenSaatIni = catatSeen(seenSaatIni, notif);
      ackIds.push(notif.id);
      continue;
    }

    if (config.aksiPemasukan === 'setor_kantong') {
      if (!config.kantongPemasukanId) {
        catatFallback('Kantong pemasukan otomatis belum dipilih.');
      } else {
        try {
          await deps.catatTransaksi({
            jenis: 'setor',
            kantongId: config.kantongPemasukanId,
            jumlah: parsed.jumlah,
            keterangan: parsed.keterangan,
          });
          tercatat += 1;
          tercatatMasuk += 1;
        } catch (err) {
          catatFallback(pesanError(err, 'Gagal mencatat pemasukan otomatis.'));
        }
      }
      seenSaatIni = catatSeen(seenSaatIni, notif);
      ackIds.push(notif.id);
      continue;
    }

    // bagi_default
    try {
      const data = await deps.ambilSemua();
      const presetDefault = data.preset.find((p) => p.isDefault) ?? data.preset[0];
      if (!presetDefault) {
        throw new Error('Preset pembagian default tidak ditemukan.');
      }
      const alokasi = bagiPreset(parsed.jumlah, presetDefault.daftar);
      await deps.bagikanUang({
        total: parsed.jumlah,
        alokasi,
        keterangan: parsed.keterangan,
      });
      tercatat += 1;
      tercatatMasuk += 1;
    } catch (err) {
      catatFallback(pesanError(err, 'Gagal membagikan pemasukan otomatis.'));
    }

    seenSaatIni = catatSeen(seenSaatIni, notif);
    ackIds.push(notif.id);
  }

  return {
    ackIds,
    seenBaru: seenSaatIni,
    fallbackBaru: fallbackSaatIni,
    tercatat,
    tercatatMasuk,
    tercatatKeluar,
    jatuhKeFallback,
    diabaikan,
    duplikat,
  };
}
