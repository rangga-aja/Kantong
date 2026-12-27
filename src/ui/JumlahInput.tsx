import { useId } from 'react';
import { digitRupiah, formatInputRupiah } from '../domain/money.ts';

interface Props {
  label: string;
  nilai: string;
  onUbah: (digit: string) => void;
  keterangan?: string;
  galat?: string | null;
  autoFocus?: boolean;
  disabled?: boolean;
}

export function JumlahInput({ label, nilai, onUbah, keterangan, galat, autoFocus, disabled }: Props) {
  const id = useId();
  const idKet = `${id}-ket`;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-tinta">
        {label}
      </label>
      <div className="flex min-h-11 items-center gap-2 rounded-xl border border-garis bg-permukaan px-3 py-2 focus-within:border-utama focus-within:ring-2 focus-within:ring-rempah">
        <span className="text-base font-semibold text-redup" aria-hidden="true">
          Rp
        </span>
        <input
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={formatInputRupiah(nilai)}
          onChange={(e) => onUbah(digitRupiah(e.target.value))}
          placeholder="0"
          autoFocus={autoFocus}
          disabled={disabled}
          aria-describedby={keterangan || galat ? idKet : undefined}
          aria-invalid={galat ? true : undefined}
          className="w-full min-w-0 bg-transparent text-right text-lg font-semibold tabular-nums text-tinta outline-none placeholder:text-redup disabled:opacity-60"
        />
      </div>
      {(keterangan || galat) && (
        <p id={idKet} className={galat ? 'mt-1.5 text-sm text-bahaya' : 'mt-1.5 text-sm text-redup'}>
          {galat ?? keterangan}
        </p>
      )}
    </div>
  );
}
