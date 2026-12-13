import type { SiteLink } from "./model";

/** @param value - Untrusted sketch or decoded worker/checkpoint data.
 * @returns A dense pair of local station names, never implicit defaults. */
export function namedPair(value: unknown): value is NonNullable<SiteLink["terminals"]> {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    (value[0] === "front" || value[0] === "rear") &&
    (value[1] === "front" || value[1] === "rear")
  );
}

/** @param links - All ordinary and explicitly terminated surface paths.
 * @returns Independently stated demands. A connection to one end must not
 * force pavement at the other, or claim an unrelated road as its own. */
export function demandedLandings(links: readonly SiteLink[]) {
  const front = new Set<string>(),
    rear = new Set<string>();
  for (const link of links)
    if (link.kind === "connect") {
      (link.terminals?.[0] === "rear" ? rear : front).add(link.from);
      (link.terminals?.[1] === "rear" ? rear : front).add(link.to);
    }
  return { front, rear };
}
