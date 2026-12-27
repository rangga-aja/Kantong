import { useCallback, useEffect, useRef, useState } from 'react';
import { App as AplikasiNative } from '@capacitor/app';
import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import {
  muatConfigAuto,
  muatTemaAdaptif,
  pasangListenerNotifikasi,
  prosesAntreanNotif,
  sinkronConfigKeNative,
  terapkanTemaAdaptif,
} from './data/notifBridge.ts';
import { useKantong } from './state/useKantong.ts';
import { AdvisorCard } from './ui/AdvisorCard.tsx';
import { BagiUangScreen } from './ui/BagiUangScreen.tsx';
import { pramuatAsetKana } from './ui/KanaStage.tsx';
import { picuReaksiKana } from './ui/kanaAudio.ts';
import { KantongScreen } from './ui/KantongScreen.tsx';
import { PengaturanScreen } from './ui/PengaturanScreen.tsx';
import { RiwayatScreen } from './ui/RiwayatScreen.tsx';

type Tab = 'kantong' | 'bagi' | 'riwayat' | 'pengaturan';

const NAV: { id: Tab; label: string }[] = [
  { id: 'kantong', label: 'Kantong' },
  { id: 'bagi', label: 'Bagi Uang' },
  { id: 'riwayat', label: 'Riwayat' },
  { id: 'pengaturan', label: 'Pengaturan' },
];

function IkonNav({ id }: { id: Tab }) {
  const kelas = 'h-5 w-5';
  const umum = {
    className: kelas,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.9,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };
  if (id === 'kantong') {
    return (
      <svg {...umum}>
        <path d="M4 9.5A2.5 2.5 0 0 1 6.5 7h11A2.5 2.5 0 0 1 20 9.5v7A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5z" />
        <path d="M4 11h16" />
        <path d="M15 15h2" />
      </svg>
    );
  }
  if (id === 'bagi') {
    return (
      <svg {...umum}>
        <path d="M5 12h14" />
        <path d="M9 8l-4 4 4 4" />
        <path d="M15 8l4 4-4 4" />
      </svg>
    );
  }
  if (id === 'riwayat') {
    return (
      <svg {...umum}>
        <circle cx="12" cy="12" r="8" />
        <path d="M12 8v4l3 2" />
      </svg>
    );
  }
  return (
    <svg {...umum}>
      <path d="M4 8h10" />
      <circle cx="17" cy="8" r="2.2" />
      <path d="M20 16H10" />
      <circle cx="7" cy="16" r="2.2" />
    </svg>
  );
}

export default function App() {
  const { data, galatMuat, muat, jalankan } = useKantong();
  const [tab, setTab] = useState<Tab>('kantong');
  const [fallbackVersion, setFallbackVersion] = useState(0);
  const tabRef = useRef<Tab>(tab);

  const onUbahFallback = useCallback(() => {
    setFallbackVersion((v) => v + 1);
  }, []);

  const dataSiap = data !== null;

  useEffect(() => {
    tabRef.current = tab;
  }, [tab]);

  useEffect(() => {
    pramuatAsetKana();
    void terapkanTemaAdaptif(muatTemaAdaptif()).catch(() => {});
  }, []);

  useEffect(() => {
    if (!dataSiap) return;
    let aktif = true;
    let appListener: PluginListenerHandle | undefined;
    let lepasNotif: (() => Promise<void>) | undefined;

    async function tarikAntrean() {
      try {
        const hasil = await prosesAntreanNotif();
        if (!aktif || !hasil) return;
        if (hasil.tercatat > 0) {
          await muat();
        }
        if (hasil.jatuhKeFallback > 0 || hasil.tercatat > 0) {
          setFallbackVersion((v) => v + 1);
        }
        if (hasil.tercatatMasuk > 0) {
          picuReaksiKana('kaget_masuk');
        } else if (hasil.tercatatKeluar > 0) {
          picuReaksiKana('kaget_keluar');
        } else if (hasil.jatuhKeFallback > 0) {
          picuReaksiKana('auto_gagal');
        }
      } catch {
        // Abaikan galat latar belakang agar tidak mengganggu UI utama
      }
    }

    void (async () => {
      await sinkronConfigKeNative(muatConfigAuto()).catch(() => {});
      if (aktif) await tarikAntrean();
    })();

    if (Capacitor.isNativePlatform()) {
      void AplikasiNative.addListener('appStateChange', ({ isActive }) => {
        if (!isActive) return;
        void (async () => {
          await sinkronConfigKeNative(muatConfigAuto()).catch(() => {});
          await terapkanTemaAdaptif(muatTemaAdaptif()).catch(() => {});
          if (aktif) await tarikAntrean();
        })();
      }).then((handle) => {
        if (aktif) appListener = handle;
        else void handle.remove();
      });
    }

    void pasangListenerNotifikasi(() => {
      void tarikAntrean();
    }).then((lepas) => {
      if (aktif) lepasNotif = lepas;
      else void lepas();
    });

    return () => {
      aktif = false;
      void appListener?.remove();
      void lepasNotif?.();
    };
  }, [dataSiap, muat]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let aktif = true;
    let listener: PluginListenerHandle | undefined;

    void AplikasiNative.addListener('backButton', () => {
      const dialog = document.querySelector<HTMLDialogElement>('dialog[open]');
      if (dialog) {
        dialog.dispatchEvent(new Event('cancel', { bubbles: true, cancelable: true }));
        return;
      }
      if (tabRef.current !== 'kantong') {
        setTab('kantong');
        return;
      }
      void AplikasiNative.exitApp();
    }).then((hasil) => {
      if (aktif) listener = hasil;
      else void hasil.remove();
    });

    return () => {
      aktif = false;
      void listener?.remove();
    };
  }, []);

  return (
    <div className="flex min-h-dvh flex-col bg-kertas text-tinta">
      <header className="border-b border-garis bg-kertas pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex w-full max-w-4xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2">
            <img src="./logo.svg" alt="" width={28} height={28} className="rounded-lg" />
            <span className="font-display text-xl font-bold tracking-tight">Kantong</span>
          </div>
          <span className="text-xs font-medium text-redup">Offline · IDR</span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 pt-5 pb-28 sm:pt-7">
        {galatMuat && !data ? (
          <div
            role="alert"
            className="rounded-2xl border border-bahaya/30 bg-bahaya-muda p-4 text-sm text-bahaya"
          >
            <p>Gagal memuat data: {galatMuat}</p>
            <button
              type="button"
              className="mt-2 inline-flex min-h-11 items-center rounded-xl bg-bahaya px-4 text-sm font-semibold text-white"
              onClick={() => void muat()}
            >
              Coba Lagi
            </button>
          </div>
        ) : !data ? (
          <p role="status" className="py-16 text-center text-sm text-redup">
            Memuat data...
          </p>
        ) : (
          <>
            <div className="mb-5">
              <AdvisorCard
                data={data}
                tabAktif={tab}
                onPindahTab={(target) => setTab(target === 'bagiUang' ? 'bagi' : 'pengaturan')}
              />
            </div>
            {tab === 'kantong' ? (
              <KantongScreen
                data={data}
                jalankan={jalankan}
                fallbackVersion={fallbackVersion}
                onUbahFallback={onUbahFallback}
              />
            ) : tab === 'bagi' ? (
              <BagiUangScreen data={data} jalankan={jalankan} />
            ) : tab === 'riwayat' ? (
              <RiwayatScreen data={data} jalankan={jalankan} />
            ) : (
              <PengaturanScreen
                data={data}
                jalankan={jalankan}
                onUbahFallback={onUbahFallback}
              />
            )}
          </>
        )}
      </main>

      <nav
        aria-label="Navigasi utama"
        className="fixed inset-x-0 bottom-0 z-20 border-t border-garis bg-permukaan pb-[env(safe-area-inset-bottom)]"
      >
        <div className="mx-auto grid w-full max-w-4xl grid-cols-4">
          {NAV.map((item) => {
            const aktif = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                aria-current={aktif ? 'page' : undefined}
                className={`flex min-h-16 flex-col items-center justify-center gap-1 px-1 py-1.5 text-xs font-semibold transition-colors ${
                  aktif ? 'text-utama' : 'text-redup hover:text-tinta'
                }`}
              >
                <span
                  className={`flex h-7 w-12 items-center justify-center rounded-full ${
                    aktif ? 'bg-utama/10' : ''
                  }`}
                >
                  <IkonNav id={item.id} />
                </span>
                {item.label}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
