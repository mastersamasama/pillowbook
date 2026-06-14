// Multi-pass barcode scan for still images.
//
// Why this exists: MLKit BarcodeScanner (which `expo-camera`'s `scanFromURLAsync` wraps on
// Android) internally downsamples large input images and applies a single-pass detection
// against the entire frame. A photo of a book with the EAN-13 in a corner — common when the
// user holds the phone in landscape and the barcode lives in the top-left — produces a
// barcode that occupies maybe 5 % of the source frame. After MLKit's downsample the EAN's
// 95 modules can land at < 1 px / module and the decode fails.
//
// Industry recipe (TikTok / WeChat / Google Lens): try the full frame first, then crop into
// a fan of ROI tiles (quadrants + a centred 60 % rectangle) and re-run the decoder on each.
// The first valid ISBN-13 wins. Adds ~50–150 ms when the corner case fires, free when the
// full-frame pass succeeds.

// `manipulateAsync` is marked deprecated in expo-image-manipulator 56.x in favour of
// `useImageManipulator` (a React hook) — that's the wrong shape here since this helper runs
// outside a component. The function-form remains supported across SDK 56; revisit when SDK
// 57 ships the imperative replacement.
// eslint-disable-next-line @typescript-eslint/no-deprecated
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';

import { logError } from './log';
import { isbn13Schema, safeParse } from './validate';

export type IsbnBarcodeType = 'ean13' | 'ean8' | 'upc_a' | 'upc_e';
export const ISBN_BARCODE_TYPES: IsbnBarcodeType[] = ['ean13', 'ean8', 'upc_a', 'upc_e'];

export interface BarcodeCandidate {
  data: string;
}

/** scanFromURLAsync shape from expo-camera. Injected so the helper stays test-friendly.
 *  Type matches expo-camera's `BarcodeType[]` (mutable) so call sites can pass it directly. */
export type ScanFromURLAsync = (
  uri: string,
  types: IsbnBarcodeType[],
) => Promise<BarcodeCandidate[]>;

export interface TileSpec {
  originX: number;
  originY: number;
  width: number;
  height: number;
}

/** Five-tile ROI fan: four quadrants + a centred 60 % box. Each tile is the largest crop
 *  that can still place the centre of the original image somewhere inside its window, so
 *  even a slightly off-centre barcode is fully contained by at least one tile. */
export function buildScanTiles(width: number, height: number): TileSpec[] {
  const w2 = Math.floor(width / 2);
  const h2 = Math.floor(height / 2);
  const cw = Math.floor(width * 0.6);
  const ch = Math.floor(height * 0.6);
  return [
    { originX: 0, originY: 0, width: w2, height: h2 }, // top-left
    { originX: width - w2, originY: 0, width: w2, height: h2 }, // top-right
    { originX: 0, originY: height - h2, width: w2, height: h2 }, // bottom-left
    { originX: width - w2, originY: height - h2, width: w2, height: h2 }, // bottom-right
    { originX: Math.floor((width - cw) / 2), originY: Math.floor((height - ch) / 2), width: cw, height: ch }, // centre-60
  ];
}

/** Filter raw candidates to ISBN-13 hits only. Exported so callers can apply the same gate
 *  to live-camera detections. */
export function pickFirstIsbn13(candidates: BarcodeCandidate[]): string | null {
  for (const c of candidates) {
    const r = safeParse(isbn13Schema, c.data);
    if (r.success) return r.output;
  }
  return null;
}

export interface ScanMultiPassOptions {
  uri: string;
  width: number;
  height: number;
  scanFromURL: ScanFromURLAsync;
}

/** Try the full image first, then each ROI tile. Returns the first valid ISBN-13. */
export async function scanImageMultiPass({
  uri,
  width,
  height,
  scanFromURL,
}: ScanMultiPassOptions): Promise<string | null> {
  // Pass 1 — full frame. This is what worked before the helper existed; we keep it as the
  // fast path because most well-framed photos decode here in one go.
  try {
    const hit = pickFirstIsbn13(await scanFromURL(uri, [...ISBN_BARCODE_TYPES]));
    if (hit) return hit;
  } catch (e) {
    // A throw from MLKit (bad file, OOM on a huge image, etc.) is *not* fatal — we may still
    // succeed on a cropped tile. Log and keep going.
    logError('scanImageMultiPass.fullFrame', e, { uri });
  }

  // Pass 2 — five ROI tiles.
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return null;
  }
  const tiles = buildScanTiles(width, height);
  for (const tile of tiles) {
    let cropUri: string;
    try {
      // eslint-disable-next-line @typescript-eslint/no-deprecated
      const cropped = await manipulateAsync(uri, [{ crop: tile }], {
        compress: 1,
        format: SaveFormat.JPEG,
      });
      cropUri = cropped.uri;
    } catch (e) {
      logError('scanImageMultiPass.crop', e, { tile });
      continue;
    }
    try {
      const hit = pickFirstIsbn13(await scanFromURL(cropUri, [...ISBN_BARCODE_TYPES]));
      if (hit) return hit;
    } catch (e) {
      logError('scanImageMultiPass.tile', e, { tile });
    }
  }
  return null;
}
