import AsyncStorage from '@react-native-async-storage/async-storage';

import { loadDb, persistDb, persistSettings } from '../persistence';
import { type Database } from '../types';

const KEY = 'book-catalogue.db.v1';

const sampleDb: Database = {
  version: 1,
  books: [],
  authors: [],
  series: [],
  bookshelves: [],
  settings: {
    quickAdd: false,
    language: 'system',
    themePref: 'system',
    defaultSort: 'title',
    defaultGroup: 'none',
    cardPreset: 'detailed',
    cardFields: { cover: true, authors: true, series: true, meta: true, rating: true, read: true, shelves: true },
    collapsedAuthors: [],
    collapsedSeries: [],
    lockedShelfIds: [],
  },
};

beforeEach(async () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (AsyncStorage as any).__reset?.();
});

describe('persistence (web)', () => {
  it('loadDb returns null when nothing has been persisted', async () => {
    const loaded = await loadDb();
    expect(loaded).toBeNull();
  });

  it('persistDb writes JSON and loadDb reads it back', async () => {
    await persistDb(sampleDb);
    const stored = await AsyncStorage.getItem(KEY);
    expect(typeof stored).toBe('string');
    const loaded = await loadDb();
    expect(loaded).toEqual(sampleDb);
  });

  it('overwrites existing payload on re-persist', async () => {
    await persistDb(sampleDb);
    const mutated: Database = { ...sampleDb, version: 2 };
    await persistDb(mutated);
    const loaded = await loadDb();
    expect(loaded?.version).toBe(2);
  });

  it('persistSettings updates only the settings slice without losing books', async () => {
    const withBooks: Database = {
      ...sampleDb,
      books: [
        {
          id: 'b1',
          uuid: 'u',
          title: 'Untouched',
          rating: 0,
          read: false,
          signed: false,
          authorIds: [],
          series: [],
          bookshelfIds: [],
          dateAdded: 't',
          lastUpdate: 't',
        },
      ],
    };
    await persistDb(withBooks);
    await persistSettings({ ...sampleDb.settings, lockedShelfIds: ['bs_X'] });
    const loaded = await loadDb();
    expect(loaded?.books).toHaveLength(1);
    expect(loaded?.books[0].title).toBe('Untouched');
    expect(loaded?.settings.lockedShelfIds).toEqual(['bs_X']);
  });

  it('persistSettings is a no-op when no DB blob exists yet (first run)', async () => {
    await persistSettings(sampleDb.settings);
    // Without a prior persistDb, nothing should be written — we don't want to half-init the DB.
    const stored = await AsyncStorage.getItem(KEY);
    expect(stored).toBeNull();
  });
});
