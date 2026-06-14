// useValidatedInput — bind a Valibot schema to a controlled text input.
//
// IMPORTANT: pass schemas as module-level constants (from `@/lib/validate`), NOT inline
// objects. Inline schemas reconstruct every render → `useMemo` dependency churn → useless
// re-validation. See D-005 in .kiro/specs/input-validator/design.md.
//
// IMPORTANT: `issue.message` is a translation key (D-006). The hook calls `t(message)`
// to produce a user-facing string. Schemas must therefore use i18n keys (not raw English)
// as the `message` arg to every Valibot validator.

import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { safeParse } from 'valibot';
import type { BaseIssue, BaseSchema, SafeParseResult } from 'valibot';

// Valibot's schema type uses `any` issue parameters in its generics; we mirror that here
// for the inference to flow cleanly into the consumer side. The hook itself never relies
// on `any` for behavior — only for the generic constraint.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnySchema = BaseSchema<unknown, unknown, BaseIssue<any>>;

export interface ValidatedInput<TSchema extends AnySchema> {
  /** Raw text the user has typed. */
  value: string;
  /** Setter for the controlled input. */
  setValue: (v: string) => void;
  /**
   * The schema's `safeParse` result for the current value.
   * `null` when value === '' (user hasn't started typing — no error yet).
   */
  result: SafeParseResult<TSchema> | null;
  /**
   * Translated user-facing error, derived from `result.issues[0].message`.
   * `null` when value is empty OR result is successful.
   * Callers decide *when* to display this (e.g. only after submit).
   */
  error: string | null;
  /** Clear the input back to its initial value. */
  reset: () => void;
}

export function useValidatedInput<TSchema extends AnySchema>(
  schema: TSchema,
  initialValue = '',
): ValidatedInput<TSchema> {
  const { t } = useTranslation();
  const [value, setValue] = useState(initialValue);

  const result = useMemo<SafeParseResult<TSchema> | null>(
    () => (value === '' ? null : safeParse(schema, value)),
    [schema, value],
  );

  const error = useMemo<string | null>(() => {
    if (!result || result.success) return null;
    const firstIssue = result.issues[0];
    return t(firstIssue.message);
  }, [result, t]);

  const reset = useCallback(() => setValue(initialValue), [initialValue]);

  return { value, setValue, result, error, reset };
}
