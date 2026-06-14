export type ClassValue = string | false | null | undefined;

/** Tiny classnames joiner (no dep). */
export function cn(...values: ClassValue[]): string {
  return values.filter(Boolean).join(' ');
}
