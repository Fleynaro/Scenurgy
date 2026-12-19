import type { Context, Instance, PageInput, Surface, XZ } from "../contracts";
import { boundsOf, dice, inBounds } from "../core/geometry";
import { touches } from "../core/spatial";
import type { Parcel } from "./frontage";
import { corners, offset, relative } from "./metric";
import type { Slot } from "./pockets";
import { screenedCourt } from "./screened-court";

type Bed = XZ & Readonly<{ width: number; depth: number }>;
const margin = 0.62,
  planted = ":screened-planting";
const sameBed = (a: Bed, b: Bed, gap = 0) =>
  Math.abs(a.x - b.x) < (a.width + b.width) / 2 + gap &&
  Math.abs(a.z - b.z) < (a.depth + b.depth) / 2 + gap;
const season = (c: Context) =>
  c.region === "russia" &&
  (c.era === undefined || c.era === "modern") &&
  (c.landUse === undefined || c.landUse === "mixed" || c.landUse === "residential") &&
  c.density !== 0 &&
  c.urbanDetail !== 0 &&
  c.plantCover !== 0 &&
  (c.snow ?? 0) < 0.65 &&
  (c.winter ?? 0) < 0.8;

/** @param lot - Native signed private parcel, not a crop or camera.
 * @param input - Required authored stock and its unchanged page reservations.
 * @param surface - Terrain used by this exact already-certified court.
 * @param slots - All measured construction, routes and activity clearances.
 * @returns One non-interactive planted draw, or nothing on protected/
 * unsupported land. A full-lot exclusion stays in place for generic
 * vegetation; roots are deliberately restricted to certified residual soil. */
export function screenedPlanting(
  lot: Parcel,
  input: PageInput,
  surface: Surface,
  slots: readonly Slot[],
): Instance | undefined {
  const { bounds, lod, signal } = input;
  if (
    lod === 2 ||
    input.crop ||
    signal?.aborted ||
    lot.bench ||
    !season(lot.context) ||
    !inBounds(bounds, lot.at)
  )
    return;
  const cohort = lot.id + screenedCourt;
  const own = slots.filter((s) => s.id.startsWith(cohort));
  const names = new Set(own.map((s) => s.id.slice(cohort.length)));
  if (
    own.length !== 15 ||
    own.length !== slots.length ||
    !["arrival", "transverse", "street", "rear", "screen", "play-paving", "rest-paving"].every(
      (p) => names.has(p),
    )
  )
    return;

  // Stock passed the resolver's native bounds/anchor check in this same
  // signed survey frame. Slots include four stair sweeps, both activity
  // reservations and footings, not just displayed meshes.
  const excluded: Bed[] = slots.map((s) => ({
    ...relative(lot.at, lot.yaw, s.at),
    width: s.width,
    depth: s.depth,
  }));
  const base = surface.groundAt(lot.at);
  if (!Number.isFinite(base)) return;
  const roll = (key: string) => dice(input.map.seed, lot.id + planted + key);
  const local = (x: number, z: number) => offset(lot.at, lot.yaw, x, z);
  const choices: (Bed & { id: string; score: number })[] = [];
  const step = 3.45;
  for (let z = -lot.depth / 2 + 2.35, j = 0; z < lot.depth / 2 - 2.35; z += step, j++)
    for (let x = -lot.width / 2 + 2.2, i = 0; x < lot.width / 2 - 2.2; x += step, i++) {
      const id = ":" + String(i) + ":" + String(j);
      const bed = {
        x: x + (roll(id + ":x") - 0.5) * 1.6,
        z: z + (roll(id + ":z") - 0.5) * 1.6,
        width: 2.48 + 1.6 * roll(id + ":width"),
        depth: 2.18 + 1.52 * roll(id + ":depth"),
      };
      if (
        Math.abs(bed.x) + bed.width / 2 > lot.width / 2 - 1 ||
        Math.abs(bed.z) + bed.depth / 2 > lot.depth / 2 - 1.15 ||
        excluded.some((b) => sameBed(bed, b, margin))
      )
        continue;
      const at = local(bed.x, bed.z),
        ring = corners(at, lot.yaw, bed.width, bed.depth),
        box = boundsOf(ring);
      if (
        !ring.every((p) => inBounds(bounds, p)) ||
        input.protectedLand?.(ring) ||
        input.landUseOverlap?.(ring, ["service", "industrial"]) ||
        input.reservations.some((r) => touches(r.bounds, box))
      )
        continue;
      let dry = true;
      // The above fractions include corners, center and intermediate native
      // ground samples; no generic lawn is projected over slopes or water.
      for (const a of [-0.5, -0.25, 0, 0.25, 0.5])
        for (const b of [-0.5, -0.25, 0, 0.25, 0.5]) {
          const p = local(bed.x + a * bed.width, bed.z + b * bed.depth);
          if (
            !season(input.contextAt(p)) ||
            surface.waterAt(p) !== undefined ||
            surface.wetDistance(p) < 2 ||
            Math.abs(surface.groundAt(p) - base) > 0.001 ||
            Math.abs(surface.urbanReliefAt?.(p) ?? 0) > 0.0001 ||
            Math.abs(surface.urbanLiftAt?.(p) ?? 0) > 0.001
          )
            dry = false;
        }
      if (!dry) continue;
      choices.push({ ...bed, id, score: roll(id + ":rank") + 0.024 * bed.width * bed.depth });
    }
  const beds: typeof choices = [];
  for (const b of choices.sort(
    (a, b) => b.score - a.score || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  )) {
    // Separate masses by more than their boxes. Intentional open sightlines
    // are distinct from bland whole-lot exclusion.
    if (beds.some((p) => sameBed(p, b, 1.25))) continue;
    beds.push(b);
    if (beds.length >= 5) break;
  }
  if (!beds.length) return;
  const c = lot.context;
  const detail = Math.min(1, (c.urbanDetail ?? 1) * (c.plantCover ?? 1));
  const managed = Math.min(
    1,
    0.53 * (c.cost ?? 0.4) + 0.27 * lot.centerScore + 0.2 * roll(":managed"),
  );
  const positions: number[] = [],
    normals: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  let crowns = 0,
    tufts = 0;
  const range = (n: number) => Math.pow(n, 0.74);
  const vertex = (
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    r: number,
    g: number,
    b: number,
  ) => {
    positions.push(x, y, z);
    normals.push(nx, ny, nz);
    colors.push(r, g, b, 1);
  };
  function crown(
    x: number,
    z: number,
    radius: number,
    height: number,
    phase: number,
    tint: number,
  ) {
    const first = positions.length / 3,
      n = 7;
    const r = 0.077 + 0.052 * tint,
      g = 0.189 + 0.09 * tint,
      b = 0.043 + 0.017 * tint;
    for (let k = 0; k < n; k++) {
      const a = phase + (2 * Math.PI * k) / n,
        dx = Math.cos(a),
        dz = Math.sin(a);
      const w = radius * (0.86 + 0.11 * Math.sin(3 * a + phase));
      const lip = height * (0.53 + 0.11 * Math.cos(a * 2 + phase));
      vertex(x + dx * w * 0.68, -0.018, z + dz * w * 0.68, dx, 0, dz, r * 0.8, g * 0.8, b * 0.8);
      vertex(x + dx * w, lip, z + dz * w, dx * 0.8, 0.6, dz * 0.8, r, g, b);
      const q = first + k * 2,
        next = first + ((k + 1) % n) * 2;
      indices.push(q, q + 1, next, next, q + 1, next + 1, q + 1, first + n * 2, next + 1);
    }
    vertex(x, height, z, 0, 1, 0, r * 1.05, g * 1.06, b);
    crowns++;
  }
  for (const { id, ...b } of beds) {
    const span = Math.min(b.width, b.depth),
      phase = roll(id + ":phase") * Math.PI * 2;
    const useShrub = roll(id + ":canopy") < 0.55 + 0.26 * detail;
    if (useShrub) {
      // One asymmetric thicket, not a ruler of identical shrubs.
      const scale = span * (0.205 + 0.024 * managed);
      for (let k = 0; k < (lod === 0 ? 3 : 2); k++) {
        const a = phase + k * 2.3999,
          d = k ? scale * (0.5 + 0.27 * roll(id + ":spread" + String(k))) : 0;
        const radius = scale * (k ? 0.58 + 0.2 * roll(id + ":satellite" + String(k)) : 1.28);
        const h = Math.min(1.05, radius * (1.07 + 0.24 * roll(id + ":height" + String(k))));
        crown(
          b.x + d * Math.cos(a),
          b.z + d * Math.sin(a),
          radius,
          h,
          a,
          roll(id + ":leaf" + String(k)),
        );
      }
    }
    const count = (lod === 0 ? 13 : 7) + Math.round(5 * detail);
    for (let k = 0; k < count; k++) {
      const key = id + ":tuft" + String(k);
      if (roll(key + ":cover") > 0.3 + 0.59 * detail) continue;
      const a = roll(key + ":angle") * 6.283,
        radial = range(roll(key + ":radius"));
      const x = b.x + Math.cos(a) * (b.width / 2 - 0.36) * radial,
        z = b.z + Math.sin(a) * (b.depth / 2 - 0.36) * radial;
      const h = 0.16 + roll(key + ":height") ** 1.8 * (0.58 - 0.22 * managed);
      const tint = roll(key + ":color"),
        r = 0.085 + 0.07 * tint,
        g = 0.184 + 0.096 * tint,
        blue = 0.036 + 0.045 * tint;
      for (let l = 0; l < 3; l++) {
        const p = a + l * 2.3999,
          sx = Math.cos(p) * 0.046,
          sz = Math.sin(p) * 0.046,
          first = positions.length / 3;
        const lean = (0.085 + 0.12 * tint) * (1 + l * 0.11);
        vertex(x - sx, -0.014, z - sz, 0, 1, 0, r * 0.78, g * 0.82, blue);
        vertex(x + sx, -0.014, z + sz, 0, 1, 0, r * 0.78, g * 0.82, blue);
        vertex(
          x + (sz / 0.046) * lean,
          h * (1 - l * 0.08),
          z - (sx / 0.046) * lean,
          0,
          1,
          0,
          r,
          g,
          blue,
        );
        indices.push(first, first + 1, first + 2);
      }
      tufts++;
    }
  }
  if (!positions.length || indices.length > 1800) return;
  // No detachable image atlas: existing low foliage sheets are 128 KiB per
  // occurrence; this signed packet uses only small opaque 3D surfaces.
  return {
    id: lot.id + planted,
    classId: "grass",
    providerId: "generation:screened-garden",
    source: lot.source,
    at: { ...lot.at, y: base },
    yaw: lot.yaw,
    context: c,
    params: { clusters: beds.length, crowns, tufts },
    meshes: [
      {
        part: "screened-understorey",
        material: "garden-foliage",
        color: [1, 1, 1],
        roughness: 0.94,
        positions: new Float32Array(positions),
        normals: new Float32Array(normals),
        colors: new Float32Array(colors),
        indices: new Uint16Array(indices),
      },
    ],
  };
}
