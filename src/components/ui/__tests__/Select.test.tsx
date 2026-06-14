import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';

import { Select, SelectSheet } from '@/components/ui/Select';

const OPTIONS = [
  { key: 'one', label: 'First choice' },
  { key: 'two', label: 'Second choice' },
  { key: 'three', label: 'Third choice' },
] as const;

type Key = (typeof OPTIONS)[number]['key'];

/** Mirrors the host wiring: trigger inline, sheet mounted at root when open. */
function Harness({ initial, onChange }: { initial: Key; onChange?: (k: Key) => void }) {
  const [value, setValue] = useState<Key>(initial);
  const [open, setOpen] = useState(false);
  return (
    <>
      <Select accessibilityLabel="Pick one" options={OPTIONS} value={value} onOpen={() => setOpen(true)} />
      {open ? (
        <SelectSheet
          title="Pick one"
          options={OPTIONS}
          value={value}
          onChange={(k) => {
            setValue(k);
            onChange?.(k);
          }}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

describe('Select + SelectSheet', () => {
  it('trigger shows the current value label; options hidden until opened', () => {
    render(<Harness initial="two" />);
    expect(screen.getByText('Second choice')).toBeTruthy();
    expect(screen.queryByText('First choice')).toBeNull();
  });

  it('opens the sheet on trigger press and lists all options', () => {
    render(<Harness initial="one" />);
    fireEvent.press(screen.getByLabelText('Pick one'));
    expect(screen.getByText('Pick one')).toBeTruthy(); // sheet header
    expect(screen.getByText('Second choice')).toBeTruthy();
    expect(screen.getByText('Third choice')).toBeTruthy();
  });

  it('picking an option fires onChange and closes the sheet', () => {
    const onChange = jest.fn();
    render(<Harness initial="one" onChange={onChange} />);
    fireEvent.press(screen.getByLabelText('Pick one'));
    fireEvent.press(screen.getByText('Third choice'));
    expect(onChange).toHaveBeenCalledWith('three');
    // Sheet closed → non-current options gone again.
    expect(screen.queryByText('Second choice')).toBeNull();
  });

  it('backdrop press closes the sheet without changing the value', () => {
    const onChange = jest.fn();
    render(<Harness initial="one" onChange={onChange} />);
    fireEvent.press(screen.getByLabelText('Pick one'));
    // Backdrop carries the sheet title as its label; pick the pressable (not the header text).
    const candidates = screen.getAllByLabelText('Pick one');
    fireEvent.press(candidates[candidates.length - 1]);
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.queryByText('Second choice')).toBeNull();
  });

  it('marks the current option selected for a11y inside the sheet', () => {
    render(<Harness initial="three" />);
    fireEvent.press(screen.getByLabelText('Pick one'));
    const rows = screen.getAllByLabelText('Third choice');
    const radio = rows.find((r) => r.props.accessibilityState?.selected !== undefined);
    expect(radio?.props.accessibilityState?.selected).toBe(true);
  });
});
