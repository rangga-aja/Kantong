import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import {
  defaultConfigAuto,
  normalisasiConfigAuto,
  prosesBatchNotifikasi,
  type ConfigAutoNotif,
  type HasilProsesAuto,
  type ItemFallbackAuto,
  type SeenNotifEntry,
} from '../domain/autoLedger.ts';
import type { NotifikasiMentah } from '../domain/notifParser.ts';
import { ambilSemua, bagikanUang, catatTransaksi } from './db.ts';

export interface DebugNotifLog {
  packageName: string;
  title: string;
  text: string;
  postedAt: number;
  inAllowlist: boolean;
}

export interface DynamicPalette {
  supported: boolean;
  primary?: string;
  primaryDark?: string;
  primarySoft?: string;
  surface?: string;
  surfaceCard?: string;
  border?: string;
  text?: string;
}

interface NotificationCapturePlugin {
  isPermissionGranted(): Promise<{ granted: boolean }>;
  openPermissionSettings(): Promise<void>;
  setConfig(options: {
    enabled: boolean;
    allowlist: string[];
    allowedPackages: string[];
    debugCaptureAll: boolean;
  }): Promise<void>;
  getPendingNotifications(): Promise<{
    notifications?: NotifikasiMentah[];
    items?: NotifikasiMentah[];
  }>;
  ackPendingNotifications(options: { ids: string[] }): Promise<void>;
  getDebugLogs(): Promise<{ items?: DebugNotifLog[]; logs?: DebugNotifLog[] }>;
  clearDebugLogs(): Promise<void>;
  getDynamicPalette(): Promise<DynamicPalette>;
  setSystemBarBackground(options: { hex: string }): Promise<void>;
  addListener(
    eventName: 'notificationCaptured',
    listenerFunc: () => void,
  ): Promise<PluginListenerHandle>;
}

const NotificationCapture = registerPlugin<NotificationCapturePlugin>('NotificationCapture');

const KEY_CONFIG = 'kantong_auto_config';
const KEY_FALLBACK = 'kantong_auto_fallback';
const KEY_SEEN = 'kantong_auto_seen';
const KEY_ADAPTIVE_THEME = 'kantong_adaptive_theme';

const WARNA_DEFAULT_SYSTEM_BAR = '#F4EFE4';
const POLA_HEX_WARNA = /^#[0-9a-fA-F]{6}$/;

const VARS_TEMA_ADAPTIF = [
  '--color-utama',
  '--color-utama-gelap',
  '--color-utama-lembut',
  '--color-kertas',
  '--color-permukaan',
  '--color-garis',
  '--color-tinta',
] as const;

function isValidHex(nilai: unknown): nilai is string {
  return typeof nilai === 'string' && POLA_HEX_WARNA.test(nilai);
}

function bacaJsonAman<T>(kunci: string, bawaan: T): T {
  try {
    if (typeof localStorage === 'undefined') return bawaan;
    const mentah = localStorage.getItem(kunci);
    if (!mentah) return bawaan;
    return JSON.parse(mentah) as T;
  } catch {
    return bawaan;
  }
}

function tulisJsonAman(kunci: string, nilai: unknown): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(kunci, JSON.stringify(nilai));
  } catch {
    // Abaikan jika storage penuh atau tidak tersedia
  }
}

export function muatConfigAuto(): ConfigAutoNotif {
  const mentah = bacaJsonAman<unknown>(KEY_CONFIG, null);
  return mentah ? normalisasiConfigAuto(mentah) : defaultConfigAuto();
}

export function simpanConfigAuto(config: ConfigAutoNotif): ConfigAutoNotif {
  const bersih = normalisasiConfigAuto(config);
  tulisJsonAman(KEY_CONFIG, bersih);
  return bersih;
}

export async function sinkronConfigKeNative(config: ConfigAutoNotif): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  const bersih = normalisasiConfigAuto(config);
  await NotificationCapture.setConfig({
    enabled: bersih.aktif,
    allowlist: bersih.allowedPackages,
    allowedPackages: bersih.allowedPackages,
    debugCaptureAll: bersih.debugCaptureAll,
  });
}

export function muatFallbackAuto(): ItemFallbackAuto[] {
  const mentah = bacaJsonAman<unknown>(KEY_FALLBACK, []);
  if (!Array.isArray(mentah)) return [];
  return mentah.filter(
    (item): item is ItemFallbackAuto =>
      Boolean(item) &&
      typeof item === 'object' &&
      typeof (item as ItemFallbackAuto).id === 'string' &&
      typeof (item as ItemFallbackAuto).notifId === 'string' &&
      typeof (item as ItemFallbackAuto).jumlah === 'number',
  );
}

function simpanFallbackAuto(daftar: readonly ItemFallbackAuto[]): void {
  tulisJsonAman(KEY_FALLBACK, daftar);
}

export function hapusItemFallback(id: string): ItemFallbackAuto[] {
  const sisa = muatFallbackAuto().filter((item) => item.id !== id);
  simpanFallbackAuto(sisa);
  return sisa;
}

export function hapusSemuaFallback(): void {
  simpanFallbackAuto([]);
}

function muatSeenAuto(): SeenNotifEntry[] {
  const mentah = bacaJsonAman<unknown>(KEY_SEEN, []);
  if (!Array.isArray(mentah)) return [];
  return mentah.filter(
    (item): item is SeenNotifEntry =>
      Boolean(item) &&
      typeof item === 'object' &&
      typeof (item as SeenNotifEntry).id === 'string' &&
      typeof (item as SeenNotifEntry).key === 'string' &&
      typeof (item as SeenNotifEntry).ts === 'number',
  );
}

function simpanSeenAuto(daftar: readonly SeenNotifEntry[]): void {
  tulisJsonAman(KEY_SEEN, daftar);
}

export async function cekIzinNotifikasi(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  const hasil = await NotificationCapture.isPermissionGranted();
  return Boolean(hasil?.granted);
}

export async function bukaPengaturanIzinNotifikasi(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  await NotificationCapture.openPermissionSettings();
}

export async function ambilLogDebugNotif(): Promise<DebugNotifLog[]> {
  if (!Capacitor.isNativePlatform()) return [];
  const res = await NotificationCapture.getDebugLogs();
  const list = res?.items ?? res?.logs ?? [];
  if (!Array.isArray(list)) return [];
  return list.filter(
    (item): item is DebugNotifLog =>
      Boolean(item) &&
      typeof item === 'object' &&
      typeof (item as DebugNotifLog).packageName === 'string' &&
      typeof (item as DebugNotifLog).title === 'string' &&
      typeof (item as DebugNotifLog).text === 'string' &&
      typeof (item as DebugNotifLog).postedAt === 'number' &&
      typeof (item as DebugNotifLog).inAllowlist === 'boolean',
  );
}

export async function bersihkanLogDebugNotif(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  await NotificationCapture.clearDebugLogs();
}

export function muatTemaAdaptif(): boolean {
  try {
    if (typeof localStorage === 'undefined') return true;
    const mentah = localStorage.getItem(KEY_ADAPTIVE_THEME);
    if (mentah === null) return true;
    if (mentah === 'false' || mentah === '0') return false;
    if (mentah === 'true' || mentah === '1') return true;
    const parsed: unknown = JSON.parse(mentah);
    return typeof parsed === 'boolean' ? parsed : true;
  } catch {
    return true;
  }
}

export function simpanTemaAdaptif(aktif: boolean): boolean {
  const nilai = Boolean(aktif);
  tulisJsonAman(KEY_ADAPTIVE_THEME, nilai);
  return nilai;
}

export async function ambilPaletDinamis(): Promise<DynamicPalette> {
  if (!Capacitor.isNativePlatform()) return { supported: false };
  try {
    const res = await NotificationCapture.getDynamicPalette();
    if (!res || !res.supported) return { supported: false };
    return res;
  } catch {
    return { supported: false };
  }
}

function bersihkanVarsTemaAdaptif(): void {
  if (typeof document === 'undefined') return;
  const style = document.documentElement.style;
  for (const namaVar of VARS_TEMA_ADAPTIF) {
    style.removeProperty(namaVar);
  }
}

export async function terapkanTemaAdaptif(
  aktif: boolean,
): Promise<{ applied: boolean; supported: boolean }> {
  const isNative = Capacitor.isNativePlatform();

  if (aktif && isNative) {
    const palet = await ambilPaletDinamis();
    if (
      palet.supported &&
      isValidHex(palet.primary) &&
      isValidHex(palet.primarySoft) &&
      isValidHex(palet.surface) &&
      isValidHex(palet.surfaceCard) &&
      isValidHex(palet.border) &&
      isValidHex(palet.text)
    ) {
      const primaryDark = isValidHex(palet.primaryDark) ? palet.primaryDark : palet.primary;
      if (typeof document !== 'undefined') {
        const style = document.documentElement.style;
        style.setProperty('--color-utama', palet.primary);
        style.setProperty('--color-utama-gelap', primaryDark);
        style.setProperty('--color-utama-lembut', palet.primarySoft);
        style.setProperty('--color-kertas', palet.surface);
        style.setProperty('--color-permukaan', palet.surfaceCard);
        style.setProperty('--color-garis', palet.border);
        style.setProperty('--color-tinta', palet.text);
      }
      try {
        await NotificationCapture.setSystemBarBackground({ hex: palet.surface });
      } catch {
        // Abaikan jika gagal memperbarui warna system bar
      }
      return { applied: true, supported: true };
    }

    bersihkanVarsTemaAdaptif();
    try {
      await NotificationCapture.setSystemBarBackground({ hex: WARNA_DEFAULT_SYSTEM_BAR });
    } catch {
      // Abaikan jika gagal mereset warna system bar
    }
    return { applied: false, supported: Boolean(palet.supported) };
  }

  bersihkanVarsTemaAdaptif();
  if (isNative) {
    try {
      await NotificationCapture.setSystemBarBackground({ hex: WARNA_DEFAULT_SYSTEM_BAR });
    } catch {
      // Abaikan jika gagal mereset warna system bar
    }
    const palet = await ambilPaletDinamis();
    return { applied: false, supported: Boolean(palet.supported) };
  }

  return { applied: false, supported: false };
}

export async function pasangListenerNotifikasi(onNotif: () => void): Promise<() => Promise<void>> {
  if (!Capacitor.isNativePlatform()) {
    return async () => {};
  }
  const handle = await NotificationCapture.addListener('notificationCaptured', onNotif);
  return async () => {
    await handle.remove();
  };
}

let sedangProses = false;
let perluUlang = false;

export async function prosesAntreanNotif(): Promise<HasilProsesAuto | null> {
  if (!Capacitor.isNativePlatform()) return null;
  if (sedangProses) {
    perluUlang = true;
    return null;
  }

  sedangProses = true;
  let hasilTerakhir: HasilProsesAuto | null = null;

  try {
    do {
      perluUlang = false;
      const config = muatConfigAuto();
      if (!config.aktif) break;

      const res = await NotificationCapture.getPendingNotifications();
      const list = res?.notifications ?? res?.items ?? [];
      if (!Array.isArray(list) || list.length === 0) break;

      const hasil = await prosesBatchNotifikasi(list, config, {
        seen: muatSeenAuto(),
        fallback: muatFallbackAuto(),
        ambilSemua,
        catatTransaksi,
        bagikanUang,
      });

      // Tulis state lokal dulu; ack native hanya setelah IndexedDB + localStorage sukses
      simpanSeenAuto(hasil.seenBaru);
      simpanFallbackAuto(hasil.fallbackBaru);

      if (hasil.ackIds.length > 0) {
        await NotificationCapture.ackPendingNotifications({ ids: hasil.ackIds });
      }

      hasilTerakhir = hasil;
    } while (perluUlang);

    return hasilTerakhir;
  } finally {
    sedangProses = false;
  }
}

export async function simulasikanNotifikasi(
  notif: NotifikasiMentah,
  config?: ConfigAutoNotif,
): Promise<HasilProsesAuto> {
  const cfg = config ? normalisasiConfigAuto(config) : muatConfigAuto();
  const hasil = await prosesBatchNotifikasi(
    [notif],
    cfg,
    {
      seen: [],
      fallback: muatFallbackAuto(),
      ambilSemua,
      catatTransaksi,
      bagikanUang,
    },
    { abaikanToggle: true, abaikanAllowlist: true },
  );
  simpanFallbackAuto(hasil.fallbackBaru);
  return hasil;
}
