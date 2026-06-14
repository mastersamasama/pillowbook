/**
 * @jest-environment jsdom
 */
import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { Card } from '../Card';

describe('Card', () => {
  it('renders children inside a styled wrapper', () => {
    render(
      <Card>
        <Text>hello</Text>
      </Card>,
    );
    expect(screen.getByText('hello')).toBeTruthy();
  });

  it('appends custom className', () => {
    const { root } = render(
      <Card className="extra">
        <Text>x</Text>
      </Card>,
    );
    // root is the outer View; props.className concatenates.
    expect(root.props.className).toContain('extra');
  });
});
