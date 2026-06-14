import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';

import { TypeaheadField } from '@/components/ui/TypeaheadField';

const POOL = ['Ursula Le Guin', 'J.R.R. Tolkien', 'Joe Abercrombie', 'Robin Hobb'];

function Harness({ onPick }: { onPick?: (v: string) => void }) {
  const [value, setValue] = useState('');
  return (
    <TypeaheadField
      value={value}
      onChangeText={setValue}
      suggestions={POOL}
      placeholder="author"
      onPick={onPick}
    />
  );
}

function focusAndType(text: string) {
  const input = screen.getByPlaceholderText('author');
  fireEvent(input, 'focus');
  fireEvent.changeText(input, text);
  return input;
}

describe('TypeaheadField', () => {
  it('shows no suggestions before typing', () => {
    render(<Harness />);
    fireEvent(screen.getByPlaceholderText('author'), 'focus');
    expect(screen.queryByText('Ursula Le Guin')).toBeNull();
  });

  it('filters by case-insensitive substring while focused', () => {
    render(<Harness />);
    focusAndType('jo');
    expect(screen.getByText('Joe Abercrombie')).toBeTruthy();
    expect(screen.queryByText('Robin Hobb')).toBeNull();
  });

  it('picking a suggestion commits it through onChangeText and collapses the list', () => {
    const onPick = jest.fn();
    render(<Harness onPick={onPick} />);
    focusAndType('tol');
    fireEvent(screen.getByText('J.R.R. Tolkien'), 'pressIn');
    expect(onPick).toHaveBeenCalledWith('J.R.R. Tolkien');
    expect(screen.getByPlaceholderText('author').props.value).toBe('J.R.R. Tolkien');
    expect(screen.queryByText('J.R.R. Tolkien')).toBeNull(); // list collapsed
  });

  it('exact match yields no suggestion (nothing left to suggest)', () => {
    render(<Harness />);
    focusAndType('Robin Hobb');
    expect(screen.queryByText('Robin Hobb')).toBeNull();
  });

  it('hides suggestions on blur', () => {
    render(<Harness />);
    const input = focusAndType('jo');
    expect(screen.getByText('Joe Abercrombie')).toBeTruthy();
    fireEvent(input, 'blur');
    expect(screen.queryByText('Joe Abercrombie')).toBeNull();
  });
});

describe('TypeaheadField suggestOnEmptyFocus', () => {
  function EmptyFocusHarness() {
    const [value, setValue] = useState('');
    return (
      <TypeaheadField
        value={value}
        onChangeText={setValue}
        suggestions={POOL}
        placeholder="author"
        suggestOnEmptyFocus
        maxSuggestions={2}
      />
    );
  }

  it('shows the top of the pool on focus with an empty query', () => {
    render(<EmptyFocusHarness />);
    fireEvent(screen.getByPlaceholderText('author'), 'focus');
    expect(screen.getByText('Ursula Le Guin')).toBeTruthy();
    expect(screen.getByText('J.R.R. Tolkien')).toBeTruthy();
    // Capped at maxSuggestions.
    expect(screen.queryByText('Joe Abercrombie')).toBeNull();
  });

  it('still filters normally once the user types', () => {
    render(<EmptyFocusHarness />);
    const input = screen.getByPlaceholderText('author');
    fireEvent(input, 'focus');
    fireEvent.changeText(input, 'rob');
    expect(screen.getByText('Robin Hobb')).toBeTruthy();
    expect(screen.queryByText('Ursula Le Guin')).toBeNull();
  });
});
