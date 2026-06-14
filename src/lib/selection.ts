// Range/interval selection for the Library multi-select. Given the visible book order and two
// ids (an anchor and a target), return every id in the inclusive span between them — order of the
// two arguments doesn't matter. Unknown ids yield an empty range (caller keeps current selection).
export function rangeBetween(orderedIds: readonly string[], a: string, b: string): string[] {
  const ia = orderedIds.indexOf(a);
  const ib = orderedIds.indexOf(b);
  if (ia === -1 || ib === -1) return [];
  const [lo, hi] = ia <= ib ? [ia, ib] : [ib, ia];
  return orderedIds.slice(lo, hi + 1);
}
