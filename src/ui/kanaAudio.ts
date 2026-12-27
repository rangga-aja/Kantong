import { useSyncExternalStore } from 'react';
import type { AudioKana } from '../domain/advisor.ts';

// Diisi vite.config.ts dari isi public/mascot/kana/audio supaya klip yang belum ada tidak diminta browser (tanpa 404).
declare const __KANA_AUDIO__: Partial<Record<AudioKana, boolean>>;

const ADA_AUDIO: Partial<Record<AudioKana, boolean>> =
  typeof __KANA_AUDIO__ === 'undefined' ? {} : __KANA_AUDIO__;

export const KUNCI_BISU_KANA = 'kantong_kana_muted';

export interface StatusAudioKana {
  bicara: AudioKana | null;
  isSpeaking: boolean;
  bisu: boolean;
}

export interface ReaksiKanaEvent {
  audioId: AudioKana;
  seq: number;
}

function bacaBisu(): boolean {
  try {
    return localStorage.getItem(KUNCI_BISU_KANA) === 'true';
  } catch {
    return false;
  }
}

const pendengar = new Set<() => void>();
const pendengarReaksi = new Set<(event: ReaksiKanaEvent) => void>();

let status: StatusAudioKana = { bicara: null, isSpeaking: false, bisu: bacaBisu() };
let elemen: HTMLAudioElement | null = null;
let token = 0;
let reaksiSeq = 0;
let hasUserInteracted = false;
let interactionListenerTerpasang = false;

function pasangPenandaInteraksi(): void {
  if (interactionListenerTerpasang || typeof window === 'undefined') return;
  interactionListenerTerpasang = true;
  const tandai = () => {
    hasUserInteracted = true;
    window.removeEventListener('pointerdown', tandai, true);
    window.removeEventListener('keydown', tandai, true);
  };
  window.addEventListener('pointerdown', tandai, { capture: true, passive: true });
  window.addEventListener('keydown', tandai, { capture: true, passive: true });
}

pasangPenandaInteraksi();

export function sudahAdaInteraksiPengguna(): boolean {
  return hasUserInteracted;
}

function umumkan(baru: StatusAudioKana): void {
  if (
    status.bicara === baru.bicara &&
    status.isSpeaking === baru.isSpeaking &&
    status.bisu === baru.bisu
  ) {
    return;
  }
  status = baru;
  for (const dengar of pendengar) dengar();
}

function pastikanElemen(): HTMLAudioElement | null {
  if (elemen) return elemen;
  if (typeof Audio === 'undefined') return null;
  elemen = new Audio();
  elemen.preload = 'auto';
  return elemen;
}

function lepasHandler(el: HTMLAudioElement): void {
  el.onplaying = null;
  el.onended = null;
  el.onpause = null;
  el.onerror = null;
}

function selesai(t: number): void {
  if (t !== token) return;
  umumkan({ ...status, bicara: null, isSpeaking: false });
}

// Hentikan klip aktif secara eksplisit (mis. saat dibisukan atau reset).
export function hentikanSuaraKana(): void {
  token += 1;
  if (elemen) {
    lepasHandler(elemen);
    elemen.pause();
    try {
      elemen.currentTime = 0;
    } catch {
      // Abaikan bila belum termuat
    }
  }
  if (status.bicara !== null || status.isSpeaking) {
    umumkan({ ...status, bicara: null, isSpeaking: false });
  }
}

function urlAudio(audioId: AudioKana): string {
  return `${import.meta.env.BASE_URL}mascot/kana/audio/${audioId}.mp3`;
}

// Steady-speak murni lewat HTMLAudioElement: tahan pose *_bicara selama audio memutar, tanpa AudioContext/flapping.
export function putarSuaraKana(audioId: AudioKana): void {
  if (status.bisu || ADA_AUDIO[audioId] !== true) {
    hentikanSuaraKana();
    return;
  }
  const el = pastikanElemen();
  if (!el) return;

  // Lepas listener lama sebelum pause supaya pergantian klip beruntun tidak memicu flicker 1-frame ke false.
  lepasHandler(el);
  el.pause();
  try {
    el.currentTime = 0;
  } catch {
    // Abaikan bila belum termuat
  }

  const t = token + 1;
  token = t;

  el.onplaying = () => {
    if (t !== token) return;
    umumkan({ ...status, bicara: audioId, isSpeaking: true });
  };
  el.onended = () => selesai(t);
  el.onpause = () => selesai(t);
  el.onerror = () => selesai(t);

  el.src = urlAudio(audioId);

  try {
    const janji = el.play();
    if (janji) {
      janji.catch(() => selesai(t));
    }
  } catch {
    selesai(t);
  }
}

/** Picu reaksi visual + subtitle + koreografi + audio Kana secara sinkron dari layar mana pun. */
export function picuReaksiKana(audioId: AudioKana, opsi?: { putarAudio?: boolean }): void {
  reaksiSeq += 1;
  const event: ReaksiKanaEvent = { audioId, seq: reaksiSeq };
  for (const dengar of pendengarReaksi) dengar(event);
  if (opsi?.putarAudio !== false) {
    putarSuaraKana(audioId);
  }
}

export function langgananReaksiKana(dengar: (event: ReaksiKanaEvent) => void): () => void {
  pendengarReaksi.add(dengar);
  return () => {
    pendengarReaksi.delete(dengar);
  };
}

export function setBisuKana(bisu: boolean): void {
  try {
    localStorage.setItem(KUNCI_BISU_KANA, bisu ? 'true' : 'false');
  } catch {
    // localStorage diblokir: status bisu tetap jalan di memori.
  }
  if (bisu) hentikanSuaraKana();
  umumkan({ ...status, bisu });
}

function langganan(dengar: () => void): () => void {
  pendengar.add(dengar);
  return () => {
    pendengar.delete(dengar);
  };
}

function ambilStatus(): StatusAudioKana {
  return status;
}

export function useStatusKanaAudio(): StatusAudioKana {
  return useSyncExternalStore(langganan, ambilStatus, ambilStatus);
}
