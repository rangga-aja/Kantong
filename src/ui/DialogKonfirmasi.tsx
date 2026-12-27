import { useEffect, useId, useRef, type ReactNode } from 'react';
import { tombolBahaya, tombolKedua, tombolUtama } from './gaya.ts';

interface Props {
  terbuka: boolean;
  judul: string;
  isi: ReactNode;
  labelBatal?: string;
  labelKonfirmasi: string;
  bahaya?: boolean;
  sibuk?: boolean;
  onBatal: () => void;
  onKonfirmasi: () => void;
}

export function DialogKonfirmasi({
  terbuka,
  judul,
  isi,
  labelBatal = 'Batal',
  labelKonfirmasi,
  bahaya,
  sibuk,
  onBatal,
  onKonfirmasi,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const idJudul = useId();
  const idIsi = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (terbuka && !dialog.open) dialog.showModal();
    if (!terbuka && dialog.open) dialog.close();
  }, [terbuka]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={idJudul}
      aria-describedby={idIsi}
      onCancel={(e) => {
        e.preventDefault();
        if (!sibuk) onBatal();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-garis bg-permukaan p-5 text-tinta"
    >
      <h2 id={idJudul} className="font-display text-xl font-bold">
        {judul}
      </h2>
      <div id={idIsi} className="mt-2 text-sm leading-relaxed text-redup">
        {isi}
      </div>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onBatal} disabled={sibuk} className={tombolKedua}>
          {labelBatal}
        </button>
        <button type="button" onClick={onKonfirmasi} disabled={sibuk} className={bahaya ? tombolBahaya : tombolUtama}>
          {sibuk ? 'Memproses...' : labelKonfirmasi}
        </button>
      </div>
    </dialog>
  );
}
