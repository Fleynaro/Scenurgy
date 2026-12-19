import type { Asset, Bounds, Lod, ResolveRequest, Resolved, Values, XYZ } from "../../contracts";
import { boundsOf, dice } from "../../core/geometry";
import { offset } from "../metric";

export type Part = Readonly<{
  asset: Asset; key: string; at: XYZ; yaw: number;
  /** Named bearing slab for a picnic or play fixture; the compound verifies this contact. */
  on?: string;
}>;
export type Stock = (key: string, classId: string, providerId: string, values: Values, lod?: Lod) => Promise<Resolved>;

/** @param part - An independent provider, measured in its own axes.
 * @returns Conservative horizontal bounds in court coordinates, in metres. */
export function footprint(part: Part): Bounds {
  const { asset: { min, max }, at, yaw } = part;
  return boundsOf([min, max].flatMap(({ x }) => [min, max].map(({ z }) => offset(at, yaw, x, z))));
}

/** @param stock - Same occurrence and provider at each requested representation.
 * @param level - Visible representation to keep. @param key - Stable child key.
 * @param c - Asset class. @param p - Exact provider. @param values - Effective controls.
 * @returns A single visible mesh set reserved against all three real sizes.
 * Furniture mesh samples are not assumed to share a footprint (e.g. planter
 * foliage or angled plinths). Ground contacts may not move between tiers. */
export async function measure(stock: Stock, level: Lod, key: string, c: string, p: string, values: Values) {
  const active = await stock(key, c, p, values, level);
  if (!active.asset) return;
  const tiers = [active.asset];
  for (const lod of [0, 1, 2] as const) {
    if (lod === level) continue;
    const r = await stock(key, c, p, values, lod);
    if (!r.asset || Math.abs(r.asset.min.y - active.asset.min.y) > 1e-4) return;
    tiers.push(r.asset);
  }
  const min = { ...active.asset.min }, max = { ...active.asset.max };
  for (const t of tiers) for (const k of ["x", "y", "z"] as const) {
    min[k] = Math.min(min[k], t.min[k]);
    max[k] = Math.max(max[k], t.max[k]);
  }
  return { ...active.asset, min, max };
}

/** @param key - Stable role in the site. @param asset - All-tier bounds and
 * current mesh. @param x - Local X. @param z - Local Z. @param yaw -
 * Heading; the open side of the seat is local +Z.
 * @returns A grounded child outside the reserved pedestrian apron. */
function furnish(key: string, asset: Asset, x: number, z: number, yaw = 0): Part {
  return { key, asset, at: { x, z, y: -asset.min.y }, yaw };
}

/** @param request - Signed park pin, independent of the locale's default layout.
 * @param pier - Use a linear ticket-side waiting frontage rather than a recess.
 * @param side - +1/-1, toward the ticket side, away from the second ride.
 * @param path - Existing road-to-entry paving; no movement or replacement.
 * @param parts - Existing signed wheel, stairs, seats, lights and tree sites.
 * @param stock - Authoritative stock resolver.
 * @returns One indivisible optional landscape programme, or no credible fit.
 * Final site-envelope and terrain admission still own external reservations. */
export async function landscape(
  request: ResolveRequest, pier: boolean, side: number, path: Part, parts: readonly Part[], stock: Stock,
): Promise<readonly Part[] | undefined> {
  const draw = (role: string) => dice(request.seed, "court:landscape:" + role);
  const resolve = (key: string, c: string, p: string, values: Values) =>
    measure(stock, request.lod, key, c, p, values);
  const seat = (key: string, places: number) => resolve(key, "bench", "streetscape.waiting-seats", {
    places, width: 0.45, depth: 0.45, vacancy: 0, shell: pier ? "metal" : "wood", gap: pier ? 0.06 : 0,
    back: pier ? 0.28 : 0.39, slats: pier ? 2 : 4, armStep: 0, armEnds: true,
  });
  const bed = (key: string, length: number) => {
    const winter = Math.max(request.context?.winter ?? 0, request.context?.snow ?? 0);
    return resolve(key, "planter", "streetscape.planter", {
      width: length, depth: pier ? 0.59 : 0.74, height: pier ? 0.31 : 0.45,
      wall: pier ? "metal" : "stone", round: !pier, bands: pier ? 0 : 1, ribs: 0,
      clumps: pier ? 6 : 10, spread: 0.09, growth: winter > 0.55 ? 0.26 : 0.43,
      flowering: winter > 0.55 ? 0.04 : 0.62, density: 0.71,
    });
  };

  // Resolve the existing neighbours across tiers too. Layout must not
  // shift with old, detail-dependent seat feet or lamp base vertices.
  const stableEdge = async (p: Part | undefined) => {
    if (!p) return;
    const { lod: _representation, ...settings } = p.asset.params;
    const a = await resolve(p.key, p.asset.classId, p.asset.providerId, settings);
    return a ? footprint({ ...p, asset: a }) : undefined;
  };
  const firstSeat = await stableEdge(parts.find(p => p.key === "seat" + side));
  if (!firstSeat) return;
  const walk = footprint(path);
  if (!pier) {
    // Quiet recess branches out before the first seat. The canopy of an
    // existing tree, the later lamp and the other attraction need not move.
    // Slip the whole apron between the arrival landing and that first seat.
    const low = walk.min.z + 0.27, high = firstSeat.min.z - 0.19;
    const depth = Math.floor(20 * Math.min(high - low, 2.8)) / 20;
    if (depth < 2.1) return;
    const reach = 5.4 + Math.floor(draw("recess") * 6) * 0.1;
    const centre = (low + high) / 2;
    const edge = side > 0 ? walk.max.x : walk.min.x;
    const paving = await stock("quiet-apron", "public-paving", "base.public-paving",
      { width: reach, depth, rise: 0.05 });
    const bench = await seat("quiet-bench", 3 + Math.floor(draw("family-size") * 2));
    const near = await bed("quiet-bed-in", 1.25), far = await bed("quiet-bed-out", 1.56);
    if (!paving.asset || !bench || !near || !far) return;
    const apron: Part = { key: "quiet-apron", asset: paving.asset, yaw: 0,
      at: { x: edge + side * reach / 2, y: path.at.y, z: centre } };
    const actual = footprint(apron);
    const incoming = side > 0 ? actual.min.x : actual.max.x;
    if (Math.abs(incoming - edge) > 1e-4 || actual.min.z < low - 1e-4 ||
        actual.max.z > high + 1e-4 || Math.abs(paving.asset.max.y - path.asset.max.y) > 1e-4)
      return;
    const back = side > 0 ? actual.max.x : actual.min.x;
    const [a, b] = draw("bed-hand") < 0.5 ? [near, far] : [far, near];
    const axial = draw("bed-hand") < 0.5 ? -1 : 1;
    // Seat faces the recess from its far edge. Planted ends flank the
    // approach without sharing the paving, leaving the full walking lip.
    return [
      apron,
      furnish("quiet-bench", bench, back + side * (bench.max.z + 0.15), centre, -side * Math.PI / 2),
      furnish("quiet-bed-first", a, edge + side * reach * 0.46, actual.min.z - a.max.z - 0.22),
      furnish("quiet-bed-last", b, edge + side * reach * (axial > 0 ? 0.72 : 0.80), actual.max.z - b.min.z + 0.22),
    ];
  }

  // Passing frontage is already paved: do not paint on another slab.
  // Two seat banks face the promenade along the existing rail of lights.
  // Their 1m gap opens directly to the pavement for companions or a pram.
  const endLight = await stableEdge(parts.find(p => p.key === "light" + side));
  if (!endLight) return;
  const nearEdge = (b: Bounds) => side > 0 ? b.min.x : -b.max.x;
  const farEdge = (b: Bounds) => side > 0 ? b.max.x : -b.min.x;
  const lo = farEdge(firstSeat) + 0.29, hi = nearEdge(endLight) - 0.29;
  const a = await seat("wait-bench-in", 3 + Math.floor(draw("queue-demand") * 2));
  const b = await seat("wait-bench-out", 2);
  const q = await bed("wait-bed-in", 0.88), t = await bed("wait-bed-out", 1.12);
  if (!a || !b || !q || !t) return;
  const slots = [
    { key: "wait-bed-in", asset: q, gap: 0.26 }, { key: "wait-bench-in", asset: a, gap: 1 },
    { key: "wait-bench-out", asset: b, gap: 0.26 }, { key: "wait-bed-out", asset: t, gap: 0 },
  ];
  const span = slots.reduce((width, s) => width + s.asset.max.x - s.asset.min.x + s.gap, 0);
  if (span > hi - lo) return;
  let cursor = lo + (hi - lo - span) * 0.5;
  return slots.map(({ key, asset, gap }) => {
    const n = furnish(key, asset, side * cursor - (side > 0 ? asset.min.x : asset.max.x),
      walk.min.z - asset.max.z - 0.16);
    cursor += asset.max.x - asset.min.x + gap;
    return n;
  });
}
