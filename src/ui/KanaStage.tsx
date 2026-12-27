import { useEffect, useRef, useState } from 'react';
import type { AudioKana, MascotMood, SpriteKana } from '../domain/advisor.ts';

// Diisi vite.config.ts dari isi public/mascot/kana supaya sprite atau latar opsional yang belum ada tidak memicu 404.
declare const __KANA_SPRITES__: Partial<Record<SpriteKana, string | null>>;
declare const __KANA_BG__: string | null;

const FILE_SPRITE: Partial<Record<SpriteKana, string | null>> =
  typeof __KANA_SPRITES__ === 'undefined' ? {} : __KANA_SPRITES__;
const BG_BUILD: string | null = typeof __KANA_BG__ === 'undefined' ? null : __KANA_BG__;

export const SEMUA_SPRITE_KANA: readonly SpriteKana[] = [
  'netral',
  'netral_bicara',
  'netral_bicara_lebar',
  'blink_half',
  'blink',
  'senang_tutup',
  'senang_bicara',
  'senang_humming',
  'tegas',
  'tegas_bicara',
  'khawatir',
  'khawatir_bicara',
  'malu',
  'malu_bicara',
  'smug',
  'smug_bicara',
  'kaget',
  'ngantuk',
  'ngantuk_nguap',
];

function urlSprite(nama: SpriteKana): string | null {
  const berkas = FILE_SPRITE[nama];
  if (!berkas) return null;
  return `${import.meta.env.BASE_URL}mascot/kana/${berkas}`;
}

// Cache seluruh 20 gambar Kana di memori sekali per sesi supaya swap frame instan tanpa blank flash.
const CACHE_PRAMUAT: HTMLImageElement[] = [];
let sudahPramuat = false;

export function pramuatAsetKana(): void {
  if (sudahPramuat || typeof Image === 'undefined') return;
  sudahPramuat = true;
  if (BG_BUILD) {
    const bgImg = new Image();
    bgImg.src = `${import.meta.env.BASE_URL}${BG_BUILD}`;
    CACHE_PRAMUAT.push(bgImg);
  }
  for (const nama of SEMUA_SPRITE_KANA) {
    const url = urlSprite(nama);
    if (!url) continue;
    const img = new Image();
    img.src = url;
    CACHE_PRAMUAT.push(img);
  }
}

// Pemetaan steady-speak: tahan *_bicara terus-menerus selama isSpeaking === true, lalu kembali mulus saat diam.
function kandidatSprite(mood: MascotMood, isSpeaking: boolean, forceSprite?: SpriteKana): readonly SpriteKana[] {
  const dasar: SpriteKana[] = [];
  if (forceSprite) dasar.push(forceSprite);

  switch (mood) {
    case 'netral':
      if (isSpeaking) dasar.push('netral_bicara', 'netral');
      else dasar.push('netral');
      break;
    case 'senang':
      if (isSpeaking) dasar.push('senang_bicara', 'senang_tutup', 'netral');
      else dasar.push('senang_tutup', 'senang_bicara', 'netral');
      break;
    case 'tegas':
      if (isSpeaking) dasar.push('tegas_bicara', 'tegas', 'netral');
      else dasar.push('tegas', 'netral');
      break;
    case 'khawatir':
      if (isSpeaking) dasar.push('khawatir_bicara', 'khawatir', 'tegas', 'netral');
      else dasar.push('khawatir', 'tegas', 'netral');
      break;
    case 'malu':
      if (isSpeaking) dasar.push('malu_bicara', 'malu', 'senang_tutup', 'netral');
      else dasar.push('malu', 'senang_tutup', 'netral');
      break;
    case 'smug':
      if (isSpeaking) dasar.push('smug_bicara', 'smug', 'senang_tutup', 'netral');
      else dasar.push('smug', 'senang_tutup', 'netral');
      break;
    case 'kaget':
      dasar.push('kaget', 'tegas', 'netral');
      break;
    case 'humming':
      dasar.push('senang_humming', 'senang_tutup', 'netral');
      break;
    case 'ngantuk':
      dasar.push('ngantuk', 'netral');
      break;
  }

  return dasar;
}

// Sprite WebP/PNG punya padding transparan seragam 1024x1024; skala 1.22 dari bawah memenuhi bingkai rapi.
const KELAS_SPRITE =
  'pointer-events-none absolute inset-0 h-full w-full origin-bottom scale-[1.22] object-contain object-bottom';

type TahapKedip = 'buka' | 'setengah' | 'tutup';

interface Props {
  mood: MascotMood;
  /** Bertambah setiap kali Kana diketuk; memicu skala pegas singkat 240ms. */
  ketukan: number;
  /** Klip yang sedang diputar. */
  bicara?: AudioKana | null;
  /** Boolean steady-speak langsung dari HTMLAudioElement. */
  isSpeaking?: boolean;
  /** Override sprite khusus dari timeline koreografi (mis. ngantuk_nguap atau netral_bicara_lebar). */
  forceSprite?: SpriteKana;
}

export function KanaStage({ mood, ketukan, bicara = null, isSpeaking = false, forceSprite }: Props) {
  const [gagal, setGagal] = useState<Partial<Record<SpriteKana, boolean>>>({});
  const [bgGagal, setBgGagal] = useState(false);
  const [tahapKedip, setTahapKedip] = useState<TahapKedip>('buka');
  const refPental = useRef<HTMLDivElement>(null);

  const boleh = (nama: SpriteKana) => Boolean(FILE_SPRITE[nama]) && gagal[nama] !== true;
  const spriteDasar = kandidatSprite(mood, isSpeaking, forceSprite).find(boleh) ?? null;

  const bolehKedipNetral = mood === 'netral' && !isSpeaking && !forceSprite && spriteDasar !== null && boleh('blink');
  const bolehKedipSenang = mood === 'senang' && !isSpeaking && !forceSprite && spriteDasar !== null && boleh('senang_humming');
  const bolehKedip = bolehKedipNetral || bolehKedipSenang;
  const urlBg = BG_BUILD && !bgGagal ? `${import.meta.env.BASE_URL}${BG_BUILD}` : null;

  useEffect(() => {
    pramuatAsetKana();
  }, []);

  // Kedip alami tiap 3200-5500ms: netral (blink_half 40ms -> blink 90ms -> blink_half 40ms), senang diam (130ms).
  useEffect(() => {
    setTahapKedip('buka');
    if (!bolehKedip) return;
    if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    const timers: number[] = [];
    const bersihkan = () => {
      for (const id of timers) window.clearTimeout(id);
      timers.length = 0;
    };

    const jadwalkan = () => {
      const jeda = 3200 + Math.random() * 2300;
      const tMulai = window.setTimeout(() => {
        if (bolehKedipNetral && boleh('blink_half')) {
          setTahapKedip('setengah');
          timers.push(
            window.setTimeout(() => {
              setTahapKedip('tutup');
              timers.push(
                window.setTimeout(() => {
                  setTahapKedip('setengah');
                  timers.push(
                    window.setTimeout(() => {
                      setTahapKedip('buka');
                      jadwalkan();
                    }, 40),
                  );
                }, 90),
              );
            }, 40),
          );
        } else {
          setTahapKedip('tutup');
          timers.push(
            window.setTimeout(() => {
              setTahapKedip('buka');
              jadwalkan();
            }, bolehKedipNetral ? 120 : 130),
          );
        }
      }, jeda);
      timers.push(tMulai);
    };

    jadwalkan();
    return bersihkan;
  }, [bolehKedip, bolehKedipNetral]);

  // Skala pegas singkat 240ms saat diketuk; ZERO bobbing/floating vertikal.
  useEffect(() => {
    if (ketukan <= 0) return;
    const el = refPental.current;
    if (!el) return;
    el.classList.remove('kana-mantul');
    void el.offsetWidth;
    el.classList.add('kana-mantul');
    const timer = window.setTimeout(() => el.classList.remove('kana-mantul'), 250);
    return () => window.clearTimeout(timer);
  }, [ketukan]);

  let spriteTampil: SpriteKana | null = spriteDasar;
  if (spriteDasar && tahapKedip !== 'buka') {
    if (bolehKedipNetral) {
      if (tahapKedip === 'setengah' && boleh('blink_half')) spriteTampil = 'blink_half';
      else if (tahapKedip === 'tutup' && boleh('blink')) spriteTampil = 'blink';
    } else if (bolehKedipSenang && tahapKedip === 'tutup' && boleh('senang_humming')) {
      spriteTampil = 'senang_humming';
    }
  }

  const srcTampil = spriteTampil ? urlSprite(spriteTampil) : null;

  return (
    <div
      data-kana-panggung=""
      data-mood={mood}
      data-sprite={spriteTampil ?? 'svg'}
      data-kedip={bolehKedip ? (tahapKedip === 'buka' ? 'tidak' : tahapKedip) : 'nonaktif'}
      data-bicara={bicara ?? 'diam'}
      data-speaking={isSpeaking ? 'ya' : 'tidak'}
      data-bg={urlBg ? BG_BUILD : 'fallback'}
      aria-hidden="true"
      className="relative min-h-[172px] w-full overflow-hidden rounded-xl border border-black/[0.08] bg-[linear-gradient(165deg,#fbf3e6_0%,#efe1cc_55%,#e6d5bd_100%)] select-none md:min-h-[196px]"
    >
      {urlBg && (
        <img
          src={urlBg}
          alt=""
          draggable={false}
          data-kana-bg=""
          onError={() => setBgGagal(true)}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
        />
      )}

      <div ref={refPental} data-kana-rig="" className="absolute inset-0 origin-bottom will-change-transform">
        {spriteTampil && srcTampil ? (
          <img
            src={srcTampil}
            alt=""
            draggable={false}
            data-sprite={spriteTampil}
            onError={() => setGagal((g) => ({ ...g, [spriteTampil]: true }))}
            className={KELAS_SPRITE}
          />
        ) : (
          <KanaSvg kedip={bolehKedip && tahapKedip !== 'buka'} />
        )}
      </div>

      <EmoteBadge mood={mood} />

      {/* Gradasi krem lembut di bawah supaya tepi kardigan menyatu dengan bingkai. */}
      <div
        data-kana-bg-gelap=""
        className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#f6ead9] via-[#f6ead9]/55 to-transparent"
      />
    </div>
  );
}

// Lencana emote SVG ringan di sudut kanan atas kepala; tanpa bobbing tubuh.
function EmoteBadge({ mood }: { mood: MascotMood }) {
  if (mood === 'netral' || mood === 'khawatir') return null;

  return (
    <div
      key={mood}
      data-kana-emote={mood}
      className="kana-emote pointer-events-none absolute top-2 right-2 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-permukaan/85 shadow-xs ring-1 ring-black/10"
    >
      {mood === 'humming' && (
        <svg viewBox="0 0 24 24" className="h-4 w-4 text-utama" fill="currentColor" aria-hidden="true">
          <path d="M12 3v10.55A4 4 0 1 0 14 17V7h5V3h-7z" />
        </svg>
      )}
      {(mood === 'kaget' || mood === 'tegas') && (
        <svg viewBox="0 0 24 24" className="h-4 w-4 text-bahaya" fill="currentColor" aria-hidden="true">
          <rect x="10.5" y="4" width="3" height="10.5" rx="1.5" />
          <circle cx="12" cy="18.5" r="1.8" />
        </svg>
      )}
      {mood === 'malu' && (
        <svg viewBox="0 0 24 24" className="h-4 w-4 text-rose-400" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
          <path d="M5 15l3-6M10.5 15l3-6M16 15l3-6" />
        </svg>
      )}
      {(mood === 'smug' || mood === 'senang') && (
        <svg viewBox="0 0 24 24" className="h-4 w-4 text-amber-500" fill="currentColor" aria-hidden="true">
          <path d="M12 2l2.3 7.7L22 12l-7.7 2.3L12 22l-2.3-7.7L2 12l7.7-2.3L12 2z" />
        </svg>
      )}
      {mood === 'ngantuk' && (
        <svg viewBox="0 0 24 24" className="h-4 w-4 text-sky-700" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 17h6l-6-6h6" />
          <path d="M13 11h7l-7-7h7" />
        </svg>
      )}
    </div>
  );
}

// Cadangan murni lokal bila gambar tidak tersedia: potret kartun minimal Kana (rambut bob pirang, kardigan hangat, pita teal).
function KanaSvg({ kedip }: { kedip: boolean }) {
  return (
    <svg viewBox="0 0 96 116" className="absolute inset-0 h-full w-full" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="kana-rambut" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fce4b8" />
          <stop offset="0.62" stopColor="#f2c484" />
          <stop offset="1" stopColor="#d89e63" />
        </linearGradient>
        <linearGradient id="kana-kardigan" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c98557" />
          <stop offset="1" stopColor="#9e5d38" />
        </linearGradient>
      </defs>
      <path d="M18 116 C19 94 28 82 48 82 C68 82 77 94 78 116 Z" fill="url(#kana-kardigan)" />
      <path d="M38 84 L48 103 L58 84 L53 80 L43 80 Z" fill="#fffdf8" />
      <path d="M48 91 l-7 4 7 6 7 -6 z" fill="#176b63" />
      <path
        d="M21 60 C15 44 19 20 35 14 C48 9 67 14 74 29 C80 42 79 56 75 68 C70 76 66 74 63 68 L33 68 C30 74 26 76 21 60 Z"
        fill="url(#kana-rambut)"
        stroke="#c58c52"
        strokeWidth="1"
      />
      <ellipse cx="48" cy="49" rx="18" ry="19" fill="#ffe9dc" />
      <path d="M29 43 C31 28 40 21 48 21 C58 21 67 29 67 43 C62 35 56 32 50 35 C45 29 36 33 29 43 Z" fill="url(#kana-rambut)" />
      {kedip ? (
        <>
          <path d="M36 50 q4 -3 8 0" fill="none" stroke="#3c2f2f" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M52 50 q4 -3 8 0" fill="none" stroke="#3c2f2f" strokeWidth="1.8" strokeLinecap="round" />
        </>
      ) : (
        <>
          <ellipse cx="40" cy="50" rx="3.2" ry="3.8" fill="#1f858d" />
          <ellipse cx="56" cy="50" rx="3.2" ry="3.8" fill="#1f858d" />
          <circle cx="41" cy="48.6" r="1" fill="#ffffff" />
          <circle cx="57" cy="48.6" r="1" fill="#ffffff" />
        </>
      )}
      <path d="M45 59 q3 2.4 6 0" fill="none" stroke="#a3555a" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M29 36 l6 -2 -2 5 z" fill="#2aa198" />
    </svg>
  );
}
