import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import type { Backup } from '../domain/backup.ts';
import { tanggalLokal } from '../domain/ledger.ts';

export interface HasilEksporBackup {
  namaBerkas: string;
  cara: 'unduh' | 'bagikan';
}

export async function eksporBackupJson(backup: Backup): Promise<HasilEksporBackup> {
  const namaBerkas = `kantong-backup-${tanggalLokal()}.json`;
  const teks = JSON.stringify(backup, null, 2);

  if (!Capacitor.isNativePlatform()) {
    const blob = new Blob([teks], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    try {
      const tautan = document.createElement('a');
      tautan.href = url;
      tautan.download = namaBerkas;
      document.body.appendChild(tautan);
      tautan.click();
      tautan.remove();
    } finally {
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    return { namaBerkas, cara: 'unduh' };
  }

  const { uri } = await Filesystem.writeFile({
    path: namaBerkas,
    data: teks,
    directory: Directory.Cache,
    encoding: Encoding.UTF8,
  });
  await Share.share({
    title: `Cadangan Kantong ${tanggalLokal()}`,
    text: `Cadangan data Kantong ${namaBerkas}`,
    files: [uri],
    dialogTitle: 'Simpan atau bagikan cadangan Kantong',
  });
  return { namaBerkas, cara: 'bagikan' };
}
