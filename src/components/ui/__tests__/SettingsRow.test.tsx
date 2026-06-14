import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { SectionLabel } from '@/components/ui/SectionLabel';
import { SettingsRow } from '@/components/ui/SettingsRow';

describe('SectionLabel', () => {
  it('renders its text', () => {
    render(<SectionLabel>BACKUP</SectionLabel>);
    expect(screen.getByText('BACKUP')).toBeTruthy();
  });
});

describe('SettingsRow', () => {
  it('renders title + hint and fires onPress', () => {
    const onPress = jest.fn();
    render(<SettingsRow icon="export" title="Export" hint="All data" onPress={onPress} />);
    expect(screen.getByText('Export')).toBeTruthy();
    expect(screen.getByText('All data')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Export'));
    expect(onPress).toHaveBeenCalled();
  });

  it('renders a custom accessory node', () => {
    render(
      <SettingsRow icon="quickAdd" title="Quick add" accessory={<Text>ACCESSORY</Text>} />,
    );
    expect(screen.getByText('ACCESSORY')).toBeTruthy();
  });

  it('disabled row does not fire onPress', () => {
    const onPress = jest.fn();
    render(<SettingsRow icon="export" title="Export" onPress={onPress} disabled />);
    fireEvent.press(screen.getByLabelText('Export'));
    expect(onPress).not.toHaveBeenCalled();
  });
});
