import { checkedGalleryValues } from "@scenurgy/asset-sdk";
import {
  checkSeat,
  councilDefaults,
  seatDefaults,
  seatFields,
  type SeatSettings,
  type TowerLod,
} from "../controls";
import { type Paint, type Role } from "../identity";
import { Frame, Stock, up, down, tau, at } from "../stock";
import { resident, seatMount } from "../resident";

/** Height, X width, depth, signed fore/aft centre, signed transverse centre.
 * Positive Z is toward the chair back. All dimensions are in metres. */
type Section = readonly [number, number, number, number, number?];

/** A horizontal loft works for a sweeping backrest as well as a tapering
 * plinth. Rounded section corners grow into the low seat's pod silhouette.
 * @param s - Shared writer. @param f - Seat datum on the finished pavement.
 * @param key - Semantic path. @param role - Seat component. @param t - Finish.
 * @param rows - Monotonically increasing cross sections. @param curve - Fraction
 * of each half-extent softened around the four corners, clamped below one. */
function loft(
  s: Stock,
  f: Frame,
  key: string,
  role: Role,
  t: Paint,
  rows: readonly Section[],
  curve: number,
) {
  const steps = s.lod === 0 ? 4 : s.lod === 1 ? 2 : 1,
    blend = Math.min(0.996, curve);
  const loops = rows.map(([y, w, d, z, x = 0]) => {
    const points = [];
    for (let q = 0; q < 4; q++)
      for (let j = 0; j <= (blend ? steps : 0); j++) {
        const a = (tau * (q + j / steps)) / 4;
        const u = (q === 0 || q === 3 ? 1 : -1) * (1 - blend) + blend * Math.cos(a),
          v = (q < 2 ? 1 : -1) * (1 - blend) + blend * Math.sin(a);
        points.push(f.point(x + (u * w) / 2, y, z + (v * d) / 2));
      }
    return { points, center: f.point(x, y, z) };
  });
  for (let k = 0; k < loops.length; k++) {
    const a = at(loops[k]),
      b = loops[k + 1];
    for (let i = 0; i < a.points.length; i++) {
      const j = (i + 1) % a.points.length,
        p = at(a.points[i]),
        q = at(a.points[j]);
      if (k === 0 || !b) s.skin(key, role, t, k === 0 ? down : up, [a.center, p, q]);
      if (b)
        s.skin(
          key,
          role,
          t,
          [q[2] - p[2], 0, p[0] - q[0]],
          [p, q, at(b.points[j]), at(b.points[i])],
        );
    }
  }
}

/** @param c - Parent geometry. @param i - Zero-based place number. @returns
 * Local parameter edits; neither preset names nor seat number selects a mesh. */
export function chairAt(c: typeof councilDefaults, i: number): SeatSettings {
  const low = c.lowEvery > 0 && (i + 1) % c.lowEvery === 0;
  const wide = !low && c.wideEvery > 0 && (i + 1) % c.wideEvery === 0;
  return {
    ...c,
    seatBack: low
      ? Math.max(c.seatBase + 0.42, c.seatBack * 0.57)
      : wide
        ? Math.max(c.seatBase + 0.32 + c.armRise, c.seatBack * 0.84)
        : c.seatBack,
    armRise: low ? 0 : c.armRise,
    seatCurve: low ? 1 : wide ? 0.07 : c.seatCurve,
    armFlare: wide ? 0.28 : c.armFlare,
  };
}

/** Reusable seat that can be seated on any meter-scale mount. No person,
 * circuit or sitting animation is implied by these static solid proxies. */
export class CouncilSeatBuilder {
  /** @param s - Tower or object writer. @param f - Rigid seat placement.
   * @param key - Stable mounted address. @param c - Independent chair edits. */
  fabricate(s: Stock, f: Frame, key: string, c: SeatSettings) {
    checkSeat(c);
    s.name(key, "seat", f.origin);
    const w = c.seatWidth,
      d = c.seatDepth,
      b = c.seatBase,
      h = c.seatBack,
      round = c.seatCurve,
      rise = b + 0.23,
      zBack = d * (0.39 - c.seatRake);
    // Use the same conservative contact at all three levels. The box cap is
    // the actual seat height, not a solid wall across the whole chair.
    s.box(key, "seat", "stone", f.shift(0, rise / 2, 0), w * 0.98, rise, d * 0.96, "contact");
    s.box(
      key,
      "seat",
      "stone",
      f.shift(0, (rise + h) / 2, d * 0.31),
      w * 0.84,
      h - rise,
      d * 0.36,
      "contact",
    );
    loft(
      s,
      f,
      key + ".base",
      "pedestal",
      "stone",
      [
        [0, w, d, 0],
        [b, 0.85 * w, 0.88 * d, 0],
      ],
      round,
    );
    loft(
      s,
      f,
      key + ".shell",
      "shell",
      "onyx",
      [
        [b, 0.85 * w, 0.87 * d, 0],
        [b + 0.1, w * 0.86, d * 0.86, 0],
      ],
      round,
    );
    loft(
      s,
      f,
      key + ".pad",
      "cushion",
      "cloth",
      [
        [b + 0.1, w * 0.72, d * 0.72, -0.045 * d],
        [rise - 0.02, w * 0.74, d * 0.74, -0.045 * d],
        [rise, w * 0.68, d * 0.68, -0.045 * d],
      ],
      round,
    );
    // Broad shoulders and a curved cradle are continuously blended by width
    // and corner radii. A smaller seat keeps its own human-scale plinth.
    const shoulders = 0.68 + c.armFlare,
      baseWidth = 0.76 + round * 0.08;
    loft(
      s,
      f,
      key + ".spine",
      "shell",
      "shade",
      [
        [b + 0.1, w * baseWidth, d * 0.29, zBack],
        [rise + 0.05, w * baseWidth, d * 0.27, zBack],
        [Math.max(rise + 0.06, h * 0.9), w * shoulders, d * 0.21, 0.385 * d],
        [h, w * shoulders * 0.81, d * 0.15, 0.393 * d],
      ],
      round,
    );
    loft(
      s,
      f,
      key + ".back",
      "back",
      "cloth",
      [
        [rise - 0.03, w * 0.65, d * 0.14, zBack - d * 0.13],
        [h - 0.085, w * shoulders * 0.91, d * 0.145, 0.27 * d],
        [h, w * shoulders * 0.78, d * 0.12, 0.3 * d],
      ],
      Math.max(0.08, round),
    );
    if (s.lod === 0) {
      loft(
        s,
        f,
        key + ".head",
        "trim",
        "welt",
        [
          [h - 0.077, w * shoulders * 0.93, d * 0.16, 0.25 * d],
          [h - 0.046, w * shoulders * 0.9, d * 0.16, 0.262 * d],
        ],
        round,
      );
      loft(
        s,
        f,
        key + ".foot",
        "trim",
        "rim",
        [
          [0.02, w * 1.002, d * 1.002, 0],
          [0.046, w * 0.982, d * 0.982, 0],
        ],
        round,
      );
    }
    if (c.armRise > 0)
      for (const sign of [-1, 1]) {
        const x = sign * w * 0.39,
          k = key + (sign > 0 ? ".right" : ".left"),
          top = rise + c.armRise;
        s.box(
          k,
          "arm",
          "stone",
          f.shift(x, (rise + top) / 2, 0),
          w * 0.17,
          c.armRise,
          d * 0.72,
          "contact",
        );
        loft(
          s,
          f,
          k,
          "arm",
          "stone",
          [
            [b + 0.09, 0.13 * w, d * 0.82, 0, x],
            [rise + Math.min(0.01, c.armRise / 2), 0.13 * w, d * 0.76, 0, x],
            [
              top,
              0.15 * w,
              d * (0.45 + c.armFlare),
              d * (0.15 - c.armFlare * 0.4),
              x * (1 + c.armFlare / 4),
            ],
          ],
          round,
        );
        if (s.lod !== 2)
          loft(
            s,
            f,
            k + ".rest",
            "cushion",
            "cloth",
            [
              [
                top,
                w * 0.15,
                d * (0.45 + c.armFlare),
                d * (0.15 - c.armFlare * 0.4),
                x * (1 + c.armFlare / 4),
              ],
              [
                top + 0.052,
                w * 0.119,
                d * (0.43 + c.armFlare),
                d * (0.15 - c.armFlare * 0.4),
                x * (1 + c.armFlare / 4),
              ],
            ],
            round,
          );
      }
  }
  /** @param lod - One resident level. @param edits - Public seat controls.
   * @returns The same chair used by both tower mounts, without a room. */
  async build(lod: TowerLod = 0, edits: Partial<SeatSettings> = {}) {
    const c = checkSeat(
      checkedGalleryValues(
        { fields: seatFields },
        { ...seatDefaults, ...edits, lod },
      ) as SeatSettings,
    );
    const f = new Frame([0, 0, 0]),
      s = new Stock({ ...councilDefaults, ...c }, lod, f, "seat");
    return resident(s, () => {
      this.fabricate(s, f, "tower", c);
    }, [seatMount("tower.plug", f, true)]);
  }
}
export const seatBuilder = new CouncilSeatBuilder();
export const buildCouncilSeat = (lod: TowerLod = 0, patch: Partial<SeatSettings> = {}) =>
  seatBuilder.build(lod, patch);
