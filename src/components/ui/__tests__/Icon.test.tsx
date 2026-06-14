import { render } from '@testing-library/react-native';

import { Icon } from '../Icon';

describe('Icon', () => {
  it('renders each mapped icon name', () => {
    const names = [
      'tabLibrary', 'tabSettings', 'shelves', 'bookmark', 'author', 'book', 'bookOpen',
      'search', 'clear', 'add', 'addCircle', 'quickAdd', 'export', 'import', 'reseed',
      'delete', 'check', 'back', 'info', 'image', 'star', 'scan', 'manual', 'camera',
      'flashlight', 'flashOff', 'edit', 'enrich', 'filter', 'save', 'chevronRight',
      'chevronDown', 'dragHandle', 'tabShelves',
    ] as const;
    for (const name of names) {
      const { unmount } = render(<Icon name={name} />);
      unmount();
    }
  });

  it('respects custom size/color/fill/strokeWidth', () => {
    render(<Icon name="star" size={32} color="#fff" fill="#ff0" strokeWidth={3} />);
  });
});
