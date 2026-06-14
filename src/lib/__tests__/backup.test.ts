/**
 * @jest-environment jsdom
 */
// Backup.ts has a web branch that touches Blob/URL/document.createElement — jsdom gives us
// all three. Native branches (expo-file-system / expo-sharing) require expo-document-picker
// + a file-system mock; they are exercised by lib-mocks below to drive coverage.

jest.mock('react-native', () => ({ Platform: { OS: 'web' } }));

jest.mock('expo-document-picker', () => ({
  getDocumentAsync: jest.fn(),
}));

import * as DocumentPicker from 'expo-document-picker';

import { exportBackup, importBackup } from '../backup';
import { createBook, getSnapshot, resetAll } from '@/db/store';

beforeEach(async () => {
  await resetAll();
  jest.clearAllMocks();
});

describe('exportBackup (web)', () => {
  it('creates a download link, clicks it, and revokes the object URL', async () => {
    const created: HTMLAnchorElement[] = [];
    const origCreate = document.createElement.bind(document);
    jest.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      const el = origCreate(tag) as HTMLAnchorElement;
      if (tag === 'a') {
        created.push(el);
        // Stub click and remove so we don't actually navigate.
        el.click = jest.fn();
        el.remove = jest.fn();
      }
      return el;
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (URL as any).createObjectURL = jest.fn(() => 'blob:mock');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (URL as any).revokeObjectURL = jest.fn();

    await exportBackup();

    expect(URL.createObjectURL).toHaveBeenCalled();
    expect(created).toHaveLength(1);
    expect(created[0].click).toHaveBeenCalled();
    expect(created[0].remove).toHaveBeenCalled();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock');
  });
});

describe('importBackup', () => {
  it('returns {ok:false} when the picker is canceled', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (DocumentPicker.getDocumentAsync as any).mockResolvedValue({ canceled: true });
    const res = await importBackup();
    expect(res.ok).toBe(false);
  });

  it('returns {ok:false} when no assets returned', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (DocumentPicker.getDocumentAsync as any).mockResolvedValue({ canceled: false, assets: [] });
    const res = await importBackup();
    expect(res.ok).toBe(false);
  });

  it('rejects invalid backup payload (not a database)', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (DocumentPicker.getDocumentAsync as any).mockResolvedValue({ canceled: false, assets: [{ uri: 'blob:mock' }] });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any).fetch = jest.fn(() => Promise.resolve({ text: () => Promise.resolve('null') }));
    const res = await importBackup();
    expect(res.ok).toBe(false);
    expect(res.error).toBeDefined();
  });

  it('rejects malformed JSON', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (DocumentPicker.getDocumentAsync as any).mockResolvedValue({ canceled: false, assets: [{ uri: 'blob:mock' }] });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any).fetch = jest.fn(() => Promise.resolve({ text: () => Promise.resolve('not-json') }));
    const res = await importBackup();
    expect(res.ok).toBe(false);
    expect(res.error).toBe('Could not parse backup file');
  });

  it('rejects non-database structured JSON', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (DocumentPicker.getDocumentAsync as any).mockResolvedValue({ canceled: false, assets: [{ uri: 'blob:mock' }] });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any).fetch = jest.fn(() =>
      Promise.resolve({ text: () => Promise.resolve(JSON.stringify({ unrelated: true })) }),
    );
    const res = await importBackup();
    expect(res.ok).toBe(false);
    expect(res.error).toBe('Invalid backup file');
  });

  it('imports a valid database payload and replaces the store', async () => {
    createBook({ title: 'Old' });
    const newDb = {
      version: 1,
      books: [
        {
          id: 'b1',
          uuid: 'u',
          title: 'Imported',
          rating: 0,
          read: false,
          signed: false,
          authorIds: [],
          series: [],
          bookshelfIds: [],
          dateAdded: 'd',
          lastUpdate: 'd',
        },
      ],
      authors: [],
      series: [],
      bookshelves: [],
      settings: getSnapshot().settings,
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (DocumentPicker.getDocumentAsync as any).mockResolvedValue({ canceled: false, assets: [{ uri: 'blob:mock' }] });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any).fetch = jest.fn(() =>
      Promise.resolve({ text: () => Promise.resolve(JSON.stringify(newDb)) }),
    );
    const res = await importBackup();
    expect(res.ok).toBe(true);
    expect(res.books).toBe(1);
    expect(getSnapshot().books[0].title).toBe('Imported');
  });

  it('routes a legacy 28-col CSV to the additive merge path', async () => {
    // Preload one existing book so we can verify the merge is additive (not replace).
    createBook({ title: 'Kept' });
    const csv =
      '"_id","author_details","title","isbn","publisher","date_published","rating","bookshelf_id","bookshelf","read","series_details","pages","notes","list_price","anthology","location","read_start","read_end","format","signed","loaned_to","anthology_titles","description","genre","language","date_added","last_update_date","book_uuid",\n' +
      '"1","Tolkien, J. R. R.|","The Hobbit","9780261103573","HarperCollins","1937","5","1,","Fiction,","1","The Hobbit (1)|01","310","","","0","","","","Paperback","0","","","","Fantasy","en","2020-01-01","2020-01-02","uuid-hobbit-csv",\n';
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (DocumentPicker.getDocumentAsync as any).mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'blob:mock', name: 'Export.csv' }],
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any).fetch = jest.fn(() => Promise.resolve({ text: () => Promise.resolve(csv) }));
    const res = await importBackup();
    expect(res.ok).toBe(true);
    expect(res.format).toBe('csv');
    expect(res.added?.books).toBe(1);
    expect(res.added?.bookshelves).toBe(1);
    const snap = getSnapshot();
    expect(snap.books.map((b) => b.title).sort()).toEqual(['Kept', 'The Hobbit']);
    expect(snap.bookshelves.find((s) => s.name === 'Fiction')).toBeDefined();
  });

  it('coerces null sibling arrays so a hand-edited backup does not crash downstream consumers', async () => {
    const truncated = {
      version: 1,
      books: [
        {
          id: 'b1',
          uuid: 'u',
          title: 'Imported',
          rating: 0,
          read: false,
          signed: false,
          authorIds: [],
          series: [],
          bookshelfIds: [],
          dateAdded: 'd',
          lastUpdate: 'd',
        },
      ],
      // these three are explicitly null — without coercion, replaceAll's spread would write null
      // into state.authors/series/bookshelves and the next buildSections call would throw.
      authors: null,
      series: null,
      bookshelves: null,
      settings: getSnapshot().settings,
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (DocumentPicker.getDocumentAsync as any).mockResolvedValue({ canceled: false, assets: [{ uri: 'blob:mock' }] });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any).fetch = jest.fn(() =>
      Promise.resolve({ text: () => Promise.resolve(JSON.stringify(truncated)) }),
    );
    const res = await importBackup();
    expect(res.ok).toBe(true);
    expect(getSnapshot().authors).toEqual([]);
    expect(getSnapshot().series).toEqual([]);
    expect(getSnapshot().bookshelves).toEqual([]);
  });
});
