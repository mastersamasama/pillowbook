import { act, renderHook } from '@testing-library/react-native';

import { isbn13Schema, lookupQuerySchema } from '@/lib/validate';

import { useValidatedInput } from '../useValidatedInput';

// react-i18next is mocked in jest.setup.js to return the key itself, so the hook's
// `t(issue.message)` will return the i18n key string. Tests assert on the key.

describe('useValidatedInput', () => {
  it('starts with null result and null error when initialValue is empty', () => {
    const { result } = renderHook(() => useValidatedInput(isbn13Schema));
    expect(result.current.value).toBe('');
    expect(result.current.result).toBeNull();
    expect(result.current.error).toBeNull();
  });

  it('surfaces a translated error for invalid input', () => {
    const { result } = renderHook(() => useValidatedInput(isbn13Schema));
    act(() => result.current.setValue('garbage'));
    expect(result.current.result?.success).toBe(false);
    expect(result.current.error).toBe('validation.isbn.invalid');
  });

  it('returns success with normalized output for a valid ISBN', () => {
    const { result } = renderHook(() => useValidatedInput(isbn13Schema));
    act(() => result.current.setValue('978-0-13-110362-7'));
    expect(result.current.result?.success).toBe(true);
    if (result.current.result?.success) {
      expect(result.current.result.output).toBe('9780131103627');
    }
    expect(result.current.error).toBeNull();
  });

  it('uses D-003 fallback message for the lookupQuery schema', () => {
    const { result } = renderHook(() => useValidatedInput(lookupQuerySchema));
    act(() => result.current.setValue('a'));
    expect(result.current.error).toBe('validation.lookupQuery.tooShort');
  });

  it('reset() returns value to initialValue', () => {
    const { result } = renderHook(() => useValidatedInput(isbn13Schema, '978'));
    expect(result.current.value).toBe('978');
    act(() => result.current.setValue('9780131103627'));
    expect(result.current.value).toBe('9780131103627');
    act(() => result.current.reset());
    expect(result.current.value).toBe('978');
  });

  it('clears error when value becomes empty after typing', () => {
    const { result } = renderHook(() => useValidatedInput(isbn13Schema));
    act(() => result.current.setValue('bad'));
    expect(result.current.error).not.toBeNull();
    act(() => result.current.setValue(''));
    expect(result.current.result).toBeNull();
    expect(result.current.error).toBeNull();
  });
});
