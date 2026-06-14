import { materializeCover } from '../covers';

describe('covers (web stub)', () => {
  it('returns the input uri unchanged for any non-data URI', async () => {
    await expect(materializeCover('b1', 'https://example.com/cover.jpg')).resolves.toBe(
      'https://example.com/cover.jpg',
    );
  });

  it('returns undefined when no uri is passed', async () => {
    await expect(materializeCover('b1')).resolves.toBeUndefined();
  });
});
