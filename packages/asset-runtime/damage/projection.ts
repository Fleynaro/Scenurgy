import { galleryFlowStride } from "@scenurgy/asset-sdk";
import type { FractureCoreKind, GalleryMesh, SurfaceRange } from "@scenurgy/asset-sdk";
import { parseLocalId, type Vec3 } from "@scenurgy/contracts";
import { at, cross, dot, sub, unit, vertex as pointAt } from "./geometry";
import type { Cut, Corner } from "./section";
import type { Page } from "./survey";

type Range = SurfaceRange & { readonly part: string };
type Added = { readonly at: number; readonly vertex: Corner };
function bind(ranges: Range[], ref: Range, firstIndex: number, indexCount: number) {
  if (!indexCount) return;
  const last = ranges.at(-1);
  if (last && last.slot === ref.slot && last.part === ref.part) {
    ranges[ranges.length - 1] = { ...last, indexCount: last.indexCount + indexCount };
  } else ranges.push({ part: ref.part, slot: ref.slot, firstIndex, indexCount });
}
/** @param mesh - Source draw. @param pages - Ordered owner groups.
 * @param cuts - Sparse edits by triangle offset. @param dropped - Detached owners.
 * @returns Compacted indexed view with texture pixels shared. */
export function project(
  mesh: GalleryMesh,
  pages: readonly Page[],
  cuts: ReadonlyMap<number, Pick<Cut, "retained">>,
  dropped: ReadonlySet<string>,
): GalleryMesh {
  const indices: number[] = [],
    ranges: Range[] = [],
    additions: Added[] = [];
  const used = new Uint32Array(mesh.positions.length / 3);
  const source: number[] = [];
  function original(i: number) {
    const slot = at(used, i);
    if (slot) return slot - 1;
    const n = source.length;
    used[i] = n + 1;
    source.push(i);
    return n;
  }
  for (const page of pages) {
    if (dropped.has(page.range.part)) continue;
    const base = indices.length;
    for (let i = page.first; i < page.end; i += 3) {
      const cut = cuts.get(i);
      if (!cut) {
        indices.push(
          original(at(mesh.indices, i)),
          original(at(mesh.indices, i + 1)),
          original(at(mesh.indices, i + 2)),
        );
        continue;
      }
      const dedup = new Map<Corner, number>();
      const append = (vertex: Corner) => {
        let slot = dedup.get(vertex);
        if (slot === undefined) {
          const src = vertex.weights.indexOf(1);
          if (src >= 0) slot = original(at(mesh.indices, i + src));
          else {
            // Temporary negative slots keep intersections separate until the
            // compact original vertex count is known.
            additions.push({ at: i, vertex });
            slot = -additions.length;
          }
          dedup.set(vertex, slot);
        }
        return slot;
      };
      for (const poly of cut.retained) {
        const a = at(poly, 0);
        for (let j = 2; j < poly.length; j++) {
          const b = at(poly, j - 1),
            c = at(poly, j);
          const area = cross(sub(b.p, a.p), sub(c.p, a.p));
          if (dot(area, area) > 1e-30) indices.push(append(a), append(b), append(c));
        }
      }
    }
    bind(ranges, page.range, base, indices.length - base);
  }
  const count = source.length + additions.length;
  const out = count > 65535 ? new Uint32Array(indices.length) : new Uint16Array(indices.length);
  for (let i = 0; i < indices.length; i++) {
    const n = at(indices, i);
    out[i] = n < 0 ? source.length - 1 - n : n;
  }
  const channel = (values: Float32Array, width: number) => {
    const result = new Float32Array(count * width);
    let write = 0;
    for (const slot of source)
      for (let j = 0; j < width; j++) result[write++] = at(values, slot * width + j);
    for (const { at: i, vertex: v } of additions) {
      const [a, b, c] = v.weights;
      const first = at(mesh.indices, i) * width,
        second = at(mesh.indices, i + 1) * width,
        third = at(mesh.indices, i + 2) * width;
      for (let j = 0; j < width; j++)
        result[write++] =
          a * at(values, first + j) + b * at(values, second + j) + c * at(values, third + j);
      if (mesh.normals === values) {
        const n: Vec3 = [at(result, write - 3), at(result, write - 2), at(result, write - 1)];
        result.set(
          dot(n, n) > 1e-20
            ? unit(n)
            : unit(
                cross(
                  sub(pointAt(mesh, i + 1), pointAt(mesh, i)),
                  sub(pointAt(mesh, i + 2), pointAt(mesh, i)),
                ),
              ),
          write - 3,
        );
      }
    }
    return result;
  };
  return {
    ...mesh,
    positions: channel(mesh.positions, 3),
    indices: out,
    surfaces: ranges,
    ...(mesh.normals ? { normals: channel(mesh.normals, 3) } : {}),
    ...(mesh.colors ? { colors: channel(mesh.colors, 4) } : {}),
    ...(mesh.flow ? { flow: channel(mesh.flow, galleryFlowStride(mesh.detail)) } : {}),
    ...(mesh.surfaceMap
      ? { surfaceMap: { ...mesh.surfaceMap, uv: channel(mesh.surfaceMap.uv, 2) } }
      : {}),
  };
}

const scarSlot = parseLocalId("freshSection", "/fracture");
// Scalar tags in the fourth chart coordinate are constant across every
// triangle and survive interpolated clipping/recentering of old sections.
const materialCodes: Readonly<Record<FractureCoreKind, number>> = {
  metal: 0,
  wood: 1,
  masonry: 2,
  glass: 3,
  polymer: 4,
  machinery: 5,
  bundles: 6,
  honeycomb: 7,
};
/** Single PBR draw with varying pigment, no extra material per component. */
export class SectionStock {
  private readonly chart: number[] = [];
  /** @param pitch - Optional repeat length in model units for layered stock. */
  constructor(
    readonly pitch?: number,
    private readonly materialChart = false,
  ) {}
  readonly positions: number[] = [];
  readonly normals: number[] = [];
  readonly colors: number[] = [];
  readonly surfaces: Range[] = [];
  /** @param part - Semantic owner. @param color - Linear RGB.
   * @param a - First corner. @param b - Second. @param c - Third.
   * @returns Nothing, ignoring vanishing slivers. */
  add(part: string, color: Vec3, a: Vec3, b: Vec3, c: Vec3, kind?: FractureCoreKind) {
    const n = cross(sub(b, a), sub(c, a));
    if (dot(n, n) < 1e-26) return;
    const normal = unit(n);
    bind(
      this.surfaces,
      { part, slot: scarSlot, firstIndex: 0, indexCount: 3 },
      this.positions.length / 3,
      3,
    );
    this.positions.push(...a, ...b, ...c);
    if (this.materialChart) {
      // Ordinary materials use physical metres. The built-up stocks
      // are scale-aware: keep the field continuous through later cuts and
      // recentring, independently of the complexity of the new surface.
      const code = materialCodes[kind ?? "metal"];
      const unit =
        kind === "machinery" || kind === "bundles" || kind === "honeycomb" ? (this.pitch ?? 1) : 1;
      for (const p of [a, b, c]) this.chart.push(p[0] / unit, p[1] / unit, p[2] / unit, code);
    } else if (this.pitch) {
      // Preserve ALL three bind coordinates: a fold must expose the
      // same strands from either side, even when the dominant axis
      // changes. project() interpolates the chart before a detached
      // group is recentered; geometry edits never advance the pattern.
      for (const p of [a, b, c])
        this.chart.push(p[0] / this.pitch, p[1] / this.pitch, p[2] / this.pitch);
    }
    for (let i = 0; i < 3; i++) {
      this.normals.push(...normal);
      this.colors.push(...color, 1);
    }
  }
  /** @param prior - Surviving earlier cuts. @returns Combined revision. */
  finish(prior?: GalleryMesh): GalleryMesh {
    const base = (prior?.positions.length ?? 0) / 3;
    const count = this.positions.length / 3;
    const pack = (values: number[], old: Float32Array | undefined) => {
      const offset = old?.length ?? 0;
      const arr = new Float32Array(offset + values.length);
      if (old) arr.set(old);
      arr.set(values, offset);
      return arr;
    };
    const shift = prior?.indices.length ?? 0;
    const indices = new Uint32Array(shift + count);
    if (prior) indices.set(prior.indices);
    for (let i = 0; i < count; i++) indices[shift + i] = i + base;
    return {
      part: "section",
      material: "fracture:freshSection",
      color: [1, 1, 1],
      ...(this.materialChart || this.pitch
        ? {
            detail: { kind: this.materialChart ? "section" : "laminate", strength: 1 } as const,
            flow: pack(this.chart, prior?.flow),
          }
        : {}),
      roughness: this.materialChart ? 0.78 : this.pitch ? 0.65 : 0.87,
      metallic: this.materialChart ? 0 : this.pitch ? 0.35 : 0.16,
      positions: pack(this.positions, prior?.positions),
      normals: pack(this.normals, prior?.normals),
      colors: pack(this.colors, prior?.colors),
      indices,
      surfaces: [
        ...(prior?.surfaces ?? []),
        ...this.surfaces.map((s) => ({ ...s, firstIndex: s.firstIndex + shift })),
      ],
    };
  }
}
