import { planarTicks, type PlanarBounds } from "@scenurgy/contracts";

const stationPair = (pair: readonly [number, number]) => pair.every(Number.isSafeInteger);
const origin = (input?: readonly [number, number]) => {
  if (!input) return [0n, 0n] as const;
  if (!stationPair(input)) throw new RangeError("Unbounded lattice origin");
  return [BigInt(input[0]), BigInt(input[1])] as const;
};
const pitchTicks = (pitch: number) =>
  BigInt(planarTicks({ min: [0, 0], max: [pitch, pitch] }, "/footprint/pitch").x1);

function fromStations(
  lower: readonly [number, number],
  upper: readonly [number, number],
  mm: bigint,
  offset: readonly [bigint, bigint],
): PlanarBounds {
  if (!stationPair(lower) || !stationPair(upper))
    throw new RangeError("Unbounded signed claim station");
  const exact = [lower, upper].flatMap(([x, z]) => [
    BigInt(x) * mm + offset[0],
    BigInt(z) * mm + offset[1],
  ]);
  const metres = (station: number) => {
    const scalar = Number(exact[station]);
    if (!Number.isSafeInteger(scalar))
      throw new RangeError("Claim millimetres exceed exact integer range");
    return scalar / 1000;
  };
  const bounds: PlanarBounds = { min: [metres(0), metres(1)], max: [metres(2), metres(3)] };
  const { x0, z0, x1, z1 } = planarTicks(bounds, "/footprint/rect");
  if ([x0, z0, x1, z1].some((v, i) => BigInt(v) !== exact[i]))
    throw new RangeError("Claim endpoint lost its exact lattice address");
  return bounds;
}

/** Exact rectangle between two exclusive chart endpoints, without multiplying
 * a floating-point pitch at a distant station.
 * @param lower - Inclusive X and Z stations.
 * @param upper - Exclusive X and Z stations.
 * @param pitch - Positive millimetre-aligned metre spacing.
 * @param originMm - The world coordinate of chart edge (0, 0), in exact signed ticks.
 * @returns The exact rectangle in world metres. */
export function latticeBounds(
  lower: readonly [number, number],
  upper: readonly [number, number],
  pitch: number,
  originMm?: readonly [number, number],
): PlanarBounds {
  return fromStations(lower, upper, pitchTicks(pitch), origin(originMm));
}

/** In the lattice's own origin an addressed cell occupies exactly
 * [x·pitch,(x+1)·pitch) × [z·pitch,(z+1)·pitch). Decompose its union into disjoint exact millimetre rectangles; do not reserve
 * the vacant cells between disconnected components or holes inside the union.
 * @param cells - Finite signed addressed cell union from a measured candidate.
 * @param pitch - Positive metre spacing in the destination frame.
 * @param originMm - Chart edge (0,0) in exact signed world millimetres. Omission means zero.
 * @returns Compact deterministic rectangles, independent of sample/visit order. */
export function latticeFootprint(
  cells: readonly (readonly [number, number])[],
  pitch: number,
  originMm?: readonly [number, number],
): readonly PlanarBounds[] {
  if (cells.length === 0 || cells.length > 2048) throw new RangeError("Unbounded claim footprint");
  const mm = pitchTicks(pitch),
    offset = origin(originMm);
  const rows = new Map<number, Set<number>>();
  for (const [x, z] of cells) {
    if (![x, z, x + 1, z + 1].every(Number.isSafeInteger))
      throw new RangeError("Unbounded signed claim station");
    const row = rows.get(z) ?? new Set<number>();
    rows.set(z, row);
    row.add(x);
  }
  type Rect = { lo: number; hi: number; z0: number; z1: number };
  let active = new Map<string, Rect>();
  const rectangles: Rect[] = [];
  // Form maximal contiguous X runs, then extend only identical runs in
  // immediately adjacent rows. This preserves a concavity or a one-cell gap.
  for (const z of [...rows.keys()].sort((a, b) => a - b)) {
    const row = rows.get(z);
    if (!row) throw Error("Missing claim row");
    const next = new Map<string, Rect>();
    let lo: number | undefined,
      hi = 0;
    const append = (a: number, b: number) => {
      const key = [a, b].join(":"),
        previous = active.get(key);
      if (previous?.z1 === z) {
        previous.z1++;
        next.set(key, previous);
      } else {
        const rectangle = { lo: a, hi: b, z0: z, z1: z + 1 };
        rectangles.push(rectangle);
        next.set(key, rectangle);
      }
    };
    for (const x of [...row].sort((a, b) => a - b)) {
      if (lo === undefined) lo = x;
      else if (x !== hi) {
        append(lo, hi);
        lo = x;
      }
      hi = x + 1;
    }
    if (lo !== undefined) append(lo, hi);
    active = next;
  }
  return rectangles.map(({ lo, hi, z0, z1 }) => fromStations([lo, z0], [hi, z1], mm, offset));
}
