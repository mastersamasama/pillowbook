describe('id', () => {
  beforeEach(() => {
    jest.resetModules();
  });

  it('uuid() delegates to expo-crypto.randomUUID', () => {
    jest.doMock('expo-crypto', () => ({ randomUUID: () => 'crypto-uuid' }));
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { uuid } = require('../id');
    expect(uuid()).toBe('crypto-uuid');
  });

  it('uuid() falls back to a v4-shaped synthetic id when crypto throws', () => {
    jest.doMock('expo-crypto', () => ({
      randomUUID: () => {
        throw new Error('no crypto');
      },
    }));
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { uuid } = require('../id');
    const id = uuid();
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it('newId() prefixes the uuid', () => {
    jest.doMock('expo-crypto', () => ({ randomUUID: () => 'abc' }));
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { newId } = require('../id');
    expect(newId('b_')).toBe('b_abc');
    expect(newId()).toBe('abc');
  });
});
