import { useEffect, useMemo, useRef, useState } from 'react';
import type { DataKantong } from '../data/db.ts';
import {
  buatNasihatDariAudio,
  evaluateAdvisor,
  pilihSapaanWaktu,
  siklusIdleKana,
  siklusKetukKana,
  type MascotMood,
  type NasihatKana,
  type SpriteKana,
  type TargetTabKana,
} from '../domain/advisor.ts';
import { KanaStage } from './KanaStage.tsx';
import {
  langgananReaksiKana,
  putarSuaraKana,
  setBisuKana,
  sudahAdaInteraksiPengguna,
  useStatusKanaAudio,
} from './kanaAudio.ts';

export const KUNCI_TERBUKA_KANA = 'kantong:advisor-terbuka';

const ID_KARTU = 'kartu-kana';
const JEDA_IDLE_MS = 10_000;

const NADA: Record<MascotMood, { kartu: string; lencana: string; judul: string }> = {
  netral: { kartu: 'border-garis bg-permukaan', lencana: 'bg-utama/10 text-utama', judul: 'text-tinta' },
  senang: { kartu: 'border-utama/40 bg-utama/5', lencana: 'bg-utama/10 text-utama', judul: 'text-utama' },
  smug: { kartu: 'border-utama/40 bg-utama/5', lencana: 'bg-utama/15 text-utama', judul: 'text-utama' },
  humming: { kartu: 'border-utama/35 bg-utama/5', lencana: 'bg-utama/10 text-utama', judul: 'text-utama' },
  malu: { kartu: 'border-rose-300/60 bg-rose-50/70', lencana: 'bg-rose-100 text-rose-800', judul: 'text-rose-900' },
  khawatir: { kartu: 'border-rempah/40 bg-rempah-muda', lencana: 'bg-rempah/15 text-rempah', judul: 'text-rempah' },
  tegas: { kartu: 'border-bahaya/40 bg-bahaya-muda', lencana: 'bg-bahaya/15 text-bahaya', judul: 'text-bahaya' },
  kaget: { kartu: 'border-rempah/45 bg-rempah-muda', lencana: 'bg-rempah/15 text-rempah', judul: 'text-rempah' },
  ngantuk: { kartu: 'border-garis bg-kertas/80', lencana: 'bg-tinta/10 text-tinta', judul: 'text-tinta' },
};

function bacaTerbuka(): boolean {
  try {
    return localStorage.getItem(KUNCI_TERBUKA_KANA) !== '0';
  } catch {
    return true;
  }
}

interface Props {
  data: DataKantong;
  tabAktif?: string;
  onPindahTab?: (tab: TargetTabKana) => void;
}

export function AdvisorCard({ data, tabAktif, onPindahTab }: Props) {
  const [terbuka, setTerbuka] = useState<boolean>(bacaTerbuka);
  const [langkah, setLangkah] = useState<number | null>(null);
  const [reaksiAktif, setReaksiAktif] = useState<{ entri: NasihatKana; token: number } | null>(null);
  const [ketukan, setKetukan] = useState(0);
  const [moodTimeline, setMoodTimeline] = useState<MascotMood | null>(null);
  const [forceSpriteTimeline, setForceSpriteTimeline] = useState<SpriteKana | undefined>(undefined);
  const [tokenKoreografi, setTokenKoreografi] = useState(0);

  const { bicara, isSpeaking, bisu } = useStatusKanaAudio();
  const sapaWaktuTerpicuRef = useRef(false);
  const idleLangkahRef = useRef(0);
  const idleSudahTembakRef = useRef(false);
  const reaksiTsRef = useRef(0);
  const isSpeakingRef = useRef(isSpeaking);
  const terbukaRef = useRef(terbuka);
  const resetIdleRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    isSpeakingRef.current = isSpeaking;
  }, [isSpeaking]);

  useEffect(() => {
    terbukaRef.current = terbuka;
  }, [terbuka]);

  const nasihat = useMemo(
    () => evaluateAdvisor(data.kantong, data.transaksi, Date.now()),
    [data.kantong, data.transaksi],
  );

  // Ledger berubah: kembali ke nasihat utama kecuali baru saja dipicu reaksi aksi/auto-notif.
  useEffect(() => {
    setLangkah(null);
    if (Date.now() - reaksiTsRef.current > 350) {
      setReaksiAktif(null);
    }
  }, [nasihat]);

  // Sapaan waktu sekali per sesi (pagi 05:00-10:59, malam 21:00-04:59) saat saldo > 0 dan kondisi netral.
  useEffect(() => {
    if (sapaWaktuTerpicuRef.current) return;
    sapaWaktuTerpicuRef.current = true;
    if (data.transaksi.length === 0 || nasihat.mood !== 'netral') return;
    const sapa = pilihSapaanWaktu(Date.now());
    if (!sapa) return;
    const entri = buatNasihatDariAudio(sapa);
    reaksiTsRef.current = Date.now();
    setReaksiAktif({ entri, token: reaksiTsRef.current });
    setTokenKoreografi((t) => t + 1);
    if (sudahAdaInteraksiPengguna()) {
      putarSuaraKana(sapa);
    }
  }, [data.transaksi.length, nasihat.mood]);

  // Langganan reaksi global (auto-notif, backup, transfer, bagi uang).
  useEffect(() => {
    return langgananReaksiKana(({ audioId, seq }) => {
      const entri = buatNasihatDariAudio(audioId);
      reaksiTsRef.current = Date.now();
      setLangkah(null);
      setReaksiAktif({ entri, token: seq });
      setTokenKoreografi((t) => t + 1);
    });
  }, []);

  // Sistem idle 10 detik anti-spam: 1x per masa diam, reset pada interaksi / ganti tab.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let timerId: number | undefined;

    const jadwalkanIdle = () => {
      window.clearTimeout(timerId);
      if (idleSudahTembakRef.current) return;
      timerId = window.setTimeout(() => {
        if (!terbukaRef.current || document.hidden || isSpeakingRef.current) {
          jadwalkanIdle();
          return;
        }
        const entri = siklusIdleKana(idleLangkahRef.current);
        idleLangkahRef.current += 1;
        idleSudahTembakRef.current = true;
        reaksiTsRef.current = Date.now();
        setLangkah(null);
        setReaksiAktif({ entri, token: reaksiTsRef.current });
        setTokenKoreografi((t) => t + 1);
        if (sudahAdaInteraksiPengguna()) {
          putarSuaraKana(entri.audioId);
        }
      }, JEDA_IDLE_MS);
    };

    const saatAktivitas = () => {
      idleSudahTembakRef.current = false;
      jadwalkanIdle();
    };

    resetIdleRef.current = saatAktivitas;

    const saatVisibilitas = () => {
      if (document.hidden) {
        window.clearTimeout(timerId);
      } else {
        jadwalkanIdle();
      }
    };

    jadwalkanIdle();
    window.addEventListener('pointerdown', saatAktivitas, { passive: true });
    window.addEventListener('touchstart', saatAktivitas, { passive: true });
    window.addEventListener('keydown', saatAktivitas, { passive: true });
    window.addEventListener('scroll', saatAktivitas, { passive: true });
    document.addEventListener('visibilitychange', saatVisibilitas);

    return () => {
      resetIdleRef.current = null;
      window.clearTimeout(timerId);
      window.removeEventListener('pointerdown', saatAktivitas);
      window.removeEventListener('touchstart', saatAktivitas);
      window.removeEventListener('keydown', saatAktivitas);
      window.removeEventListener('scroll', saatAktivitas);
      document.removeEventListener('visibilitychange', saatVisibilitas);
    };
  }, []);

  // Reset timer idle setiap kali tab berpindah.
  useEffect(() => {
    resetIdleRef.current?.();
  }, [tabAktif]);

  const tampil =
    reaksiAktif?.entri ??
    (langkah === null ? nasihat : siklusKetukKana(data.kantong, data.transaksi, langkah));

  // Jalankan koreografi timeline per klip; dibersihkan segera bila klip baru/interupsi datang.
  useEffect(() => {
    setMoodTimeline(null);
    setForceSpriteTimeline(undefined);
    const tl = tampil.timeline;
    if (!tl || tl.length === 0) return;

    const timers: number[] = [];
    for (const step of tl) {
      if (step.atMs <= 0) {
        setMoodTimeline(step.mood);
        setForceSpriteTimeline(step.forceSprite);
      } else {
        const id = window.setTimeout(() => {
          setMoodTimeline(step.mood);
          setForceSpriteTimeline(step.forceSprite);
        }, step.atMs);
        timers.push(id);
      }
    }

    return () => {
      for (const id of timers) window.clearTimeout(id);
    };
  }, [tampil.audioId, tampil.timeline, tokenKoreografi]);

  const moodAktif: MascotMood = moodTimeline ?? tampil.mood;
  const nada = NADA[moodAktif];
  const { cta } = tampil;

  function ketukKana() {
    const berikut = langkah === null ? 0 : langkah + 1;
    const entri = siklusKetukKana(data.kantong, data.transaksi, berikut);
    idleSudahTembakRef.current = false;
    setReaksiAktif(null);
    setLangkah(berikut);
    setKetukan((k) => k + 1);
    setTokenKoreografi((t) => t + 1);
    putarSuaraKana(entri.audioId);
  }

  function alihBisu() {
    setBisuKana(!bisu);
  }

  function alihTerbuka() {
    const baru = !terbuka;
    setTerbuka(baru);
    try {
      localStorage.setItem(KUNCI_TERBUKA_KANA, baru ? '1' : '0');
    } catch {
      // localStorage diblokir: status tetap jalan di memori.
    }
  }

  if (!terbuka) {
    return (
      <section
        id={ID_KARTU}
        aria-label="Kana, penasihat keuangan"
        data-kana-kartu="ringkas"
        data-kana-mood={moodAktif}
        data-kana-audio={tampil.audioId}
        data-kana-bicara={bicara ?? 'diam'}
        data-kana-bisu-status={bisu ? 'ya' : 'tidak'}
        className="flex items-center justify-between gap-2 rounded-2xl border border-garis bg-permukaan py-1 pr-2 pl-3"
      >
        <p className="flex min-w-0 items-center gap-2 text-sm">
          <span className="shrink-0 rounded-full bg-utama/10 px-2 py-0.5 text-[11px] font-semibold text-utama">Kana</span>
          <span className="truncate text-redup">Penasihat keuanganmu sedang bersembunyi.</span>
        </p>
        <button
          type="button"
          onClick={alihTerbuka}
          aria-expanded={false}
          aria-controls={ID_KARTU}
          aria-label="Tampilkan Kana"
          className="inline-flex min-h-11 shrink-0 items-center rounded-xl px-3 text-sm font-semibold text-utama transition-colors hover:bg-utama/10"
        >
          Tampilkan
        </button>
      </section>
    );
  }

  return (
    <section
      id={ID_KARTU}
      aria-label="Kana, penasihat keuangan"
      data-kana-kartu="terbuka"
      data-kana-mood={moodAktif}
      data-kana-audio={tampil.audioId}
      data-kana-bicara={bicara ?? 'diam'}
      data-kana-bisu-status={bisu ? 'ya' : 'tidak'}
      className={`flex items-stretch gap-2 overflow-hidden rounded-2xl border p-1.5 sm:gap-3 sm:p-2 ${nada.kartu}`}
    >
      <button
        type="button"
        data-kana-tombol=""
        onClick={ketukKana}
        aria-label="Ketuk Kana"
        className="flex min-h-[172px] w-[132px] shrink-0 cursor-pointer self-stretch overflow-hidden rounded-xl p-0 md:min-h-[196px] md:w-[156px]"
      >
        <KanaStage
          mood={moodAktif}
          ketukan={ketukan}
          bicara={bicara}
          isSpeaking={isSpeaking}
          forceSprite={forceSpriteTimeline}
        />
      </button>

      <div className="flex min-w-0 flex-1 flex-col justify-center py-1 pr-1 sm:pr-2">
        <div className="flex min-h-11 items-center gap-1">
          <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${nada.lencana}`}>Kana</span>
          {isSpeaking && (
            <span data-kana-suara="" aria-hidden="true" className={`kana-gelombang shrink-0 ${nada.judul}`}>
              <span />
              <span />
              <span />
              <span />
            </span>
          )}
          <button
            type="button"
            onClick={alihBisu}
            data-kana-bisu=""
            aria-label={bisu ? 'Nyalakan suara Kana' : 'Matikan suara Kana'}
            className="ml-auto inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl text-redup transition-colors hover:bg-tinta/5 hover:text-tinta"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 9v6h4l5 4V5L8 9H4z" />
              {bisu ? (
                <path d="M16 9l5 6M21 9l-5 6" />
              ) : (
                <>
                  <path d="M16.5 8.5a5 5 0 0 1 0 7" />
                  <path d="M19 6a8.5 8.5 0 0 1 0 12" />
                </>
              )}
            </svg>
          </button>
          <button
            type="button"
            onClick={alihTerbuka}
            aria-expanded={true}
            aria-controls={ID_KARTU}
            aria-label="Sembunyikan Kana"
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl text-redup transition-colors hover:bg-tinta/5 hover:text-tinta"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M6 15l6-6 6 6" />
            </svg>
          </button>
        </div>

        <button
          type="button"
          data-kana-gelembung=""
          onClick={ketukKana}
          className="-mt-1 block w-full cursor-pointer text-left"
        >
          <span className={`block text-[13px] leading-tight font-bold sm:text-sm ${nada.judul}`}>{tampil.headline}</span>
          <span data-kana-pesan="" className="mt-0.5 block text-xs leading-snug break-words text-tinta/90 sm:text-sm">
            {tampil.message}
          </span>
          {tampil.detailNote && (
            <span data-kana-detail="" className="mt-1 block text-[11px] leading-snug break-words text-redup">
              {tampil.detailNote}
            </span>
          )}
        </button>

        {cta && onPindahTab && (
          <button
            type="button"
            onClick={() => onPindahTab(cta.targetTab)}
            className="mt-1.5 inline-flex min-h-11 shrink-0 items-center self-start rounded-xl bg-utama px-3 text-xs font-semibold text-white transition-colors hover:bg-utama-gelap"
          >
            {cta.label}
          </button>
        )}
      </div>
    </section>
  );
}
