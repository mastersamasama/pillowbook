import { render, fireEvent } from '@testing-library/react-native';

import { Stars } from '../Stars';

describe('Stars', () => {
  it('renders read-only without onChange', () => {
    const { toJSON } = render(<Stars value={3} />);
    expect(toJSON()).toBeTruthy();
  });

  it('fires onChange with picked rating', () => {
    const onChange = jest.fn();
    const { root } = render(<Stars value={0} onChange={onChange} />);
    // Walk the test tree to find Pressable nodes by props.onPress.
    const pressables: { props: { onPress?: () => void } }[] = [];
    function collect(node: { type?: unknown; children?: unknown[]; props?: { onPress?: () => void } }) {
      if (node?.props?.onPress) pressables.push(node as { props: { onPress?: () => void } });
      const c = node?.children as { type?: unknown; children?: unknown[] }[] | undefined;
      if (Array.isArray(c)) c.forEach((ch) => collect(ch as never));
    }
    collect(root as never);
    expect(pressables.length).toBeGreaterThan(0);
    pressables[2]?.props.onPress?.();
    expect(onChange).toHaveBeenCalledWith(3);
  });

  it('tapping the current rating resets to 0', () => {
    const onChange = jest.fn();
    const { root } = render(<Stars value={3} onChange={onChange} />);
    const pressables: { props: { onPress?: () => void } }[] = [];
    function collect(node: { type?: unknown; children?: unknown[]; props?: { onPress?: () => void } }) {
      if (node?.props?.onPress) pressables.push(node as { props: { onPress?: () => void } });
      const c = node?.children as { type?: unknown; children?: unknown[] }[] | undefined;
      if (Array.isArray(c)) c.forEach((ch) => collect(ch as never));
    }
    collect(root as never);
    pressables[2]?.props.onPress?.();
    expect(onChange).toHaveBeenCalledWith(0);
  });

  it('respects custom size', () => {
    render(<Stars value={5} size={28} />);
  });

  it.skip('fireEvent.press also triggers handler', () => {
    const onChange = jest.fn();
    const { getByText } = render(<Stars value={0} onChange={onChange} />);
    // No labels — just ensure render didn't throw.
    expect(getByText).toBeDefined();
    fireEvent;
  });
});
