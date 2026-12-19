import {
  wearableColor,
  type GalleryField,
  type GalleryMesh,
  type GalleryValues,
  type WearableFinish,
  type WearableMesh,
  type WearablePoint,
} from "@scenurgy/asset-sdk";

/** @param key - Stable saved channel. @param label - Human-readable swatch.
 * @returns A packed sRGB colour, including true black and white. */
export function dye(key: string, label: string): GalleryField {
  return {
    kind: "range",
    key,
    label,
    group: "Palette",
    min: 0,
    max: 0xffffff,
    step: 1,
    display: "color",
  };
}

/** @param key - Stable channel. @param label - Display name.
 * @param min - Inclusive lower end. @param max - Inclusive upper end.
 * @param unit - Display units; use integers to make saved values lossless.
 * @returns The same domain for admission and the editor. */
export function dial(
  key: string,
  label: string,
  min: number,
  max: number,
  unit = "%",
): GalleryField {
  return { kind: "range", key, label, min, max, step: 1, unit, group: "Pattern" };
}

/** @param values - Admitted controls. @param key - Numeric channel ID.
 * @returns A number or a clear provider error; never coerce boolean controls. */
export function num(values: GalleryValues, key: string): number {
  const value = values[key];
  if (typeof value !== "number" || !Number.isFinite(value)) throw RangeError("Missing " + key);
  return value;
}

/** @param values - Admitted cut. @param id - Finish channel.
 * @param roughness - Textile roughness in [0,1]. @param level - Active LOD.
 * @returns A wearable textile with close-range metre-space weave. */
export function textile(
  values: GalleryValues,
  id: string,
  roughness: number,
  level: number,
): WearableFinish {
  return {
    material: "wardrobe." + id,
    color: wearableColor(num(values, id)),
    roughness,
    ...(level === 0 ? ({ detail: { kind: "weave", strength: 0.54 } } as const) : {}),
  };
}

/** @param mesh - Current fit's batched writer. @param id - Semantic part.
 * @param stock - Shared finish. @param joint - Current rig index.
 * @param a - First attachment. @param b - Second attachment.
 * @param width - Full taping width in metres. @param thickness - Full depth.
 * @returns Nothing. The strip runs along local Y. Pitch produces the required
 * depth component, then roll aims its XY projection. It works on either side
 * without mirroring normals. A little overlap closes the small bevel gap. */
export function strip(
  mesh: WearableMesh,
  id: string,
  stock: WearableFinish,
  joint: number,
  a: WearablePoint,
  b: WearablePoint,
  width: number,
  thickness: number,
): void {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    dz = b[2] - a[2],
    planar = Math.hypot(dx, dy);
  const length = Math.hypot(planar, dz);
  if (!(length > 1e-6)) throw RangeError("Coincident strap anchors");
  mesh.panel(
    id,
    stock,
    joint,
    [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
    [width, length + Math.min(width, thickness) * 0.5, thickness],
    0.35,
    [Math.atan2(dz, planar), 0, Math.atan2(-dx, dy)],
  );
}

/** @param meshes - Fitted shell or borrowed region triangles.
 * @param x - Bind-space transverse coordinate. @param y - Elevation.
 * @param fallback - Nominal surface datum if the cut ends at this sample.
 * @returns Frontmost Z on a vertical garment, using barycentric projection
 * through XY. A few strip samples are cheaper than fitting an entire garment
 * against a uniform depth image, and follow actual changing body proportions. */
export function frontAt(
  meshes: readonly GalleryMesh[],
  x: number,
  y: number,
  fallback: number,
): number {
  let z = -Infinity;
  for (const { indices: i, positions: p } of meshes) {
    for (let k = 0; k < i.length; k += 3) {
      const a = (i[k] ?? NaN) * 3,
        b = (i[k + 1] ?? NaN) * 3,
        c = (i[k + 2] ?? NaN) * 3;
      const ax = p[a] ?? NaN,
        ay = p[a + 1] ?? NaN,
        bx = (p[b] ?? NaN) - ax,
        by = (p[b + 1] ?? NaN) - ay,
        cx = (p[c] ?? NaN) - ax,
        cy = (p[c + 1] ?? NaN) - ay;
      const det = bx * cy - cx * by;
      if (Math.abs(det) < 1e-12) continue; // Edge-on triangles have no projected area.
      const u = ((x - ax) * cy - (y - ay) * cx) / det,
        v = (bx * (y - ay) - by * (x - ax)) / det;
      if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6)
        z = Math.max(
          z,
          (p[a + 2] ?? NaN) * (1 - u - v) + (p[b + 2] ?? NaN) * u + (p[c + 2] ?? NaN) * v,
        );
    }
  }
  return Number.isFinite(z) ? z : fallback;
}
