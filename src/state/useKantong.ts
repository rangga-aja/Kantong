import { useCallback, useEffect, useState } from 'react';
import { ambilSemua, type DataKantong } from '../data/db.ts';

export type Jalankan = <T>(aksi: () => Promise<T>) => Promise<T>;

export function pesanGalat(galat: unknown): string {
  return galat instanceof Error ? galat.message : 'Terjadi kesalahan. Coba lagi.';
}

export function useKantong() {
  const [data, setData] = useState<DataKantong | null>(null);
  const [galatMuat, setGalatMuat] = useState<string | null>(null);

  const muat = useCallback(async () => {
    try {
      setData(await ambilSemua());
      setGalatMuat(null);
    } catch (galat) {
      setGalatMuat(pesanGalat(galat));
    }
  }, []);

  useEffect(() => {
    void muat();
  }, [muat]);

  const jalankan: Jalankan = useCallback(
    async <T,>(aksi: () => Promise<T>): Promise<T> => {
      const hasil = await aksi();
      await muat();
      return hasil;
    },
    [muat],
  );

  return { data, galatMuat, muat, jalankan };
}
