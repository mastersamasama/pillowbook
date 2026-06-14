import { render } from '@testing-library/react-native';

import { ChevronToggle } from '../ChevronToggle';

describe('ChevronToggle', () => {
  it('renders collapsed=true', () => {
    render(<ChevronToggle collapsed />);
  });
  it('renders collapsed=false', () => {
    render(<ChevronToggle collapsed={false} size={20} color="#000" />);
  });
});
