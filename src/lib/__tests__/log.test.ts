/**
 * @jest-environment jsdom
 */
jest.mock('react-native', () => ({ Platform: { OS: 'web' } }));

import AsyncStorage from '@react-native-async-storage/async-storage';

import { __resetLogForTests, clearLog, exportLog, getLog, logError, logInfo, logWarn } from '../log';

beforeEach(async () => {
  __resetLogForTests();
  await AsyncStorage.clear();
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
});

describe('log buffer', () => {
  it('logError appends to buffer synchronously', async () => {
    logError('test', new Error('boom'));
    const entries = await getLog();
    expect(entries).toHaveLength(1);
    expect(entries[0].level).toBe('error');
    expect(entries[0].source).toBe('test');
    expect(entries[0].message).toBe('boom');
    expect(entries[0].stack).toBeDefined();
  });

  it('logWarn and logInfo use the right levels', async () => {
    logWarn('w', 'warn-msg');
    logInfo('i', 'info-msg');
    const entries = await getLog();
    expect(entries.map((e) => e.level)).toEqual(['warn', 'info']);
  });

  it('handles non-Error values gracefully', async () => {
    logError('a', 'string-error');
    logError('b', { code: 42 });
    logError('c', null);
    const entries = await getLog();
    expect(entries.map((e) => e.message)).toEqual(['string-error', '{"code":42}', 'null']);
  });

  it('caps the buffer at 200 entries (ring behaviour)', async () => {
    for (let i = 0; i < 250; i++) logError('loop', `msg-${i}`);
    const entries = await getLog();
    expect(entries).toHaveLength(200);
    expect(entries[0].message).toBe('msg-50');
    expect(entries[199].message).toBe('msg-249');
  });

  it('clearLog empties the buffer and storage', async () => {
    logError('x', 'one');
    await clearLog();
    const entries = await getLog();
    expect(entries).toEqual([]);
    expect(await AsyncStorage.getItem('book-catalogue.errlog.v1')).toBeNull();
  });

  it('debounced flush writes to AsyncStorage after the timer fires', async () => {
    logError('x', 'one');
    logError('y', 'two');
    jest.advanceTimersByTime(300);
    // setItem returns a microtask-resolved promise; drain it.
    await Promise.resolve();
    await Promise.resolve();
    const raw = await AsyncStorage.getItem('book-catalogue.errlog.v1');
    expect(raw).toBeTruthy();
    const stored = JSON.parse(raw as string);
    expect(stored).toHaveLength(2);
  });

  it('rehydrates from AsyncStorage on first read after a fresh module', async () => {
    await AsyncStorage.setItem(
      'book-catalogue.errlog.v1',
      JSON.stringify([{ ts: 't', level: 'error', source: 's', message: 'persisted' }]),
    );
    __resetLogForTests();
    const entries = await getLog();
    expect(entries).toHaveLength(1);
    expect(entries[0].message).toBe('persisted');
  });

  it('does not overwrite a live in-memory entry with a stale persisted batch', async () => {
    await AsyncStorage.setItem(
      'book-catalogue.errlog.v1',
      JSON.stringify([{ ts: 't', level: 'error', source: 's', message: 'old' }]),
    );
    __resetLogForTests();
    logError('fresh', 'new');
    const entries = await getLog();
    // Live entry stays; old persisted batch is NOT adopted because buffer was non-empty.
    expect(entries.map((e) => e.message)).toEqual(['new']);
  });
});

describe('exportLog (web)', () => {
  it('creates a blob, clicks anchor, revokes URL', async () => {
    logError('x', 'one');
    await Promise.resolve();

    const created: HTMLAnchorElement[] = [];
    const origCreate = document.createElement.bind(document);
    jest.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      const el = origCreate(tag) as HTMLAnchorElement;
      if (tag === 'a') {
        created.push(el);
        el.click = jest.fn();
        el.remove = jest.fn();
      }
      return el;
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (URL as any).createObjectURL = jest.fn(() => 'blob:log');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (URL as any).revokeObjectURL = jest.fn();

    const shared = await exportLog();

    expect(shared).toBe(true);
    expect(created).toHaveLength(1);
    expect(created[0].click).toHaveBeenCalled();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:log');
  });
});
