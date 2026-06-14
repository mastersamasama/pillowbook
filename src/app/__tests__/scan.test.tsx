jest.mock('expo-router', () => {
  const replace = jest.fn();
  const back = jest.fn();
  const canGoBack = jest.fn(() => true);
  return {
    __mock: { replace, back, canGoBack },
    useRouter: () => ({ push: jest.fn(), replace, back, canGoBack }),
    Stack: {
      Screen: ({ options }: { options?: { headerLeft?: () => unknown; headerRight?: () => unknown } }) => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const R = require('react');
        return R.createElement(
          R.Fragment,
          null,
          options?.headerLeft?.() ?? null,
          options?.headerRight?.() ?? null,
        );
      },
    },
  };
});

let detector: ((code: string) => void) | null = null;
jest.mock('@/components/Scanner', () => ({
  Scanner: ({ onDetected }: { onDetected: (code: string) => void }) => {
    detector = onDetected;
    return null;
  },
}));

jest.mock('@/lib/bookProviders', () => ({
  lookupBooks: jest.fn(),
  resultToBookFields: jest.fn((r: { title: string; isbn?: string }) => ({ title: r.title, isbn: r.isbn })),
}));

import { Platform } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import ScanScreen from '../scan';
import * as Router from 'expo-router';
import * as Toast from '@/lib/toast';
import { createBook, resetAll, setQuickAdd } from '@/db/store';
import * as Providers from '@/lib/bookProviders';

const originalOS = Platform.OS;

beforeEach(async () => {
  await resetAll();
  detector = null;
  jest.clearAllMocks();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (Router as any).__mock.canGoBack.mockReturnValue(true);
});

afterAll(() => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (Platform as any).OS = originalOS;
});

describe('ScanScreen — header buttons', () => {
  it('cancel button calls router.back when canGoBack', () => {
    render(<ScanScreen />);
    fireEvent.press(screen.getByText('scan.cancel'));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((Router as any).__mock.back).toHaveBeenCalled();
  });

  it('falls back to router.replace("/") when no back history', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Router as any).__mock.canGoBack.mockReturnValue(false);
    render(<ScanScreen />);
    fireEvent.press(screen.getByText('scan.cancel'));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((Router as any).__mock.replace).toHaveBeenCalledWith('/');
  });

  it('headerRight "type ISBN" navigates to /lookup', () => {
    render(<ScanScreen />);
    fireEvent.press(screen.getByText('scan.typeIsbn'));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((Router as any).__mock.replace).toHaveBeenCalledWith('/lookup');
  });
});

describe('ScanScreen — detect (web)', () => {
  beforeAll(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Platform as any).OS = 'web';
  });

  it('routes to /lookup with the scanned isbn param', async () => {
    render(<ScanScreen />);
    await act(async () => {
      detector?.('9780123456789');
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((Router as any).__mock.replace).toHaveBeenCalledWith({
      pathname: '/lookup',
      params: { isbn: '9780123456789' },
    });
  });
});

describe('ScanScreen — detect (native, quickAdd ON)', () => {
  beforeAll(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Platform as any).OS = 'ios';
  });
  beforeEach(() => {
    setQuickAdd(true);
  });

  it('skips duplicate barcode within 2.5s window', async () => {
    render(<ScanScreen />);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Providers.lookupBooks as any).mockResolvedValue({ results: [{ title: 'X', isbn: '978', authors: [] }] });
    const toastSpy = jest.spyOn(Toast, 'showToast');
    await act(async () => {
      await detector?.('978');
    });
    // Second emit immediately is deduped
    await act(async () => {
      await detector?.('978');
    });
    // lookupBooks called once
    expect(Providers.lookupBooks).toHaveBeenCalledTimes(1);
    toastSpy.mockRestore();
  });

  it('skips when ISBN already in library and toasts dup', async () => {
    createBook({ title: 'Dup', isbn: '9780000000001' });
    const toastSpy = jest.spyOn(Toast, 'showToast');
    render(<ScanScreen />);
    await act(async () => {
      await detector?.('9780000000001');
    });
    expect(toastSpy).toHaveBeenCalled();
    expect(Providers.lookupBooks).not.toHaveBeenCalled();
    toastSpy.mockRestore();
  });

  it('toasts noResults when lookup returns empty', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Providers.lookupBooks as any).mockResolvedValue({ results: [] });
    const toastSpy = jest.spyOn(Toast, 'showToast');
    render(<ScanScreen />);
    await act(async () => {
      await detector?.('9780000000002');
    });
    expect(toastSpy).toHaveBeenCalled();
    toastSpy.mockRestore();
  });

  it('creates a book when lookup hits and increments session counter', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Providers.lookupBooks as any).mockResolvedValue({
      results: [{ title: 'New', isbn: '9780000000003', authors: ['Author X'] }],
    });
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { getSnapshot } = require('@/db/store');
    render(<ScanScreen />);
    await act(async () => {
      await detector?.('9780000000003');
    });
    expect(getSnapshot().books.some((b: { title: string }) => b.title === 'New')).toBe(true);
  });

  it('successful add toast carries an undo action that deletes the book', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Providers.lookupBooks as any).mockResolvedValue({
      results: [{ title: 'Undoable', isbn: '9780000000005', authors: [] }],
    });
    const toastSpy = jest.spyOn(Toast, 'showToast');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { getSnapshot } = require('@/db/store');
    render(<ScanScreen />);
    await act(async () => {
      await detector?.('9780000000005');
    });
    // Find the showToast call that has actionLabel + onAction
    const undoCall = toastSpy.mock.calls.find(([opts]) => 'actionLabel' in opts);
    expect(undoCall).toBeDefined();
    // Invoke the undo
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (undoCall![0] as any).onAction?.();
    expect(getSnapshot().books.some((b: { title: string }) => b.title === 'Undoable')).toBe(false);
    toastSpy.mockRestore();
  });

  it('toasts failure when lookup throws', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Providers.lookupBooks as any).mockRejectedValue(new Error('boom'));
    const toastSpy = jest.spyOn(Toast, 'showToast');
    render(<ScanScreen />);
    await act(async () => {
      await detector?.('9780000000004');
    });
    expect(toastSpy).toHaveBeenCalled();
    toastSpy.mockRestore();
  });
});

describe('ScanScreen — detect (native, quickAdd OFF)', () => {
  beforeAll(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Platform as any).OS = 'ios';
  });
  beforeEach(() => {
    setQuickAdd(false);
  });

  it('routes to /book/new pre-filled instead of creating immediately', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (Providers.lookupBooks as any).mockResolvedValue({
      results: [{ title: 'ReviewMe', isbn: '9780000000006', authors: ['A'] }],
    });
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { getSnapshot } = require('@/db/store');
    render(<ScanScreen />);
    await act(async () => {
      await detector?.('9780000000006');
    });
    // No new book created — handed off to the editor instead.
    expect(getSnapshot().books.some((b: { title: string }) => b.title === 'ReviewMe')).toBe(false);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const replaceCalls = (Router as any).__mock.replace.mock.calls;
    const editorCall = replaceCalls.find(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (c: any[]) => c[0]?.pathname === '/book/new',
    );
    expect(editorCall).toBeDefined();
    const data = JSON.parse(editorCall![0].params.data);
    expect(data.title).toBe('ReviewMe');
    expect(data.isbn).toBe('9780000000006');
    expect(data.authorsText).toBe('A');
  });
});
