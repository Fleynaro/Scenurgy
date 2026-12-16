import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Surface, XZ } from "../contracts";
import { PITCH } from "../terrain/fields";
import { corners, offset } from "./metric";

/** Physical levels in absolute metres, keyed by a single permanent survey.
 * Local positive Z points from the unshifted centre towards the public road. */
export interface Bench {
  deck: number;
  toe: number;
  landing: number;
  edge: number;
  street: number;
  width: number;
  left: number;
  right: number;
}

/** @param b - Measured level control lines.
 * @param x - Lot-local right. @param z - Lot-local forward.
 * @returns Top of the single exposed bearing course, not a second
 * walkable plane laid beneath it. The porch, sill and garage are on the
 * same level, then the path and vehicle apron ease into the kerb grade.
 */
export function level(b: Bench, x: number, z: number) {
  const ratio = Math.max(0, Math.min(1, (z - b.landing) / (b.edge - b.landing)));
  return b.deck + ratio * (b.left + (b.right - b.left) * (0.5 + x / b.width) - b.deck);
}

/** @param surface - Terrain used by the renderer and the road itself.
 * @param at - Survey centre. @param yaw - Local street orientation.
 * @param width - Actual exposed plot width, including any edge return.
 * @param depth - Garden plus house, excluding through walk.
 * @param apron - Kerb strip depth. @param length - Native house depth.
 * @param step - Finished footway offset.
 * @param panel - Optional real stair-to-spur seam and beginning of the public lane.
 * @returns A dry, close-fit retaining plinth or no admissible terrace.
 * Sample the interior, not just a point under the door. Refuse abrupt
 * relief, cut-ins or a driveway too steep for its measured clear length. */
export function surveyBench(
  surface: Surface,
  at: XZ,
  yaw: number,
  width: number,
  depth: number,
  apron: number,
  length: number,
  step: number,
  panel?: { landing: number; lane: number },
): Bench | undefined {
  const rear = depth / 2,
    edge = panel?.lane ?? rear,
    street = rear + apron,
    landing = panel?.landing ?? (length / 2 - 0.5 + 2.65);
  if (edge - landing < 2.5) return;
  const read = (x: number, z: number) => surface.groundAt(offset(at, yaw, x, z));
  const left = read(-width / 2, street) + step,
    right = read(width / 2, street) + step;
  if (Math.abs(left - right) > width * 0.082) return;
  const nx = Math.ceil(width / 3);
  // Clip all underlying field triangles. A ridge between four apparently
  // safe corner samples must never pierce the finished slab.
  const support = surface.bearing?.(
    corners(offset(at, yaw, 0, (landing - rear) / 2), yaw, width, rear + landing),
  );
  if (!support) return;
  const { max: high, min: low } = support;
  const deck = high + 0.074;
  if (
    !Number.isFinite(deck + left + right + low) ||
    high - low > 1.42 ||
    Math.max(Math.abs(left - deck), Math.abs(right - deck)) > (edge - landing) * (panel ? 0.085 : 0.16)
  )
    return;
  const bench = { deck, landing, edge, street, width, left, right, toe: low - 0.16 };
  for (let i = 0; i <= nx; i++)
    for (let j = 0; j <= 4; j++) {
      const x = width * (i / nx - 0.5),
        z = landing + ((street - landing) * j) / 4;
      const y = read(x, z);
      if (y > level(bench, x, z) - 0.02) return;
      bench.toe = Math.min(bench.toe, y - 0.12);
    }
  return bench;
}

/** @param field - Original soil, never the top of the raised lot.
 * @param at - Bench survey origin. @param yaw - Street-relative bearing.
 * @param b - Measured housing bench. @param depth - Unpaved plot depth.
 * @returns Turf wrap on low earth edges, not the concrete toe buried in
 * the ground. Both the ground and the outside run are piecewise linear.
 * Take the exact maximum at ramp changes and at every crossed lattice
 * line, including the (x+z) diagonal of the actual terrain triangles. */
export function sodBanks(field: Surface, at: XZ, yaw: number, b: Bench, depth: number) {
  const half = b.width / 2, rear = -depth / 2;
  const amount = (x: number, z: number, endX: number, endZ: number) => {
    const a = offset(at, yaw, x, z), d = offset(at, yaw, endX, endZ);
    const test = (t: number) => level(b, x + (endX - x) * t, z + (endZ - z) * t) -
      field.groundAt({ x: a.x + (d.x - a.x) * t, z: a.z + (d.z - a.z) * t });
    let peak = Math.max(test(0), test(1));
    if (endZ !== z) {
      peak = Math.max(peak, test((b.landing - z) / (endZ - z)), test((b.edge - z) / (endZ - z)));
    }
    const cross = (p: number, q: number) => {
      const start = Math.min(p, q), end = Math.max(p, q);
      for (let v = (Math.floor(start / PITCH) + 1) * PITCH; v < end; v += PITCH)
        peak = Math.max(peak, test((v - p) / (q - p)));
    };
    cross(a.x, d.x);
    cross(a.z, d.z);
    cross(a.x + a.z, d.x + d.z);
    // One curb of soil can carry a rolled sod lip. Taller retaining
    // sections progressively expose stone and keep the high cut intact.
    const t = Math.max(0, Math.min(1, (0.38 - peak) / 0.13));
    return t * t * (3 - 2 * t);
  };
  return { rear, back: amount(-half, rear, half, rear),
    left: amount(-half, rear, -half, b.street), right: amount(half, rear, half, b.street) };
}

/** @param meshes - Immutable local stock. @param b - Approved terrace.
 * @param x - Anchor X. @param z - Anchor Z. @param y - Actual occurrence Y.
 * @param slab - Paving has a blind retaining side down to undisturbed soil.
 * @param rise - Height of the standard course.
 * @param banks - Optional signed outer faces of a low planted bench.
 * @returns A copy of only the displaced streams. Do not mutate a cached
 * supplier template shared with another address or tilt the house itself. */
export function bed(
  meshes: readonly GalleryMesh[],
  b: Bench,
  x: number,
  z: number,
  y: number,
  slab: boolean,
  rise: number,
  banks?: ReturnType<typeof sodBanks>,
) {
  // Paving is a continuous graded sheet. A fence instead keeps the stock
  // normals of the rigid joinery, especially post caps: the ground ramp
  // must not replace their bevel normals. Its feet still follow every
  // survey sample. Identical runs now also share their entire normal
  // stream, but not a single displaced position or semantic occurrence.
  return meshes.map((m) => {
    const p = m.positions.slice(),
      n = slab ? m.normals?.slice() : m.normals;
    // Grass grows on the terrace, not down the vertical soil cut.
    // Keep all support triangles and their IDs; remap only the skirt's
    // pigment and project its UVs down the face instead of stretching
    // the last texel of turf over the entire retaining wall.
    const face = slab && m.material === "garden-soil" && n;
    const colors = face ? new Float32Array((p.length / 3) * 4) : undefined;
    const uv = face ? m.surfaceMap?.uv.slice() : undefined;
    // Linear vertex RGB multiplies the material. Using the grass pigment
    // on a vertical facing would tint even a neutral stone green. Factor
    // that pigment out and restore its exact linear value only on top.
    if (colors) {
      const crown = [...m.color.map((c) => Math.pow(c, 2.2)), 1];
      for (let i = 0; i < colors.length; i += 4) colors.set(crown, i);
      // Terrain-tinted lawns carry a second, linear factor at the
      // native lattice phase. Far has no map: its mean material tint
      // is already included above. Cut faces below stay neutral.
      if (m.colors) {
        for (let i = 0; i < colors.length; i++) colors[i] = Number(colors[i]) * Number(m.colors[i]);
      }
    }
    for (let i = 0; i < p.length; i += 3) {
      const u = x + Number(p[i]),
        v = z + Number(p[i + 2]),
        h = level(b, u, v);
      const original = Number(p[i + 1]);
      p[i + 1] = slab ? b.toe - y + (original / rise) * (h - b.toe) : original + h - y;
      if (colors && n && Math.abs(Number(n[i + 1])) < 0.1) {
        const top = original > rise / 2;
        const side = Number(n[i]), back = Number(n[i + 2]);
        const wrap = !banks ? 0 :
          Math.abs(side) > 0.95 && Math.abs(u - Math.sign(side) * b.width / 2) < 1e-4
            ? (side < 0 ? banks.left : banks.right)
            : back < -0.95 && Math.abs(v - banks.rear) < 1e-4 ? banks.back : 0;
        const stone = top ? [0.345, 0.319, 0.284] : [0.192, 0.168, 0.147];
        for (let k = 0; k < 3; k++) {
          const j = (i / 3) * 4 + k;
          colors[j] = Number(stone[k]) * (1 - wrap) + Number(colors[j]) * wrap;
        }
        if (wrap) {
          // Retain the crown UV and turn its shading over the lip. This
          // changes no positions or winding: the vertical wall remains
          // present, and its two triangles cannot become a floor.
          const s = Math.hypot(1 - wrap, wrap);
          n[i] = side * (1 - wrap) / s;
          n[i + 1] = wrap / s;
          n[i + 2] = back * (1 - wrap) / s;
          continue;
        }
        if (uv) {
          uv[(i / 3) * 2] = (Math.abs(side) > 0.5 ? v : u) * 0.49;
          uv[(i / 3) * 2 + 1] = Number(p[i + 1]) * 0.72;
        }
      }
      if (slab && n && Math.abs(Number(n[i + 1])) > 0.95) {
        const dx = (level(b, u + 0.1, v) - level(b, u - 0.1, v)) * 5;
        const dz = (level(b, u, v + 0.1) - level(b, u, v - 0.1)) * 5;
        const sign = Math.sign(Number(n[i + 1])) / Math.hypot(1, dx, dz);
        n[i] = -sign * dx;
        n[i + 1] = sign;
        n[i + 2] = -sign * dz;
      }
    }
    return {
      ...m,
      positions: p,
      ...(n && { normals: n }),
      ...(colors && { colors, color: [1, 1, 1] as const }),
      ...(uv && m.surfaceMap && { surfaceMap: { ...m.surfaceMap, uv } }),
    };
  });
}
