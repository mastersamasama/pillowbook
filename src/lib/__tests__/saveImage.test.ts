import { saveCoverToLibrary } from '../saveImage';

const writeAsStringAsync = jest.fn();
const downloadAsync = jest.fn();
const saveToLibraryAsync = jest.fn();
const requestPermissionsAsync = jest.fn();

jest.mock('expo-file-system/legacy', () => ({
  cacheDirectory: 'file:///cache/',
  EncodingType: { Base64: 'base64' },
  writeAsStringAsync: (...a: unknown[]) => writeAsStringAsync(...a),
  downloadAsync: (...a: unknown[]) => downloadAsync(...a),
}));
jest.mock('expo-media-library/legacy', () => ({
  requestPermissionsAsync: (...a: unknown[]) => requestPermissionsAsync(...a),
  saveToLibraryAsync: (...a: unknown[]) => saveToLibraryAsync(...a),
}));

beforeEach(() => {
  jest.clearAllMocks();
  downloadAsync.mockResolvedValue({ uri: 'file:///cache/dl.jpg' });
  requestPermissionsAsync.mockResolvedValue({ granted: true });
  saveToLibraryAsync.mockResolvedValue(undefined);
});

describe('saveCoverToLibrary', () => {
  it('rejects an empty uri without touching native modules', async () => {
    const r = await saveCoverToLibrary('');
    expect(r.ok).toBe(false);
    expect(saveToLibraryAsync).not.toHaveBeenCalled();
  });

  it('saves a file:// uri directly (no download / no write)', async () => {
    const r = await saveCoverToLibrary('file:///docs/covers/x.jpg');
    expect(r.ok).toBe(true);
    expect(downloadAsync).not.toHaveBeenCalled();
    expect(writeAsStringAsync).not.toHaveBeenCalled();
    expect(saveToLibraryAsync).toHaveBeenCalledWith('file:///docs/covers/x.jpg');
  });

  it('downloads a remote http(s) cover into cache then saves it', async () => {
    const r = await saveCoverToLibrary('https://example.com/cover.png');
    expect(r.ok).toBe(true);
    expect(downloadAsync).toHaveBeenCalledTimes(1);
    expect(saveToLibraryAsync).toHaveBeenCalledWith('file:///cache/dl.jpg');
  });

  it('writes a data: uri to a cache file (decoding base64) then saves it', async () => {
    const r = await saveCoverToLibrary('data:image/png;base64,AAAA');
    expect(r.ok).toBe(true);
    expect(writeAsStringAsync).toHaveBeenCalledTimes(1);
    const [, payload, opts] = writeAsStringAsync.mock.calls[0];
    expect(payload).toBe('AAAA');
    expect(opts).toEqual({ encoding: 'base64' });
    expect(saveToLibraryAsync).toHaveBeenCalled();
  });

  it('rejects a malformed data: uri', async () => {
    const r = await saveCoverToLibrary('data:not-base64-here');
    expect(r.ok).toBe(false);
    expect(saveToLibraryAsync).not.toHaveBeenCalled();
  });

  it('returns ok:false when the native save throws (no crash)', async () => {
    saveToLibraryAsync.mockRejectedValueOnce(new Error('denied'));
    const r = await saveCoverToLibrary('file:///docs/x.jpg');
    expect(r.ok).toBe(false);
    expect(r.error).toContain('denied');
  });

  it('still saves even if the permission request throws', async () => {
    requestPermissionsAsync.mockRejectedValueOnce(new Error('no module'));
    const r = await saveCoverToLibrary('file:///docs/x.jpg');
    expect(r.ok).toBe(true);
    expect(saveToLibraryAsync).toHaveBeenCalled();
  });
});
