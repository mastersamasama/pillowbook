jest.mock('expo-image-manipulator', () => ({
  manipulateAsync: jest.fn(),
  SaveFormat: { JPEG: 'jpeg' },
}));

import { manipulateAsync } from 'expo-image-manipulator';

import { buildScanTiles, pickFirstIsbn13, scanImageMultiPass } from '../barcodeScan';

beforeEach(() => {
  jest.clearAllMocks();
});

describe('buildScanTiles', () => {
  it('covers the four quadrants plus a centred 60% box', () => {
    const tiles = buildScanTiles(1000, 2000);
    expect(tiles).toHaveLength(5);
    // Top-left
    expect(tiles[0]).toEqual({ originX: 0, originY: 0, width: 500, height: 1000 });
    // Top-right
    expect(tiles[1]).toEqual({ originX: 500, originY: 0, width: 500, height: 1000 });
    // Bottom-left
    expect(tiles[2]).toEqual({ originX: 0, originY: 1000, width: 500, height: 1000 });
    // Bottom-right
    expect(tiles[3]).toEqual({ originX: 500, originY: 1000, width: 500, height: 1000 });
    // Centred 60%
    expect(tiles[4]).toEqual({ originX: 200, originY: 400, width: 600, height: 1200 });
  });

  it('floors fractional coordinates to integers', () => {
    const tiles = buildScanTiles(999, 999);
    for (const t of tiles) {
      expect(Number.isInteger(t.originX)).toBe(true);
      expect(Number.isInteger(t.originY)).toBe(true);
      expect(Number.isInteger(t.width)).toBe(true);
      expect(Number.isInteger(t.height)).toBe(true);
    }
  });
});

describe('pickFirstIsbn13', () => {
  it('returns the first valid ISBN-13 it sees', () => {
    expect(
      pickFirstIsbn13([
        { data: 'NOT-AN-ISBN' },
        { data: '4710265850008' }, // valid EAN-13 but not 978/979 → not ISBN
        { data: '9780261103573' }, // valid ISBN-13
        { data: '9780345391803' }, // also valid; never reached
      ]),
    ).toBe('9780261103573');
  });

  it('returns null when nothing matches', () => {
    expect(pickFirstIsbn13([{ data: 'price-tag' }, { data: '0123456789' }])).toBeNull();
  });

  it('returns null for an empty list', () => {
    expect(pickFirstIsbn13([])).toBeNull();
  });
});

describe('scanImageMultiPass', () => {
  const baseOpts = { uri: 'file:///photo.jpg', width: 1000, height: 2000 };

  it('returns immediately on a full-frame hit (no cropping)', async () => {
    const scanFromURL = jest.fn().mockResolvedValueOnce([{ data: '9780261103573' }]);
    const hit = await scanImageMultiPass({ ...baseOpts, scanFromURL });
    expect(hit).toBe('9780261103573');
    expect(scanFromURL).toHaveBeenCalledTimes(1);
    expect(manipulateAsync).not.toHaveBeenCalled();
  });

  it('falls through to tile scanning when full frame returns nothing', async () => {
    const scanFromURL = jest
      .fn()
      .mockResolvedValueOnce([]) // full frame
      .mockResolvedValueOnce([]) // top-left
      .mockResolvedValueOnce([{ data: '9780261103573' }]); // top-right — hit
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (manipulateAsync as any).mockResolvedValue({ uri: 'file:///crop.jpg', width: 1, height: 1 });
    const hit = await scanImageMultiPass({ ...baseOpts, scanFromURL });
    expect(hit).toBe('9780261103573');
    expect(scanFromURL).toHaveBeenCalledTimes(3);
    expect(manipulateAsync).toHaveBeenCalledTimes(2);
  });

  it('short-circuits as soon as a tile hits — skips the rest', async () => {
    const scanFromURL = jest
      .fn()
      .mockResolvedValueOnce([]) // full frame
      .mockResolvedValueOnce([{ data: '9780261103573' }]); // first tile — hit
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (manipulateAsync as any).mockResolvedValue({ uri: 'file:///crop.jpg', width: 1, height: 1 });
    const hit = await scanImageMultiPass({ ...baseOpts, scanFromURL });
    expect(hit).toBe('9780261103573');
    expect(scanFromURL).toHaveBeenCalledTimes(2);
    expect(manipulateAsync).toHaveBeenCalledTimes(1);
  });

  it('returns null after every tile misses', async () => {
    const scanFromURL = jest.fn().mockResolvedValue([]); // every call empty
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (manipulateAsync as any).mockResolvedValue({ uri: 'file:///crop.jpg', width: 1, height: 1 });
    const hit = await scanImageMultiPass({ ...baseOpts, scanFromURL });
    expect(hit).toBeNull();
    expect(scanFromURL).toHaveBeenCalledTimes(6); // 1 full + 5 tiles
    expect(manipulateAsync).toHaveBeenCalledTimes(5);
  });

  it('survives a thrown full-frame scan and still tries the tiles', async () => {
    const scanFromURL = jest
      .fn()
      .mockRejectedValueOnce(new Error('MLKit OOM'))
      .mockResolvedValueOnce([{ data: '9780261103573' }]); // first tile hit
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (manipulateAsync as any).mockResolvedValue({ uri: 'file:///crop.jpg', width: 1, height: 1 });
    const hit = await scanImageMultiPass({ ...baseOpts, scanFromURL });
    expect(hit).toBe('9780261103573');
    expect(scanFromURL).toHaveBeenCalledTimes(2);
  });

  it('skips a tile whose crop throws, then continues with the next', async () => {
    const scanFromURL = jest
      .fn()
      .mockResolvedValueOnce([]) // full frame
      .mockResolvedValueOnce([{ data: '9780261103573' }]); // 2nd tile hit
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (manipulateAsync as any)
      .mockRejectedValueOnce(new Error('crop OOM'))
      .mockResolvedValueOnce({ uri: 'file:///crop2.jpg', width: 1, height: 1 });
    const hit = await scanImageMultiPass({ ...baseOpts, scanFromURL });
    expect(hit).toBe('9780261103573');
    expect(scanFromURL).toHaveBeenCalledTimes(2);
    expect(manipulateAsync).toHaveBeenCalledTimes(2);
  });

  it('returns null without cropping when width/height are missing', async () => {
    const scanFromURL = jest.fn().mockResolvedValueOnce([]);
    const hit = await scanImageMultiPass({
      uri: 'file:///photo.jpg',
      width: 0,
      height: 0,
      scanFromURL,
    });
    expect(hit).toBeNull();
    expect(manipulateAsync).not.toHaveBeenCalled();
  });

  it('rejects non-ISBN-13 raw barcodes from MLKit (e.g. UPC-A on a price sticker)', async () => {
    const scanFromURL = jest.fn().mockResolvedValueOnce([{ data: '012345678905' }]); // UPC-A
    const hit = await scanImageMultiPass({ ...baseOpts, scanFromURL });
    expect(hit).toBeNull();
  });
});
