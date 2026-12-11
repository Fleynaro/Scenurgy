import { parseLocalId } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import type {
  CottageContactMesh,
  CottagePartRange,
  CottageRenderPart,
  CottageShell,
  CottageShellOptions,
  CottageShellRequest,
  Prism,
} from "./profile";
import { checkAnchor, cottageShellProfile, cottageShellVersion } from "./profile";

interface Counts {
  renderVertices: number;
  contactVertices: number;
  indices: number;
}
/** Each n-sided extrusion has two n-gon caps and n quads. Each face owns its rendering normal;
 * contact instead welds the two cap rings. All counts are fixed at installation, not from user input. */
export const cottageCounts = Object.freeze(
  cottageShellProfile.solids.reduce<Counts>(
    (sum, p) => ({
      renderVertices: sum.renderVertices + 6 * p.section.length,
      contactVertices: sum.contactVertices + 2 * p.section.length,
      indices: sum.indices + 12 * (p.section.length - 1),
    }),
    { renderVertices: 0, contactVertices: 0, indices: 0 },
  ),
);

/** @param anchor - Finished threshold in the surveyed frame. @param part - One pinned convex extrusion.
 * @returns West ring followed by east ring, in frame metres. +Y is up, +X enters the house. */
function corners(anchor: CottageShellRequest, part: Prism): Vec3[] {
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
  if (value === undefined) throw new Error("Invalid pinned cottage topology");
  return value;
}

/** Stateless reference builder; the compute host owns the call, transient buffers and catalog pin. */
export class GableCottageBuilder {
  /** @param request - Exact placement in the parcel survey frame.
   * @param options - Host-owned telemetry parent, isolated from simulation outcomes.
   * @returns Fresh indexed, transferable render and collision meshes, split at a genuine entrance. */
  public build(request: CottageShellRequest, options: CottageShellOptions = {}): CottageShell {
    let span: ReturnType<NonNullable<CottageShellOptions["observe"]>> | undefined,
      built = false;
    try {
      span = options.observe?.("settlement.cottage.build");
    } catch {
      /* diagnostics are optional */
    }
    try {
      checkAnchor(request);
      const c = cottageCounts,
        xyz = new Float32Array(c.renderVertices * 3),
        normals = new Float32Array(xyz.length),
        indices = new Uint16Array(c.indices),
        contactXyz = new Float32Array(c.contactVertices * 3),
        contactIndices = new Uint16Array(c.indices),
        parts: CottageRenderPart[] = [],
        solids: CottagePartRange[] = [];
      let r = 0,
        t = 0,
        k = 0;
      for (const solid of cottageShellProfile.solids) {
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
        const id = parseLocalId(solid.id, "/cottage/part"),
          slot = parseLocalId(solid.slot, "/cottage/slot");
        parts.push({ id, slot, firstIndex, indexCount: k - firstIndex });
        solids.push({ id, firstIndex, indexCount: k - firstIndex });
      }
      const collision: CottageContactMesh = {
        positions: contactXyz,
        indices: contactIndices,
        solids,
      };
      built = true;
      return {
        version: cottageShellVersion,
        frame: request.frame,
        parts,
        collision,
        geometry: {
          id: parseLocalId("cottage", "/geometry"),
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
    } finally {
      try {
        span?.finish(
          built ? "ok" : "error",
          built ? "Built" : "InvalidShell",
          built
            ? {
                "scenurgy.cottage.parts": cottageShellProfile.solids.length,
                "scenurgy.cottage.triangles": cottageCounts.indices / 3,
              }
            : {},
        );
      } catch {
        /* exporter failure cannot change geometry */
      }
    }
  }
}
/** @param request - West portal centre in frame millimetres. @param options - One optional aggregate span.
 * @returns Actual CPU geometry; this is not a semantic or physics-readiness witness. */
export function buildCottageShell(
  request: CottageShellRequest,
  options?: CottageShellOptions,
): CottageShell {
  return new GableCottageBuilder().build(request, options);
}
