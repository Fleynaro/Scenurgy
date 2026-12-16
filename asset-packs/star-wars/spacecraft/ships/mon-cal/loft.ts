import { checked } from "./checked";
import type { GeometryBatch } from "@scenurgy/asset-sdk";
import { parseLocalId, type Vec3 } from "@scenurgy/contracts";
import { cross, sub } from "../../shared/sheet-metal";
import type { Surface } from "./surface";

export type Finish =
  | "paint"
  | "bay-floor"
  | "hangar-field"
  | "plate"
  | "inset"
  | "engine-glow"
  | "bay-rim"
  | "window"
  | "rim-metal"
  | "ceramic"
  | "core";

type NamedPatch = { owner: string; mesh: Surface };
type Ring = (longitudinal: number, angle: number) => Vec3;

/** Wrap a closed section along a profile. Rings never include the duplicated
 * 2pi meridian. Caps are triangulated at the same indexed seam.
 * @param samples - Longitudinal intervals, or an explicit knot schedule.
 * @param facets - Angles per ring, independent of the axial count.
 * @param position - Parameterization in drawing units, over [0,1] x [0,2pi).
 * @param flip - Negative orientation, for reflections and reverse seams.
 * @param caps - False for an open passage or a dark recessed annulus. */
export function loft(
  samples: number | readonly number[],
  facets: number,
  position: Ring,
  flip = false,
  caps = true,
): Surface {
  const schedule =
    typeof samples === "number"
      ? Array.from({ length: samples + 1 }, (_, i) => i / samples)
      : samples;
  const vertices: Vec3[] = [];
  const triangles: Surface["triangles"] = [];
  const face = (a: number, b: number, c: number) => triangles.push(flip ? [a, c, b] : [a, b, c]);
  schedule.forEach((t, i) => {
    const base = vertices.length;
    for (let k = 0; k < facets; k++) {
      vertices.push(position(t, (k * 2 * Math.PI) / facets));
      if (i) {
        const a = base + k,
          b = base + ((k + 1) % facets);
        face(a - facets, b - facets, a);
        face(b - facets, b, a);
      }
    }
    if (caps && (i === 0 || i === schedule.length - 1)) {
      for (let j = 1; j + 1 < facets; j++) {
        if (i) face(base, base + j, base + j + 1);
        else face(base, base + j + 1, base + j);
      }
    }
  });
  return { vertices, triangles };
}

/** Quads of this kind represent panes, not opaque decals over the chamber.
 * @param a - First corner. @param b - Second. @param c - Third.
 * @param d - Fourth. @param flip - Mirror winding when crossing the centreline. */
export function quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, flip = false): Surface {
  return {
    vertices: [a, b, c, d],
    triangles: flip
      ? [
          [0, 2, 1],
          [0, 3, 2],
        ]
      : [
          [0, 1, 2],
          [0, 2, 3],
        ],
  };
}

/** Indexed surfaces share vertices and area-weighted normals within each patch,
 * not across seams. Partition on the actual 16-bit limit, not one draw per
 * porthole. Uniformly scaling Z and independently stretching X requires
 * evaluating normals after the affine transform. */
export class LoftStock {
  private readonly byFinish = new Map<Finish, NamedPatch[]>();
  /** @param length - Finished length in metres. @param beam - Width factor. */
  constructor(
    private readonly length: number,
    private readonly beam: number,
  ) {}
  /** @param owner - Stable local part. @param paint - Material grouping.
   * @param mesh - Oriented, nondegenerate station surface. */
  add(owner: string, paint: Finish, mesh: Surface) {
    const group = this.byFinish.get(paint) ?? [];
    group.push({ owner, mesh });
    this.byFinish.set(paint, group);
  }
  /** @returns New render batches, preserving the exact part ranges. */
  finish(): GeometryBatch[] {
    const result: GeometryBatch[] = [];
    const scale = this.length / 100;
    for (const [paint, patches] of this.byFinish) {
      let start = 0;
      while (start < patches.length) {
        let end = start,
          n = 0,
          t = 0;
        while (end < patches.length) {
          const next = checked(patches, end).mesh;
          if (n + next.vertices.length > 65535) break;
          n += next.vertices.length;
          t += next.triangles.length;
          end++;
        }
        if (start === end)
          throw new RangeError("Single MC80 patch exceeds the indexed vertex budget");
        const positions = new Float32Array(n * 3),
          normals = new Float32Array(n * 3),
          indices = new Uint16Array(t * 3);
        const surfaces: {
          firstIndex: number;
          indexCount: number;
          slot: ReturnType<typeof parseLocalId>;
        }[] = [];
        let base = 0,
          cursor = 0;
        for (let k = start; k < end; k++) {
          const { owner, mesh } = checked(patches, k);
          const firstIndex = cursor;
          for (let i = 0; i < mesh.vertices.length; i++) {
            const [x, y, z] = checked(mesh.vertices, i);
            positions.set([x * scale * this.beam, y * scale, z * scale], (base + i) * 3);
          }
          for (const [a, b, c] of mesh.triangles) {
            const normal = cross(
              sub(checked(mesh.vertices, b), checked(mesh.vertices, a)),
              sub(checked(mesh.vertices, c), checked(mesh.vertices, a)),
            );
            for (const id of [a, b, c]) {
              const vertex = base + id;
              indices[cursor++] = vertex;
              const j = vertex * 3;
              normals[j] = checked(normals, j) + normal[0] / this.beam;
              normals[j + 1] = checked(normals, j + 1) + normal[1];
              normals[j + 2] = checked(normals, j + 2) + normal[2];
            }
          }
          const slot = parseLocalId(owner + "." + paint, "");
          const previous = surfaces.at(-1);
          if (previous && previous.slot === slot) previous.indexCount += cursor - firstIndex;
          else surfaces.push({ firstIndex, indexCount: cursor - firstIndex, slot });
          base += mesh.vertices.length;
        }
        for (let i = 0; i < normals.length; i += 3) {
          const len = Math.hypot(
            checked(normals, i),
            checked(normals, i + 1),
            checked(normals, i + 2),
          );
          if (!(len > 0)) throw Error("Invalid MC80 normal: " + paint + " at " + String(i / 3));
          normals[i] = checked(normals, i) / len;
          normals[i + 1] = checked(normals, i + 1) / len;
          normals[i + 2] = checked(normals, i + 2) / len;
        }
        result.push({
          id: parseLocalId((start ? "extra-" + String(start) : "main") + "." + paint, ""),
          positions,
          normals,
          indices,
          mapping: { kind: "triplanar", metresPerUnit: 8 },
          surfaces,
        });
        start = end;
      }
    }
    return result;
  }
}
