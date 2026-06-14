import { fireEvent, render, screen } from '@testing-library/react-native';

import { SegmentedControl } from '@/components/ui/SegmentedControl';

const OPTIONS = [
  { key: 'a', label: 'Alpha' },
  { key: 'b', label: 'Beta' },
  { key: 'c', label: 'Gamma' },
] as const;

describe('SegmentedControl', () => {
  it('renders every option label', () => {
    render(<SegmentedControl options={OPTIONS} value="a" onChange={jest.fn()} />);
    expect(screen.getByText('Alpha')).toBeTruthy();
    expect(screen.getByText('Beta')).toBeTruthy();
    expect(screen.getByText('Gamma')).toBeTruthy();
  });

  it('fires onChange with the pressed key', () => {
    const onChange = jest.fn();
    render(<SegmentedControl options={OPTIONS} value="a" onChange={onChange} />);
    fireEvent.press(screen.getByText('Beta'));
    expect(onChange).toHaveBeenCalledWith('b');
  });

  it('marks the active segment selected for a11y', () => {
    render(<SegmentedControl options={OPTIONS} value="c" onChange={jest.fn()} />);
    expect(screen.getByLabelText('Gamma').props.accessibilityState?.selected).toBe(true);
    expect(screen.getByLabelText('Alpha').props.accessibilityState?.selected).toBe(false);
  });
});
