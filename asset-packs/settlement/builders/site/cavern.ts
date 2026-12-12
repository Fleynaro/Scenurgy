import { gradedGallery } from "@scenurgy/nature-pack/landscape";
import type { SiteItem } from "../../site/model";
import {
  mix,
  noise,
  SiteMesh,
  stockSeed,
  Stock,
  type SiteGeometry,
  type SitePoint,
} from "./stream";

/** A separately admitted underground extension may reuse the exact mouth.
 * The callback replaces the end wall, not the whole exterior; its reader
 * must independently verify closure and measure all reachable branches. */
export interface PortalContinuation {
  readonly neck: number;
  readonly vertical: number;
  join(edge: readonly SitePoint[]): void;
}

/** Replace the entire graded centre-to-centre pad, leaving one half-cell
 * untouched on all sides. The exterior ring is fixed exactly at Y=0.
 * @param s - Local frame with +Z facing the assigned approach.
 * @param item - Accepted footprint. @param width - Reserved metres on X.
 * @param depth - Reserved metres on Z. @param seed - Stable instance seed.
 * @param detail - Canonical chamber detail. Whole-site near/far use the two
 * lower costs; an isolated close inspection can request the full rock profile.
 * @param continuation - A separate installed implementation can continue the last ring. */
export function buildCavern(
  s: Stock,
  item: SiteItem,
  width: number,
  depth: number,
  seed: number,
  detail: 8 | 16 | 32 = s.fine ? 16 : 8,
  continuation?: PortalContinuation,
): void {
  const step = width / item.width;
  const half = (width - step) / 2,
    run = (depth - step) / 2;
  if (
    item.support !== "land" ||
    !item.entrance ||
    item.bay ||
    item.joint ||
    Math.abs(depth / item.depth - step) > 1e-6 ||
    half < 2.66 ||
    run < 5.9999
  )
    throw Error("Insufficient gallery pad");
  // The outer terrain is excluded **only** inside a verified graded pad.
  // Keep a terminal wall at least half a metre inside the rear boundary.
  // Keep the historical 0.71 linear scale. The entrance
  // profile and its vertical slope budget do not depend on aperture LOD.
  const vertical = continuation?.vertical ?? 0.71;
  const length = continuation?.neck ?? run - 0.5;
  if (!(length > 0 && length <= run - 0.5 && vertical >= 0.7 && vertical < 1))
    throw Error("Invalid portal extent");
  const segments = detail / 4;
  /** @param u - Lateral coordinate on the canonical 16 m cut.
   * @returns Metres of cover over the pad; asymmetry prevents mirrored walls.
   * Power-two levels share samples because variation is keyed by metres, not indices. */
  const lip = (u: number) => {
    const q = u / 8;
    // A pointed, asymmetric eroded crown meets the grade at both shoulders.
    return (1 - q * q) * (2.55 + 1.65 * noise(seed, Math.round(u) + 10, 51) + 0.34 * q);
  };
  // At full stride a 0.30 grade bounds the combined spherical-foot lift
  // and height change over a half-step. On a short parcel, continue the
  // descent under the hillside rather than putting it all before the gate.
  // Keep an interior fall even on long pads to avoid a level man-made floor.
  const drop = Math.min(4.7 * vertical, run * 0.275);
  const descent = Math.min((4.7 + 0.24) * vertical - drop, length * 0.265);
  const shape = gradedGallery(seed, detail, lip, {
    drop: drop / vertical,
    descent: descent / vertical,
  });
  // Two axis reversals preserve RH face winding. The passage goes from
  // canonical +Z into the hill to local -Z. No part can spill outside this
  // reservation, and the chamber stays under the replacement roof.
  /** @param i - Canonical vertex index. @returns Local right-handed metres.
   * The threshold is on Z=0. Its two sides may be scaled independently but must
   * share the same translation, X scale and elevation at that joining station. */
  const point = (i: number): SitePoint => {
    const u = Number(shape.positions[3 * i]),
      y = Number(shape.positions[3 * i + 1]),
      v = Number(shape.positions[3 * i + 2]);
    return [
      (-u * half) / 8,
      y * vertical,
      v <= 16 ? run * (1 - v / 16) : (-length * (v - 16)) / 24,
    ];
  };
  // Transform the welded stone normals with the inverse transpose of the
  // actual local scale, then rotate into the receiving survey (never translate
  // a normal). This keeps the vault continuous without smoothing across slots.
  const shading: SitePoint[] = [];
  const stains: number[] = [];
  const corners: SitePoint[] = [];
  /** @param v - Linear albedo. @returns Encoded 8-bit swatch channel.
   * SiteMesh stores sRGB swatches and decodes to linear when writing the batch. */
  const srgb = (v: number) =>
    Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
  for (let i = 0; i < shape.positions.length / 3; i++) {
    const local = point(i);
    corners.push(s.point(local));
    const x = (-Number(shape.normals[i * 3]) * 8) / half,
      y = Number(shape.normals[i * 3 + 1]) / vertical,
      z = -Number(shape.normals[i * 3 + 2]) * (local[2] > 0 ? 16 / run : 24 / length);
    const norm = Math.hypot(x, y, z);
    shading.push([(x * s.cos + z * s.sin) / norm, y / norm, (-x * s.sin + z * s.cos) / norm]);
    // Depth reduces indirect skylight gradually; tint is keyed to a welded
    // corner, not a triangle ordinal (which produced visible floor stripes).
    const sky = 1 + Math.max(-0.54, Math.min(0, local[2] / length));
    const channel = (k: number) => srgb(Number(shape.colors[i * 4 + k]) * sky);
    stains.push((channel(0) << 16) | (channel(1) << 8) | channel(2));
  }
  for (const part of shape.surfaces) {
    if (continuation && part.slot === "endwall") {
      // A canonical closing fan is (centre, i, i+1). Return the actual
      // corners of the retiring face loop, including both toes, not a
      // re-sampled ellipse. Neither a cap nor a T-junction can remain.
      const loop = Array.from({ length: part.indexCount / 3 }, (_, i) =>
        point(Number(shape.indices[part.firstIndex + 3 * i + 1])),
      );
      continuation.join(loop);
      continue;
    }
    for (let k = part.firstIndex; k < part.firstIndex + part.indexCount; k += 3) {
      const ids = [
        Number(shape.indices[k]),
        Number(shape.indices[k + 1]),
        Number(shape.indices[k + 2]),
      ];
      const earth = part.slot === "approach" || part.slot === "floor";
      s.mesh.face(
        s.owner,
        part.slot,
        earth ? "earth" : "stone",
        0,
        ids.map((i) => {
          const q = corners[i];
          if (!q) throw Error("Missing stone vertex");
          return q;
        }),
        ids.map((i) => {
          const q = shading[i];
          if (!q) throw Error("Missing stone normal");
          return q;
        }),
        ids.map((i) => Number(stains[i])),
      );
    }
  }

  // Join the exact Float32-visible lintel edge and grade back down to the
  // unmodified far rim. In particular a separate, closed shell is NOT placed
  // over the existing bank. The entire exterior top is native support.
  /** @param i - Transverse station. @param j - Distance row into the hill.
   * @returns Local metre coordinates. The separable sine and parabola vanish
   * at both edges, allowing seeded relief between fixed joints only. */
  const ridge = (i: number, j: number): SitePoint => {
    const u = -8 + (16 * i) / segments,
      t = j / segments;
    const y =
      Math.fround(lip(u)) * (1 - t) +
      Math.sin(Math.PI * t) * (1 - (u / 8) ** 2) * (1.35 + 1.25 * noise(seed, i, j));
    return [(-u * half) / 8, j === segments ? 0 : y * vertical, -t * run];
  };
  for (let j = 0; j < segments; j++)
    for (let i = 0; i < segments; i++) {
      const a = ridge(i, j),
        b = ridge(i, j + 1),
        c = ridge(i + 1, j + 1),
        d = ridge(i + 1, j);
      const tint = mix(0x687952, 0x958e76, 0.22 + 0.55 * noise(seed, i + 40, j));
      s.face("mantle", "earth", tint, a, b, c);
      s.face("mantle", "earth", tint, a, c, d);
    }
}

/** Build only the requested gallery representation for an isolated stock
 * inspection. This path does not claim the adjoining bank or mutate a survey.
 * @param item - Resolved gallery recipe with the reserved odd parcel dimensions.
 * @param step - Station pitch in metres. @param seed - Survey seed, not a local subseed.
 * @param detail - Close (32), worker near (16), worker far (8).
 * @returns Standalone local geometry with per-face semantic ranges. */
export function materializeSiteCavern(
  item: SiteItem,
  step: number,
  seed: number,
  detail: 8 | 16 | 32,
): SiteGeometry {
  if (
    !Number.isSafeInteger(seed) ||
    !(step >= 1 && step <= 10) ||
    item.form !== "hollow:Cavern" ||
    item.width * step < 8 ||
    item.depth * step < 15 ||
    ![item.width, item.depth].every((v) => Number.isInteger(v) && v >= 3 && v < 48 && v % 2 === 1)
  )
    throw Error("Invalid gallery dimensions");
  const mesh = new SiteMesh(detail === 8 ? "far" : "near");
  buildCavern(
    new Stock(mesh, item.id, [0, 0, 0]),
    item,
    item.width * step,
    item.depth * step,
    stockSeed(item.id, seed),
    detail,
  );
  return mesh.finish({ size: 1, cellSize: step, firstRow: 0, endRow: 1 });
}
