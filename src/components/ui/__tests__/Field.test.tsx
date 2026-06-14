/**
 * @jest-environment jsdom
 */
import { render, screen, fireEvent } from '@testing-library/react-native';

import { Field } from '../Field';

describe('Field', () => {
  it('renders label when present', () => {
    render(<Field label="Name" />);
    expect(screen.getByText('Name')).toBeTruthy();
  });

  it('omits label when not provided', () => {
    render(<Field placeholder="Enter…" />);
    expect(screen.queryByText('Name')).toBeNull();
  });

  it('forwards value and onChangeText', () => {
    const onChangeText = jest.fn();
    render(<Field value="hello" onChangeText={onChangeText} placeholder="p" />);
    const input = screen.getByPlaceholderText('p');
    fireEvent.changeText(input, 'updated');
    expect(onChangeText).toHaveBeenCalledWith('updated');
  });

  it('renders the error message below the input when error is truthy', () => {
    render(<Field error="Bad input" placeholder="p" />);
    expect(screen.getByText('Bad input')).toBeTruthy();
  });

  it('omits the error text when error is null or empty', () => {
    const { rerender } = render(<Field error={null} placeholder="p" />);
    // No red text node — just the input. Use a regex match against any node.
    expect(screen.queryByText(/./)).toBeNull();
    rerender(<Field error="" placeholder="p" />);
    expect(screen.queryByText(/./)).toBeNull();
  });

  it('applies red border classes when error is present', () => {
    render(<Field error="X" placeholder="p" />);
    const input = screen.getByPlaceholderText('p');
    expect(input.props.className).toContain('border-red-500');
  });

  it('keeps neutral border classes when error is absent', () => {
    render(<Field placeholder="p" />);
    const input = screen.getByPlaceholderText('p');
    expect(input.props.className).toContain('border-neutral-200');
    expect(input.props.className).not.toContain('border-red-500');
  });

  it('appends error to accessibilityLabel for screen readers', () => {
    render(<Field accessibilityLabel="ISBN" error="Bad input" placeholder="p" />);
    const input = screen.getByPlaceholderText('p');
    expect(input.props.accessibilityLabel).toBe('ISBN, Bad input');
  });

  it('leaves accessibilityLabel untouched when no error', () => {
    render(<Field accessibilityLabel="ISBN" placeholder="p" />);
    const input = screen.getByPlaceholderText('p');
    expect(input.props.accessibilityLabel).toBe('ISBN');
  });
});
