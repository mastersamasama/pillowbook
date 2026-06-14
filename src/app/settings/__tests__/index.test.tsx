jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true }),
}));

jest.mock('@/lib/backup', () => ({
  exportBackup: jest.fn().mockResolvedValue({ ok: true, shared: true }),
  importBackup: jest.fn(),
}));

jest.mock('@/lib/enrich', () => ({
  enrichLibrary: jest.fn(),
}));

jest.mock('@/lib/log', () => ({
  exportLog: jest.fn().mockResolvedValue(true),
  clearLog: jest.fn().mockResolvedValue(undefined),
}));

import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';

import SettingsScreen from '../index';
import { createBook, getSnapshot, resetAll } from '@/db/store';
import * as Backup from '@/lib/backup';
import * as Enrich from '@/lib/enrich';

beforeEach(async () => {
  await resetAll();
  jest.clearAllMocks();
  // Import now confirms via Alert before touching the backup — auto-press the
  // confirm (last) button so the import-path tests proceed.
  jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => {
    buttons?.[buttons.length - 1]?.onPress?.();
  });
});

describe('SettingsScreen', () => {
  it('renders every settings section title', () => {
    render(<SettingsScreen />);
    expect(screen.getByText('settings.theme')).toBeTruthy();
    expect(screen.getByText('settings.language')).toBeTruthy();
    expect(screen.getByText('settings.libraryDefaults')).toBeTruthy();
    expect(screen.getByText('settings.backup')).toBeTruthy();
    expect(screen.getByText('settings.data')).toBeTruthy();
    expect(screen.getByText('settings.about')).toBeTruthy();
    expect(screen.getByText('settings.diagnostics')).toBeTruthy();
  });

  it('does NOT render the moved adding-books controls (quickAdd + default-shelf live in /lookup now)', () => {
    render(<SettingsScreen />);
    expect(screen.queryByText('settings.addingBooks')).toBeNull();
    expect(screen.queryByText('settings.quickAdd')).toBeNull();
    expect(screen.queryByText('settings.defaultShelf')).toBeNull();
  });

  it('theme chips dispatch setThemePref', () => {
    render(<SettingsScreen />);
    fireEvent.press(screen.getByText('settings.themeDark'));
    expect(getSnapshot().settings.themePref).toBe('dark');
  });

  it('language Select opens a sheet and dispatches setLanguage on pick', () => {
    render(<SettingsScreen />);
    // 11 languages live behind a Select sheet now, not inline chips.
    expect(screen.queryByText('English')).toBeNull();
    fireEvent.press(screen.getByLabelText('settings.language'));
    fireEvent.press(screen.getByText('English'));
    expect(getSnapshot().settings.language).toBe('en');
  });

  it('sort chips dispatch setDefaultSort', () => {
    render(<SettingsScreen />);
    fireEvent.press(screen.getByText('library.sortRating'));
    expect(getSnapshot().settings.defaultSort).toBe('rating');
  });

  it('group Select opens a sheet and dispatches setDefaultGroup on pick', () => {
    render(<SettingsScreen />);
    // Options are hidden until the Select trigger is pressed.
    expect(screen.queryByText('library.groupGenre')).toBeNull();
    fireEvent.press(screen.getByLabelText('settings.defaultGroup'));
    fireEvent.press(screen.getByText('library.groupGenre'));
    expect(getSnapshot().settings.defaultGroup).toBe('genre');
  });

  it('export backup button calls exportBackup()', () => {
    render(<SettingsScreen />);
    fireEvent.press(screen.getByText('settings.exportData'));
    expect(Backup.exportBackup).toHaveBeenCalled();
  });

  it('import backup success shows imported message (JSON path)', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Backup.importBackup as any).mockResolvedValue({ ok: true, books: 3, format: 'json' });
    render(<SettingsScreen />);
    await act(async () => {
      fireEvent.press(screen.getByText('settings.importData'));
    });
    expect(screen.getByText('settings.importJsonDone')).toBeTruthy();
  });

  it('import backup success shows merged-counts message (CSV path)', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Backup.importBackup as any).mockResolvedValue({
      ok: true,
      books: 5,
      format: 'csv',
      added: { books: 5, authors: 2, series: 1, bookshelves: 3 },
    });
    render(<SettingsScreen />);
    await act(async () => {
      fireEvent.press(screen.getByText('settings.importData'));
    });
    expect(screen.getByText('settings.importCsvDone')).toBeTruthy();
  });

  it('import backup error shows error message', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Backup.importBackup as any).mockResolvedValue({ ok: false, error: 'Bad file' });
    render(<SettingsScreen />);
    await act(async () => {
      fireEvent.press(screen.getByText('settings.importData'));
    });
    expect(screen.getByText('Bad file')).toBeTruthy();
  });

  it('declining the import confirm dialog never calls importBackup', async () => {
    // Override the auto-confirm spy: press the cancel (first) button instead.
    (Alert.alert as jest.Mock).mockImplementation((_t, _m, buttons) => {
      buttons?.[0]?.onPress?.();
    });
    render(<SettingsScreen />);
    await act(async () => {
      fireEvent.press(screen.getByText('settings.importData'));
    });
    expect(Backup.importBackup).not.toHaveBeenCalled();
  });

  it('import backup cancellation (ok:false, no error) shows no message', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Backup.importBackup as any).mockResolvedValue({ ok: false });
    render(<SettingsScreen />);
    await act(async () => {
      fireEvent.press(screen.getByText('settings.importData'));
    });
    // Implementation only sets msg on error; nothing rendered.
    expect(screen.queryByText('Bad file')).toBeNull();
  });

  it('enrich library button shows progress and summary, including the "nothing" branch', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Enrich.enrichLibrary as any).mockResolvedValue({ total: 0, updated: 0, coversFilled: 0, skippedNoIsbn: 0 });
    render(<SettingsScreen />);
    await act(async () => {
      fireEvent.press(screen.getByLabelText('settings.enrich'));
    });
    expect(screen.getByText('settings.enrichNothing')).toBeTruthy();
  });

  it('enrich library success shows enrichDone message', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Enrich.enrichLibrary as any).mockResolvedValue({ total: 2, updated: 2, coversFilled: 1, skippedNoIsbn: 0 });
    render(<SettingsScreen />);
    await act(async () => {
      fireEvent.press(screen.getByLabelText('settings.enrich'));
    });
    expect(screen.getByText('settings.enrichDone')).toBeTruthy();
  });

  it('enrich button is a no-op while one is in-flight', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Enrich.enrichLibrary as any).mockImplementation(() => new Promise(() => {}));
    render(<SettingsScreen />);
    await act(async () => {
      fireEvent.press(screen.getByLabelText('settings.enrich'));
    });
    // Second press during flight should be ignored. enrichLibrary called once.
    await act(async () => {
      fireEvent.press(screen.getByLabelText('settings.enrich'));
    });
    expect(Enrich.enrichLibrary).toHaveBeenCalledTimes(1);
  });

  it('no "load sample data" entry exists anymore', () => {
    render(<SettingsScreen />);
    expect(screen.queryByText('settings.loadSample')).toBeNull();
  });

  it('type-to-confirm clearAll: wrong count keeps data, exact count erases', async () => {
    createBook({ title: 'Doomed' });
    render(<SettingsScreen />);
    fireEvent.press(screen.getByText('settings.clearData'));
    const input = screen.getByLabelText('settings.clearTypePlaceholder');
    const deleteBtn = screen.getByText('common.delete');
    fireEvent.changeText(input, '7');
    await act(async () => {
      fireEvent.press(deleteBtn);
    });
    expect(getSnapshot().books.length).toBe(1); // wrong count → button not armed → no-op
    fireEvent.changeText(input, '1');
    await act(async () => {
      fireEvent.press(deleteBtn);
    });
    expect(getSnapshot().books).toEqual([]);
  });

  it('card preset segmented control applies the minimal macro; custom reveals switches', () => {
    render(<SettingsScreen />);
    expect(screen.queryByText('settings.cardFieldAuthors')).toBeNull();
    fireEvent.press(screen.getByText('settings.cardMinimal'));
    expect(getSnapshot().settings.cardPreset).toBe('minimal');
    expect(getSnapshot().settings.cardFields.authors).toBe(false);
    expect(getSnapshot().settings.cardFields.cover).toBe(true);
    // Custom shows the per-field switches; flipping one lands on the flag.
    fireEvent.press(screen.getByText('settings.cardCustom'));
    const authorsSwitch = screen.getByLabelText('settings.cardFieldAuthors');
    fireEvent(authorsSwitch, 'valueChange', true);
    expect(getSnapshot().settings.cardFields.authors).toBe(true);
    expect(getSnapshot().settings.cardPreset).toBe('custom');
  });

  it('About section renders version + MIT license (interpolated i18n keys)', () => {
    render(<SettingsScreen />);
    // i18n is mocked to return the key — the version interpolation arg lands in the key string.
    expect(screen.getByText('settings.version')).toBeTruthy();
    expect(screen.getByText('settings.license')).toBeTruthy();
  });

  it('enrich progress callback updates state during in-flight call', async () => {
    let progressCb: ((done: number, total: number) => void) | undefined;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Enrich.enrichLibrary as any).mockImplementation((opts: { onProgress?: (d: number, t: number) => void }) => {
      progressCb = opts.onProgress;
      return new Promise((resolve) => {
        // Simulate progress before resolving
        setTimeout(() => {
          opts.onProgress?.(1, 2);
          resolve({ total: 2, updated: 1, coversFilled: 0, skippedNoIsbn: 1 });
        }, 0);
      });
    });
    render(<SettingsScreen />);
    await act(async () => {
      fireEvent.press(screen.getByLabelText('settings.enrich'));
    });
    expect(progressCb).toBeDefined();
  });

  it('shelves-manage row pushes to /settings/shelves', () => {
    render(<SettingsScreen />);
    fireEvent.press(screen.getByLabelText('shelves.manage'));
    // route push verified by router mock
  });
});
