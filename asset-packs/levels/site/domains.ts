/** @param incidence - Undirected obligations, never the current spanning tree.
 * @param adjacent - Physical sockets available beside each station.
 * @param debit - Optional charge against the enclosing Site's shared search.
 * @returns A branch-local upper bound on the remaining stations for each
 * room. The bound can only prune, not establish that an opening exists.
 *
 * The physical contract has 15 stations. A bit in a 16-bit word represents
 * one station, NOT a geometric coordinate or a chosen construction order.
 * Rebuilding these small masks for a child is simpler and cheaper than an
 * undo trail, and cannot leak a failed sibling's restrictions on rollback.
 */
export function stationDomains(
  incidence: ReadonlyMap<string, readonly string[]>,
  adjacent: readonly (readonly number[])[],
  debit?: (phase: "trial") => void,
) {
  const names = [...incidence.keys()];
  if (adjacent.length > 16 || names.length > adjacent.length)
    throw RangeError("Out of station domain");
  const bits = (indices: readonly number[]) => indices.reduce((m, i) => m | (1 << i), 0);
  const doors = adjacent.map(bits);
  const links = names.map((id) => bits((incidence.get(id) ?? []).map((n) => names.indexOf(n))));
  // A hub with four obligations can never sit on the boundary. Apply the
  // static capacity test to *unreached* nodes too, before choosing a side.
  const initial = Uint16Array.from(names, (id) => {
    const demand = incidence.get(id)?.length ?? Infinity;
    return adjacent.reduce(
      (mask, sides, i) => (sides.length >= demand ? mask | (1 << i) : mask),
      0,
    );
  });
  return (placed: ReadonlyMap<string, number>) => {
    const masks = initial.slice();
    for (const [id, station] of placed) {
      const index = names.indexOf(id);
      const pin = 1 << station;
      if (!((masks[index] ?? 0) & pin)) return;
      masks[index] = pin;
    }
    // Arc consistency: if no possible station of i touches p, then p
    // cannot host a neighbour of i. A singleton also excludes its station
    // from every other room. Revisit only rows that have actually shrunk;
    // at most N × 15 bits can disappear before closure.
    let pending = (1 << names.length) - 1;
    while (pending) {
      debit?.("trial");
      const i = 31 - Math.clz32(pending);
      pending ^= 1 << i;
      const mask = masks[i] ?? 0;
      if (!mask) return;
      let supported = 0;
      for (let q = mask; q; q &= q - 1) supported |= doors[31 - Math.clz32(q & -q)] ?? 0;
      const reserved = (mask & (mask - 1)) === 0 ? mask : 0;
      const row = links[i] ?? 0;
      for (let j = 0; j < masks.length; j++) {
        if (i === j) continue;
        const prev = masks[j] ?? 0;
        const next = prev & ~reserved & (row & (1 << j) ? supported : prev);
        if (!next) return;
        if (next === prev) continue;
        masks[j] = next;
        pending |= 1 << j;
      }
    }
    // Different possible rooms may still compete for the same few sites.
    // A perfect matching is necessary even before applying the remaining
    // mutual incidence constraints. Never publish this relaxation as a fit.
    if (!hasDistinctSupports(masks)) return;
    return (name: string, station: number) =>
      Boolean((masks[names.indexOf(name)] ?? 0) & (1 << station));
  };
}

/** @param masks - Possible station bits for each room after local closure.
 * @returns Whether each room has a distinct representative. An augmenting
 * path can relocate an already matched room; counting free sites globally
 * would miss e.g. four interior junctions competing for three full sockets. */
function hasDistinctSupports(masks: Uint16Array) {
  const owner = new Int8Array(16).fill(-1);
  let seen = 0;
  function match(room: number): boolean {
    const available = masks[room] ?? 0;
    while (available & ~seen) {
      const site = 31 - Math.clz32(available & ~seen);
      seen |= 1 << site;
      const held = owner[site] ?? -1;
      if (held < 0 || match(held)) {
        owner[site] = room;
        return true;
      }
    }
    return false;
  }
  for (let i = 0; i < masks.length; i++) {
    seen = 0;
    if (!match(i)) return false;
  }
  return true;
}
