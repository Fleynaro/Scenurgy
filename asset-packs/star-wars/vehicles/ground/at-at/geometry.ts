import type { GalleryMesh, GalleryModel, GalleryTextureQuality } from "@scenurgy/asset-sdk";
import type { Level, Mesh, V } from "@scenurgy/asset-sdk/skinned-mesh";
import { directory, packed } from "./stock";
import { load, type Island } from "./atlas";
import { fit, furniture } from "./interior";
import { createDraft, dimensions, jointAt, play } from "./rig";
import { pigment, tone } from "./paint";
import type { Controls } from "./parameters";

/** @param p - Section controls. @param row - A complete semantic island.
 * @returns Inspection removes exterior cladding, not arbitrary triangles;
 * the uncut side modules and all structural joints still follow the rig.
 * At Far the covers are always restored, replacing hidden fittings. */
export function retained(p: Controls, row: Island, level: number) {
  if (row[3] < level) return false;
  if (level === 2) return true;
  if (row[1] === "head" && p.inspection >= 1)
    return row[0] === "head.shell" || row[0] === "head.viewport" || row[0].endsWith("Right");
  if (row[1] === "torso" && p.inspection >= 2 && row[0].startsWith("hull."))
    return row[0] === "hull.shell";
  return true;
}

/** @param p - Admitted controls. @param level - One demand only.
 * @param signal - Cancellation between individual bind-space parts.
 * @returns SDK geometry and uniform-time locomotion tracks sharing one
 * joint order; no external buffer or cached instance crosses the boundary. */
export async function fabricate(p: Controls, level: Level, signal: AbortSignal) {
  const draft = createDraft(p),
    { station } = dimensions(p);
  const regions = await load(directory, packed, level);
  for (const { entry, start, view } of regions) {
    signal.throwIfAborted();
    if (!retained(p, entry, level)) continue;
    const [id, bone, paint, last, vertices, indices] = entry;
    const foot = bone.endsWith("Foot");
    // Vary by immutable part identity, not draw order or requested LOD.
    let code = 0;
    for (const c of id) code = Math.imul(code, 31) + c.charCodeAt(0);
    const color = 1 - p.contrast * tone(code, 2, p.seed) * 0.22;
    draft.part(id, "panel", bone, jointAt(draft.joints, bone), paint, last, (m) => {
      if (
        level !== 2 &&
        ((bone === "head" &&
          p.inspection >= 1 &&
          (id === "head.shell" || id === "head.viewport")) ||
          (id === "hull.shell" && p.inspection >= 2))
      ) {
        section(m, view, start, entry, station, color);
        return;
      }
      let cursor = start,
        base = 0;
      for (let i = 0; i < vertices; i++) {
        const x = view.getFloat32(cursor, true),
          y = view.getFloat32(cursor + 4, true),
          z = view.getFloat32(cursor + 8, true);
        cursor += 12;
        const dirt = foot
          ? p.dust *
            Math.max(0, 1 - y / 21) *
            (0.48 + 0.39 * tone(Math.floor(x), Math.floor(z), p.seed))
          : 0;
        const tint: V = [color * (1 - 0.77 * dirt), color * (1 - 0.88 * dirt), color * (1 - dirt)];
        const index = m.vertex(station([x, y, z]), bone, {}, tint);
        if (i === 0) base = index;
      }
      for (let i = 0; i < indices; i += 3) {
        m.tri(
          base + view.getUint16(cursor, true),
          base + view.getUint16(cursor + 2, true),
          base + view.getUint16(cursor + 4, true),
        );
        cursor += 6;
      }
    });
  }
  if (level !== 2) {
    for (const {
      entry: [id, bone, paint, last],
      blocks,
    } of furniture(p)) {
      draft.part(id, "fitting", bone, jointAt(draft.joints, bone), paint, last, (m) => {
        fit(m, bone, station, blocks, level);
      });
    }
  }
  const geometry = draft.render(level, signal);
  signal.throwIfAborted();
  return { geometry, rig: play(p, draft.joints) };
}

/** @param mesh - Bind vertices with crease-separated manufactured edges.
 * @returns Planar charts fixed to the skin; no world-space swimming while
 * the feet swing. Horizontal faces use xz, otherwise rain runs down -Y. */
function map(mesh: GalleryMesh) {
  const { positions: v, normals: n } = mesh,
    uv = new Float32Array((2 * v.length) / 3);
  if (!n) throw Error("Walker geometry missing normals");
  for (let i = 0, j = 0; i < v.length; i += 3) {
    const x = Math.abs(n[i] ?? 0),
      y = Math.abs(n[i + 1] ?? 0),
      z = Math.abs(n[i + 2] ?? 0);
    const top = y > Math.max(x, z);
    uv[j++] = (v[i + (!top && x >= z ? 2 : 0)] ?? 0) / 11;
    uv[j++] = -(v[i + (top ? 2 : 1)] ?? 0) / 11;
  }
  return uv;
}

/** @param model - Already checked SDK draws. @param p - Weathering.
 * @param quality - Independent material resolution. @returns Bound maps. */
export function decorate(
  model: GalleryModel,
  p: Controls,
  quality: GalleryTextureQuality,
): GalleryModel {
  const chart = pigment(p, quality);
  return {
    ...model,
    meshes: model.meshes.map((mesh) =>
      /\.(enamel|trim|steel)$/.test(mesh.material)
        ? { ...mesh, surfaceMap: { ...chart, uv: map(mesh) } }
        : mesh,
    ),
  };
}
/** @param m - Skinned stream. @param view - Original full hull data.
 * @param start - First position byte. @param entry - Original owner.
 * @param station - Control-dependent bind map. @param color - Consistent plate dye.
 * Cut away only the viewer-facing half of the outer shell. Split triangles
 * on X = 0 rather than deleting every face touched by an inspection plane.
 * Remaining side walls therefore still read as a head and a full chassis. */
function section(
  m: Mesh,
  view: DataView,
  start: number,
  entry: Island,
  station: (v: V) => V,
  color: number,
) {
  const [, owner, , , vertices, indices] = entry;
  function vertex(i: number): V {
    const ptr = start + 12 * view.getUint16(start + 12 * vertices + 2 * i, true);
    return [
      view.getFloat32(ptr, true),
      view.getFloat32(ptr + 4, true),
      view.getFloat32(ptr + 8, true),
    ];
  }
  for (let i = 0; i < indices; i += 3) {
    const corners: number[] = [];
    let a = vertex(i + 2);
    const push = (point: V) =>
      corners.push(m.vertex(station(point), owner, {}, [color, color, color]));
    for (let k = 0; k < 3; k++) {
      const b = vertex(i + k);
      if (a[0] > 0 !== b[0] > 0) {
        const t = a[0] / (a[0] - b[0]);
        push([0, a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2])]);
      }
      if (b[0] <= 0) push(b);
      a = b;
    }
    const [first, second, third, last] = corners;
    if (first === undefined || second === undefined || third === undefined) continue;
    m.tri(first, second, third);
    if (last !== undefined) m.tri(first, third, last);
  }
}
