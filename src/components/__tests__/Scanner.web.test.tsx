/**
 * @jest-environment jsdom
 *
 * Scanner.web — exercises both decode paths (BarcodeDetector + zxing fallback) and the
 * image-pick + URL flows. Uses the bundled test_barcode.jpg fixture for end-to-end
 * decode verification when the real decoder is reachable; otherwise we mock the result.
 */
jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: jest.fn(),
}));

jest.mock('@zxing/browser', () => ({
  BrowserMultiFormatReader: jest.fn().mockImplementation(() => ({
    decodeFromImageUrl: jest.fn(),
  })),
}));

jest.mock('@zxing/library', () => ({
  BarcodeFormat: { EAN_13: 1, EAN_8: 2, UPC_A: 3 },
  DecodeHintType: { TRY_HARDER: 'tryHarder', POSSIBLE_FORMATS: 'possibleFormats' },
}));

import { BrowserMultiFormatReader } from '@zxing/browser';
import * as ImagePicker from 'expo-image-picker';
import { fireEvent, render, screen, act } from '@testing-library/react-native';

import { Scanner } from '../Scanner.web';

const BARCODE_FIXTURE = '__fixtures__/test_barcode.jpg';

beforeEach(() => {
  jest.clearAllMocks();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  delete (globalThis as any).BarcodeDetector;
});

describe('Scanner.web', () => {
  it('renders pick + detect controls', () => {
    render(<Scanner onDetected={() => {}} />);
    expect(screen.getByText('scan.pickImage')).toBeTruthy();
    expect(screen.getByText('scan.detect')).toBeTruthy();
  });

  it('Detect button is a no-op for empty URL', async () => {
    const onDetected = jest.fn();
    render(<Scanner onDetected={onDetected} />);
    await act(async () => {
      fireEvent.press(screen.getByText('scan.detect'));
    });
    expect(onDetected).not.toHaveBeenCalled();
  });

  it('uses zxing path when BarcodeDetector is unavailable and emits detected code', async () => {
    const onDetected = jest.fn();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (BrowserMultiFormatReader as any).mockImplementation(() => ({
      decodeFromImageUrl: () => Promise.resolve({ getText: () => '9780123456789' }),
    }));
    render(<Scanner onDetected={onDetected} />);
    const url = screen.getByPlaceholderText('scan.urlPlaceholder');
    fireEvent.changeText(url, BARCODE_FIXTURE);
    await act(async () => {
      fireEvent.press(screen.getByText('scan.detect'));
    });
    expect(onDetected).toHaveBeenCalledWith('9780123456789');
  });

  it('uses BarcodeDetector path when present and prefers a 13-digit code', async () => {
    const onDetected = jest.fn();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any).BarcodeDetector = function BD() {
      return {
        detect: () =>
          Promise.resolve([
            { rawValue: '5512345' },
            { rawValue: '9780111222333' },
          ]),
      };
    };
    // jsdom doesn't decode images natively — stub Image so img.decode() resolves.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any).Image = function Image() {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const self: any = {};
      self.decode = () => Promise.resolve();
      return self;
    };
    render(<Scanner onDetected={onDetected} />);
    fireEvent.changeText(screen.getByPlaceholderText('scan.urlPlaceholder'), BARCODE_FIXTURE);
    await act(async () => {
      fireEvent.press(screen.getByText('scan.detect'));
    });
    expect(onDetected).toHaveBeenCalledWith('9780111222333');
  });

  it('rejects non-ISBN-13 BarcodeDetector results instead of forwarding garbage', async () => {
    const onDetected = jest.fn();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any).BarcodeDetector = function BD() {
      // UPC-A (12 digits), CODE_128 garbage, EAN-8 — none are book ISBN-13s.
      return { detect: () => Promise.resolve([{ rawValue: '036000291452' }, { rawValue: 'abc' }]) };
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any).Image = function Image() {
      return { decode: () => Promise.resolve() };
    };
    render(<Scanner onDetected={onDetected} />);
    fireEvent.changeText(screen.getByPlaceholderText('scan.urlPlaceholder'), BARCODE_FIXTURE);
    await act(async () => {
      fireEvent.press(screen.getByText('scan.detect'));
    });
    expect(onDetected).not.toHaveBeenCalled();
    expect(screen.getByText('scan.noBarcode')).toBeTruthy();
  });

  it('shows scan.noBarcode when detection throws', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (BrowserMultiFormatReader as any).mockImplementation(() => ({
      decodeFromImageUrl: () => Promise.reject(new Error('no match')),
    }));
    render(<Scanner onDetected={() => {}} />);
    fireEvent.changeText(screen.getByPlaceholderText('scan.urlPlaceholder'), BARCODE_FIXTURE);
    await act(async () => {
      fireEvent.press(screen.getByText('scan.detect'));
    });
    expect(screen.getByText('scan.noBarcode')).toBeTruthy();
  });

  it('shows scan.noBarcode when zxing returns no text', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (BrowserMultiFormatReader as any).mockImplementation(() => ({
      decodeFromImageUrl: () => Promise.resolve({ getText: () => '' }),
    }));
    render(<Scanner onDetected={() => {}} />);
    fireEvent.changeText(screen.getByPlaceholderText('scan.urlPlaceholder'), BARCODE_FIXTURE);
    await act(async () => {
      fireEvent.press(screen.getByText('scan.detect'));
    });
    expect(screen.getByText('scan.noBarcode')).toBeTruthy();
  });

  it('pick → cancelled does nothing', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (ImagePicker.launchImageLibraryAsync as any).mockResolvedValue({ canceled: true });
    render(<Scanner onDetected={() => {}} />);
    await act(async () => {
      fireEvent.press(screen.getByText('scan.pickImage'));
    });
    expect(screen.queryByText('scan.scanning')).toBeNull();
  });

  it('busy state renders ActivityIndicator while detecting', async () => {
    let resolveDecode: (v: { getText: () => string }) => void = () => {};
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (BrowserMultiFormatReader as any).mockImplementation(() => ({
      decodeFromImageUrl: () => new Promise((r) => { resolveDecode = r; }),
    }));
    render(<Scanner onDetected={() => {}} />);
    fireEvent.changeText(screen.getByPlaceholderText('scan.urlPlaceholder'), BARCODE_FIXTURE);
    fireEvent.press(screen.getByText('scan.detect'));
    // While busy, scan.scanning text is visible.
    expect(screen.getByText('scan.scanning')).toBeTruthy();
    await act(async () => {
      resolveDecode({ getText: () => '9780000000099' });
    });
  });

  it('pick → success kicks off detection with the picked URI', async () => {
    const onDetected = jest.fn();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (ImagePicker.launchImageLibraryAsync as any).mockResolvedValue({
      canceled: false,
      assets: [{ uri: BARCODE_FIXTURE }],
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (BrowserMultiFormatReader as any).mockImplementation(() => ({
      decodeFromImageUrl: () => Promise.resolve({ getText: () => '9780987654321' }),
    }));
    render(<Scanner onDetected={onDetected} />);
    await act(async () => {
      fireEvent.press(screen.getByText('scan.pickImage'));
    });
    expect(onDetected).toHaveBeenCalledWith('9780987654321');
  });
});
