import { parseLocalId } from "@scenurgy/contracts";
import type { LocalId, Vec3 } from "@scenurgy/contracts";
import type { GeometryBatch } from "@scenurgy/asset-sdk";

/** A trusted convex YZ section swept between its west and east planes. Coordinates are local mm. */
export interface ArchitecturalPrism {
  readonly id: string;
  readonly slot: string;
  readonly x0: number;
  readonly x1: number;
  readonly section: readonly (readonly [zMm: number, yMm: number])[];
}
/** Frame-relative translation. Domains and exact lattice checks remain the owning edition's job. */
export interface PrismPose {
  readonly westMm: number;
  readonly centerZmm: number;
  readonly floorMm: number;
}
export interface PrismPartRange {
  readonly id: LocalId;
  readonly firstIndex: number;
  readonly indexCount: number;
}
export interface PrismRenderPart extends PrismPartRange {
  readonly slot: LocalId;
}
export interface PrismContactMesh {
  readonly positions: Float32Array;
  readonly indices: Uint16Array;
  readonly solids: readonly PrismPartRange[];
}
export interface PrismBuffers {
  readonly geometry: GeometryBatch & { readonly indices: Uint16Array };
  readonly parts: readonly PrismRenderPart[];
  readonly collision: PrismContactMesh;
}
export interface PrismCounts {
  readonly renderVertices: number;
  readonly contactVertices: number;
  readonly indices: number;
}

/** @param recipe - Immutable installed solids, never unchecked requester-supplied mesh data.
 * @returns Number of vertices and indices for exact-size allocation. Both cap fans plus n side
 * quads have 4(n–1) triangles; normals split vertices while contact welds both n-point cap rings. */
export function prismCounts(recipe: readonly ArchitecturalPrism[]): PrismCounts {
  const counts = Object.freeze(
    recipe.reduce<PrismCounts>(
      (sum, p) => ({
        renderVertices: sum.renderVertices + 6 * p.section.length,
        contactVertices: sum.contactVertices + 2 * p.section.length,
        indices: sum.indices + 12 * (p.section.length - 1),
      }),
      { renderVertices: 0, contactVertices: 0, indices: 0 },
    ),
  );
  if (counts.renderVertices > 65536 || counts.contactVertices > 65536)
    throw new RangeError("Prism mesh exceeds its Uint16 addressing contract");
  return counts;
}
/** @param anchor - Finished threshold in the surveyed frame. @param part - One pinned convex extrusion.
 * @returns West ring followed by east ring, in frame metres. +Y is up, +X enters the house. */
function corners(anchor: PrismPose, part: ArchitecturalPrism): Vec3[] {
  return [part.x0, part.x1].flatMap((dx) =>
    part.section.map(
      ([dz, dy]): Vec3 => [
        (anchor.westMm + dx) / 1000,
        (anchor.floorMm + dy) / 1000,
        (anchor.centerZmm + dz) / 1000,
      ],
    ),
  );
}
/** @param a - First corner. @param b - Second CCW corner. @param c - Third CCW corner.
 * @returns The outward, normalized geometric direction; source profiles are strictly convex. */
function facetNormal(a: Vec3, b: Vec3, c: Vec3): Vec3 {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const,
    v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const;
  const x = u[1] * v[2] - u[2] * v[1],
    y = u[2] * v[0] - u[0] * v[2],
    z = u[0] * v[1] - u[1] * v[0];
  const len = Math.hypot(x, y, z);
  return [x / len, y / len, z / len];
}
/** @param values - Trusted fixed topology. @param index - Ring-relative address.
 * @returns Indexed item or a programming error if a future recipe breaks a precondition. */
function at<T>(values: readonly T[], index: number): T {
  const value = values[index];
  if (value === undefined) throw new Error("Invalid pinned prism topology");
  return value;
}

/** @param request - Already validated translation. @param recipe - Immutable, ordered convex solids.
 * @param c - Counts pinned at edition installation. @param drawId - SDK geometry-batch identity.
 * @returns Owned frame-space metres, original part/slot ranges and independent physical topology. */
export function emitPrismBuffers(
  request: PrismPose,
  recipe: readonly ArchitecturalPrism[],
  c: PrismCounts,
  drawId: string,
): PrismBuffers {
  const xyz = new Float32Array(c.renderVertices * 3),
    normals = new Float32Array(xyz.length),
    indices = new Uint16Array(c.indices),
    contactXyz = new Float32Array(c.contactVertices * 3),
    contactIndices = new Uint16Array(c.indices),
    parts: PrismRenderPart[] = [],
    solids: PrismPartRange[] = [];
  let r = 0,
    t = 0,
    k = 0;
  for (const solid of recipe) {
    const pts = corners(request, solid),
      n = solid.section.length,
      lo = Array.from({ length: n }, (_, i) => i),
      hi = lo.map((i) => i + n),
      faces = [
        lo,
        hi.slice().reverse(),
        ...lo.map((i) => [i, i + n, ((i + 1) % n) + n, (i + 1) % n]),
      ];
    for (const p of pts) contactXyz.set(p, 3 * t++); // weld within one solid only, never bridge the doorway
    const contactBase = t - pts.length,
      firstIndex = k;
    for (const poly of faces) {
      const a = at(pts, at(poly, 0)),
        b = at(pts, at(poly, 1)),
        d = at(pts, at(poly, 2)),
        normal = facetNormal(a, b, d),
        base = r;
      for (const j of poly) {
        xyz.set(at(pts, j), 3 * r);
        normals.set(normal, 3 * r++);
      }
      // A fan is valid only because every source face is convex. The verifier checks the
      // emitted face boundary independently; it never assumes this particular diagonal.
      for (let q = 1; q + 1 < poly.length; q++)
        for (const j of [0, q, q + 1]) {
          indices[k] = base + j;
          contactIndices[k] = contactBase + at(poly, j);
          k++;
        }
    }
    const id = parseLocalId(solid.id, "/architecture/part"),
      slot = parseLocalId(solid.slot, "/architecture/slot");
    parts.push({ id, slot, firstIndex, indexCount: k - firstIndex });
    solids.push({ id, firstIndex, indexCount: k - firstIndex });
  }
  const collision: PrismContactMesh = {
    positions: contactXyz,
    indices: contactIndices,
    solids,
  };
  return {
    parts,
    collision,
    geometry: {
      id: parseLocalId(drawId, "/geometry"),
      positions: xyz,
      normals,
      indices,
      mapping: { kind: "triplanar", metresPerUnit: 1 },
      surfaces: parts.map(({ slot, firstIndex, indexCount }) => ({
        slot,
        firstIndex,
        indexCount,
      })),
    },
  };
}
