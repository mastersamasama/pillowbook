jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: jest.fn(),
}));

import * as ImagePicker from 'expo-image-picker';
import { fireEvent, render, screen, act } from '@testing-library/react-native';

import { CoverPicker } from '../CoverPicker';

describe('CoverPicker', () => {
  it('renders empty preview + upload button when no value', () => {
    render(<CoverPicker value="" onChange={() => {}} />);
    expect(screen.getByText('editor.coverPreviewEmpty')).toBeTruthy();
    expect(screen.getByText('editor.upload')).toBeTruthy();
  });

  it('renders the image and shows "change" + "remove" when value present', () => {
    render(<CoverPicker value="https://x/y.jpg" onChange={() => {}} />);
    expect(screen.getByText('editor.changeImage')).toBeTruthy();
    expect(screen.getByText('editor.removeCover')).toBeTruthy();
  });

  it('reads URL input and forwards onChange', () => {
    const onChange = jest.fn();
    render(<CoverPicker value="" onChange={onChange} />);
    fireEvent.changeText(screen.getByPlaceholderText('editor.coverUrlPlaceholder'), 'https://new');
    expect(onChange).toHaveBeenCalledWith('https://new');
  });

  it('clearing remove sets value to ""', () => {
    const onChange = jest.fn();
    render(<CoverPicker value="https://x/y.jpg" onChange={onChange} />);
    fireEvent.press(screen.getByText('editor.removeCover'));
    expect(onChange).toHaveBeenCalledWith('');
  });

  it('pick → cancelled does nothing', async () => {
    const onChange = jest.fn();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (ImagePicker.launchImageLibraryAsync as any).mockResolvedValue({ canceled: true });
    render(<CoverPicker value="" onChange={onChange} />);
    await act(async () => {
      fireEvent.press(screen.getByText('editor.upload'));
    });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('pick with base64 → onChange called with data URI', async () => {
    const onChange = jest.fn();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (ImagePicker.launchImageLibraryAsync as any).mockResolvedValue({
      canceled: false,
      assets: [{ base64: 'AAAA', mimeType: 'image/png' }],
    });
    render(<CoverPicker value="" onChange={onChange} />);
    await act(async () => {
      fireEvent.press(screen.getByText('editor.upload'));
    });
    expect(onChange).toHaveBeenCalledWith('data:image/png;base64,AAAA');
  });

  it('pick with base64 but no mimeType → defaults to image/jpeg', async () => {
    const onChange = jest.fn();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (ImagePicker.launchImageLibraryAsync as any).mockResolvedValue({
      canceled: false,
      assets: [{ base64: 'BBBB' }],
    });
    render(<CoverPicker value="" onChange={onChange} />);
    await act(async () => {
      fireEvent.press(screen.getByText('editor.upload'));
    });
    expect(onChange).toHaveBeenCalledWith('data:image/jpeg;base64,BBBB');
  });

  it('field shows blank when value is a data URI', () => {
    render(<CoverPicker value="data:image/png;base64,XYZ" onChange={() => {}} />);
    // The Field receives '' when isDataUri is true, so coverUrlPlaceholder is rendered (no display value)
    expect(screen.getByPlaceholderText('editor.coverUrlPlaceholder')).toBeTruthy();
  });

  it('canceled with empty assets array (no assets length) is treated as cancel', async () => {
    const onChange = jest.fn();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (ImagePicker.launchImageLibraryAsync as any).mockResolvedValue({ canceled: false, assets: [] });
    render(<CoverPicker value="" onChange={onChange} />);
    await act(async () => {
      fireEvent.press(screen.getByText('editor.upload'));
    });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('pick with no base64 → uri passed through', async () => {
    const onChange = jest.fn();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (ImagePicker.launchImageLibraryAsync as any).mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///photo.png' }],
    });
    render(<CoverPicker value="" onChange={onChange} />);
    await act(async () => {
      fireEvent.press(screen.getByText('editor.upload'));
    });
    expect(onChange).toHaveBeenCalledWith('file:///photo.png');
  });
});
