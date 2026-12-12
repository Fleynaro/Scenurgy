import { isSurfaceCell, surfaceCellMetres } from "@scenurgy/contracts";
import type { DurableId, SurfaceCell } from "@scenurgy/contracts";

/** A single trusted, conforming TerrainTile triangulation; XZ are tile-local metres.
 * Adjacent faces share vertex indices. Height is absolute in the named frame. */
export interface LakeBank {
  readonly cell: SurfaceCell;
  readonly frame: DurableId;
  readonly samplerDigest: string;
  readonly positions: Float32Array;
  readonly indices: Uint16Array;
}
/** One exact source-mesh vertex or a point on its edge; depth is vertical in metres. */
export interface BankPoint {
  readonly x: number;
  readonly z: number;
  readonly depth: number;
  readonly key: number;
}

/** Positive for the +Y-facing winding used by emitted terrain (clockwise on an XZ plot). */
export function twiceArea(a: BankPoint, b: BankPoint, c: Pick<BankPoint, "x" | "z">): number {
  return (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z);
}

/** @param bank - Owned, non-detached terrain buffers; malformed input is not a dry catchment.
 * @param level - Representable water height in the terrain's Float32 coordinate system.
 * @returns One immutable read of all source positions; indices are checked by the face traversal. */
export function readBank(bank: LakeBank, level: number): BankPoint[] {
  if (
    !isSurfaceCell(bank.cell) ||
    !bank.positions.length ||
    !bank.indices.length ||
    bank.positions.length % 3 ||
    bank.indices.length % 3
  )
    throw new RangeError("Invalid water bank geometry");
  return Array.from({ length: bank.positions.length / 3 }, (_, key) => {
    const x = bank.positions[key * 3],
      y = bank.positions[key * 3 + 1],
      z = bank.positions[key * 3 + 2];
    if (
      x === undefined ||
      y === undefined ||
      z === undefined ||
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      !Number.isFinite(z) ||
      x < 0 ||
      x > surfaceCellMetres ||
      z < 0 ||
      z > surfaceCellMetres
    )
      throw new RangeError("Invalid tile-local bank position");
    return { key, x, z, depth: level - y };
  });
}

/** Disjoint sets over strictly submerged source vertices. The wet part of an affine
 * triangle is convex, so every wet vertex of that triangle belongs to one component.
 * A level-only vertex or edge cannot join two disjoint positive-depth components. */
export class WetSets {
  readonly #parents: Int32Array;
  constructor(size: number) {
    this.#parents = new Int32Array(size).fill(-1);
  }
  /** @param node - Known source vertex index. @returns Canonical component for this solve. */
  root(node: number): number {
    let root = node;
    while ((this.#parents[root] ?? -1) >= 0) root = Number(this.#parents[root]);
    while (node !== root) {
      const parent = Number(this.#parents[node]);
      this.#parents[node] = root;
      node = parent;
    }
    return root;
  }
  /** @param a - Strictly wet endpoint. @param b - Wet endpoint incident on the same face. */
  join(a: number, b: number): void {
    let i = this.root(a),
      j = this.root(b);
    if (i === j) return;
    // Negative roots store size. Union by size bounds depth before path compression.
    if (Number(this.#parents[i]) > Number(this.#parents[j])) [i, j] = [j, i];
    this.#parents[i] = Number(this.#parents[i]) + Number(this.#parents[j]);
    this.#parents[j] = i;
  }
}

/** @param points - Checked source vertices. @param indices - Indexed terrain triangles.
 * @param at - Offset of first triangle index. @returns Original winding, never a guessed diagonal. */
export function face(
  points: readonly BankPoint[],
  indices: Uint16Array,
  at: number,
): readonly [BankPoint, BankPoint, BankPoint] {
  const a = points[Number(indices[at])],
    b = points[Number(indices[at + 1])],
    c = points[Number(indices[at + 2])];
  if (!a || !b || !c || twiceArea(a, b, c) <= 0) throw new RangeError("Invalid indexed bank face");
  return [a, b, c];
}

/** Intersect a wet-to-dry edge in canonical order: both incident faces must emit the exact
 * same Float32 shoreline coordinate regardless of their winding. A level endpoint keeps
 * its original index; a proper crossing receives a collision-free key after vertex IDs. */
function crossing(a: BankPoint, b: BankPoint): BankPoint {
  if (a.depth === 0) return a;
  if (b.depth === 0) return b;
  const [p, q] = a.key < b.key ? [a, b] : [b, a];
  const t = p.depth / (p.depth - q.depth);
  return {
    key: 65536 + p.key * 65536 + q.key,
    x: Math.fround(p.x + t * (q.x - p.x)),
    z: Math.fround(p.z + t * (q.z - p.z)),
    depth: 0,
  };
}

/** @param tri - Strictly upward original face. @returns At most four ordered corners;
 * level-only edges have zero area and a duplicated endpoint is ignored during triangulation.
 * @param intersect - Stage-specific crossing constructor. Defaults to the pinned flat lake. */
export function clipWet(
  tri: readonly [BankPoint, BankPoint, BankPoint],
  intersect: (a: BankPoint, b: BankPoint) => BankPoint = crossing,
): BankPoint[] {
  const clipped: BankPoint[] = [];
  let previous = tri[2];
  for (const current of tri) {
    if (previous.depth > 0 !== current.depth > 0) clipped.push(intersect(previous, current));
    if (current.depth > 0) clipped.push(current);
    previous = current;
  }
  return clipped;
}
