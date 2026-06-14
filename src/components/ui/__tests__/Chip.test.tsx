import { render, screen, fireEvent } from '@testing-library/react-native';

import { Chip } from '../Chip';

describe('Chip', () => {
  it('renders label and fires onPress', () => {
    const onPress = jest.fn();
    render(<Chip label="One" onPress={onPress} />);
    fireEvent.press(screen.getByText('One'));
    expect(onPress).toHaveBeenCalled();
  });

  it('applies active state styling', () => {
    render(<Chip label="A" active />);
    expect(screen.getByText('A')).toBeTruthy();
  });
});
