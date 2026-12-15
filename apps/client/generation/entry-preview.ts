/**
 * @param search - Query of the currently mounted editor document.
 * @returns True only for one explicit value of 1. The choice belongs to the
 * preview session, never a saved/generated world or a persistent preference.
 */
export function horizonEntryPreview(search: string): boolean {
  const values = new URLSearchParams(search).getAll("horizonEntries");
  return values.length === 1 && values[0] === "1";
}
