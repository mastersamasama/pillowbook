// Native cover handling: write uploaded base64 data URIs to the filesystem and return a
// file:// path, so large base64 never lands in the SQLite rows. Remote/file URLs pass through.

import * as FileSystem from 'expo-file-system/legacy';

const DIR = `${FileSystem.documentDirectory}covers/`;

async function ensureDir() {
  const info = await FileSystem.getInfoAsync(DIR);
  if (!info.exists) await FileSystem.makeDirectoryAsync(DIR, { intermediates: true });
}

export async function materializeCover(bookId: string, uri?: string): Promise<string | undefined> {
  if (!uri || !uri.startsWith('data:')) return uri;
  const m = /^data:([^;]+);base64,(.*)$/s.exec(uri);
  if (!m) return uri;
  await ensureDir();
  const ext = m[1].includes('png') ? 'png' : m[1].includes('webp') ? 'webp' : 'jpg';
  const path = `${DIR}${bookId}-${Date.now()}.${ext}`;
  await FileSystem.writeAsStringAsync(path, m[2], { encoding: FileSystem.EncodingType.Base64 });
  return path;
}
