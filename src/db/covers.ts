// Default (web) cover handling: keep data URIs / remote URLs as-is (stored inline).
// Native uses covers.native.ts to write uploaded images to the filesystem.

export async function materializeCover(_bookId: string, uri?: string): Promise<string | undefined> {
  return uri;
}
