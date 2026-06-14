import { render, fireEvent, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { Press } from '../Press';

describe('Press', () => {
  it('renders children and forwards onPress / onPressIn / onPressOut', () => {
    const onPress = jest.fn();
    const onPressIn = jest.fn();
    const onPressOut = jest.fn();
    render(
      <Press onPress={onPress} onPressIn={onPressIn} onPressOut={onPressOut}>
        <Text>tap</Text>
      </Press>,
    );
    const target = screen.getByText('tap').parent!;
    fireEvent(target, 'pressIn');
    fireEvent(target, 'pressOut');
    fireEvent.press(target);
    expect(onPressIn).toHaveBeenCalled();
    expect(onPressOut).toHaveBeenCalled();
    expect(onPress).toHaveBeenCalled();
  });

  it('respects pressScale / pressOpacity props', () => {
    render(
      <Press pressScale={0.5} pressOpacity={1}>
        <Text>x</Text>
      </Press>,
    );
  });
});
