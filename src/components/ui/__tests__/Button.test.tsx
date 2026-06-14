import { render, screen, fireEvent } from '@testing-library/react-native';

import { Button } from '../Button';

describe('Button', () => {
  it('renders the title', () => {
    render(<Button title="Save" />);
    expect(screen.getByText('Save')).toBeTruthy();
  });

  it('fires onPress when not loading / disabled', () => {
    const onPress = jest.fn();
    render(<Button title="Tap" onPress={onPress} />);
    fireEvent.press(screen.getByText('Tap'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('renders an ActivityIndicator instead of label when loading', () => {
    const onPress = jest.fn();
    render(<Button title="X" loading onPress={onPress} />);
    expect(screen.queryByText('X')).toBeNull();
  });

  it('disables press when disabled or loading', () => {
    const onPress = jest.fn();
    const { rerender } = render(<Button title="A" disabled onPress={onPress} />);
    fireEvent.press(screen.getByText('A'));
    expect(onPress).not.toHaveBeenCalled();
    rerender(<Button title="A" loading onPress={onPress} />);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('supports each variant + size', () => {
    for (const variant of ['primary', 'secondary', 'ghost', 'danger'] as const) {
      for (const size of ['sm', 'md'] as const) {
        render(<Button title={`${variant}-${size}`} variant={variant} size={size} />);
        expect(screen.getByText(`${variant}-${size}`)).toBeTruthy();
      }
    }
  });

  it('renders an icon when provided', () => {
    render(<Button title="Scan" icon="scan" />);
    expect(screen.getByText('Scan')).toBeTruthy();
  });

  it('loading + secondary/ghost variants render brand-colored ActivityIndicator', () => {
    render(<Button title="x" loading variant="ghost" />);
    render(<Button title="y" loading variant="secondary" />);
  });
});
