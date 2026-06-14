// Save a book cover to the device photo library. Covers come in three shapes — a remote http(s)
// URL, an inlined `data:` URI (base64), or an on-device `file:` URI (materialized covers) — and
// MediaLibrary.saveToLibraryAsync needs a local file, so we normalize to a cache file first.
//
// Native-only: the modules are dynamically imported (same pattern as backup.ts) so the web bundle
// never pulls expo-file-system / expo-media-library. On web this returns a graceful failure.

export interface SaveResult {
  ok: boolean;
  /** Present when ok=false — a short reason for logging (not shown verbatim to the user). */
  error?: string;
}

function extFor(uri: string, mime?: string): string {
  const m = (mime ?? '').toLowerCase();
  if (m.includes('png')) return 'png';
  if (m.includes('webp')) return 'webp';
  if (m.includes('gif')) return 'gif';
  if (/\.png(\?|$)/i.test(uri)) return 'png';
  if (/\.webp(\?|$)/i.test(uri)) return 'webp';
  return 'jpg';
}

export async function saveCoverToLibrary(uri: string): Promise<SaveResult> {
  if (!uri) return { ok: false, error: 'empty-uri' };
  try {
    const FileSystem = await import('expo-file-system/legacy');
    // SDK 56 deprecated the function-style API on the package root (it warns + no-ops); the working
    // function-style saveToLibraryAsync / requestPermissionsAsync live under the /legacy subpath.
    const MediaLibrary = await import('expo-media-library/legacy');

    let localUri = uri;

    if (uri.startsWith('data:')) {
      // data:[<mime>];base64,<payload>
      const match = /^data:([^;]+);base64,(.*)$/s.exec(uri);
      if (!match) return { ok: false, error: 'bad-data-uri' };
      const path = `${FileSystem.cacheDirectory}cover-${Date.now()}.${extFor(uri, match[1])}`;
      await FileSystem.writeAsStringAsync(path, match[2], { encoding: FileSystem.EncodingType.Base64 });
      localUri = path;
    } else if (!uri.startsWith('file:')) {
      // remote http(s) — download into cache
      const path = `${FileSystem.cacheDirectory}cover-${Date.now()}.${extFor(uri)}`;
      const res = await FileSystem.downloadAsync(uri, path);
      localUri = res.uri;
    }

    // Saving to the library doesn't require permission on Android 10+, but request best-effort so
    // older OS versions (and iOS) still work. A denial isn't fatal to the request itself.
    try {
      await MediaLibrary.requestPermissionsAsync();
    } catch {
      /* permission module may be unavailable in some envs — fall through to the save attempt */
    }
    await MediaLibrary.saveToLibraryAsync(localUri);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
