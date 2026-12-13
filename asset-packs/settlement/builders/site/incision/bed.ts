import { sitePedestrian } from "../../../site/model";
import type { KarstPlan } from "../karst-plan";
import { noise, type SitePoint } from "../stream";

/** @param x - Normalised offset. @returns A closed taper with zero end slopes. */
const smooth = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x));
/** @param x - Proposed rise. @param top - Positive limit in metres.
 * @returns The grade-bounded correction without changing its sign. */
const limit = (x: number, top: number) => Math.max(-top, Math.min(top, x));

// The transverse turn happens in the common hall, not at the first
// divider. Keep its entire swept support plus one quantised stride.
// Beyond that, each passage is free to develop its own incision level.
const halfWalk =
  sitePedestrian.radius +
  sitePedestrian.skinMetres +
  sitePedestrian.lateralMarginM +
  sitePedestrian.stepMetres;

/** @param plan - Real metric axis, split and wall reservations.
 * @param seed - Stable owner key. @returns A piecewise linear channel
 * for each dry lane. Sample the same 13 physical stations in every LOD.
 * Keys belong to the rock interval, not its splitting order, so building
 * a daughter before another cannot change their common seam. */
export function channelBed(plan: KarstPlan, seed: number) {
  const { pitch, lanes, advance } = plan;
  const phase = 2 * Math.PI * noise(seed, 27, 841);
  // The exterior decline already spends <=0.027 m per reach. Limit the
  // extra rise by horizontal length, and also fence the absolute bottom
  // above the stock's -5 m extent. This cap is a design choice only;
  // the receiver measures actual surface derivatives after transfer.
  const maximum = Math.min(0.175, 0.16 * advance);
  const beds = Array.from({ length: lanes }, (_, i) => {
    const offset = phase + 2.41 * i + 1.4 * noise(seed, i, 842);
    const bias = (noise(seed, i, 843) - 0.55) * 0.21;
    const h = [0, 0, 0, 0];
    for (let j = 4; j <= 13; j++) {
      const aim =
        bias + 0.216 * Math.sin(0.79 * j + offset) + 0.056 * Math.sin(1.51 * j + phase + i);
      const previous = Number(h[j - 1]);
      h.push(Math.max(-0.255, Math.min(0.202, previous + limit(aim - previous, maximum))));
    }
    return h;
  });
  /** @param i - Transverse lane. @param t - Fractional axial reach.
   * @returns Height correction, metres. Intermediate vertices lie on
   * the actual coarse grade rather than sampling another noise octave. */
  function lift(i: number, t: number) {
    const lane = beds[i];
    if (!lane) throw Error("Missing dry route");
    const j = Math.min(12, Math.floor(t));
    return Number(lane[j]) * (j + 1 - t) + Number(lane[j + 1]) * (t - j);
  }
  /** @param t - Axial position in reaches.
   * @returns Remaining track wander near a closure. The last cap must
   * frame the real dry rail: a viewer measuring the middle of a skew
   * terminal should not sample the shoulder of a neighbouring lane. */
  const wander = (t: number) => Math.min(1, Math.max(0, 12 - t));
  /** @param i - Lateral boundary (integer lane edge). @param t - Reach.
   * @returns Foot recess as a fraction of lane pitch. Allow a buttress
   * to taper out or gather into a shelf without consuming the dry strip.
   * With 0.075 pitch bend and 0.057 overhang the worst lateral wall
   * distance is (0.5-0.075-0.218-0.057)*3.2 = 0.48 metres. */
  function gap(i: number, t: number) {
    return (
      0.145 +
      0.048 * Math.cos(2.36 * i + 0.92 * t + phase) +
      0.025 * Math.sin(1.63 * t + phase - 0.47 * i)
    );
  }
  /** @param low - First lane in the branch. @param high - Exclusive end.
   * @param t - Axial reach. @param y - Unperturbed support in metres.
   * @param z - Shared transverse station. @param edge - Actual base X
   * coordinate of each boundary (already includes movement and recess).
   * @returns Exactly three transverse intervals per lane. No tessellation
   * crosses a grade break or projects a talus face onto the walking strip. */
  function floor(
    low: number,
    high: number,
    t: number,
    y: number,
    z: number,
    edge: (i: number) => number,
  ) {
    const points: SitePoint[] = [];
    // Low banks extend partway into the vestibule, then disappear
    // completely across the turn. With the smallest pitch, half a reach
    // is still >0.42 m on each side of that whole transverse landing.
    const wash = smooth(t) * smooth((1.5 - t) * 2);
    const ramp = smooth((t - 2.5) * 1.4);
    /** @param x - Transverse offset in metres. @param grade - Height
     * relative to the shared grade. Emit one ordered support corner. */
    function add(x: number, grade: number) {
      const shoulder = wash * smooth((Math.abs(x / pitch) - 0.55) / 0.29);
      points.push([x, y + grade + shoulder * (0.23 + 0.13 * Math.sin(x * 0.92 + phase)), z]);
    }
    for (let i = low; i <= high; i++) {
      const x = edge(i),
        u = 0.74 * t + 1.53 * i + phase;
      // When one gallery becomes two, the divide has a single shared
      // sill. Its elevation depends on both channels, not on which branch
      // happens to own the current strip. Away from the axis, the sloping
      // fan can now meet the old toe of the wall well above the foot track.
      const bank = 0.4 + 0.21 * Math.sin(u) + 0.125 * Math.cos(1.63 * u + i);
      const next = lift(Math.min(i, lanes - 1), t),
        prev = lift(Math.max(0, i - 1), t);
      add(x, Math.max(prev, next) + ramp * bank);
      if (i === high) break;
      const centre = (lanes / 2 - i - 0.5) * pitch;
      add(centre + halfWalk, next);
      add(centre - halfWalk, next);
    }
    return points;
  }
  // Sample the maximum once per quarter-reach, never once per corner.
  // This table covers each lower detail since their station sets nest.
  const ceiling = Array.from(
    { length: 53 },
    (_, j) => 1.91 + Math.max(0, ...beds.map((_, i) => lift(i, j / 4))),
  );
  /** @param u - Continuous transverse lane index.
   * @param t - Axial reach. @param rise - Old vault height, metres.
   * @returns Varying chamber clearance. Always reserve headroom above
   * the higher adjacent track, including on a diagonal across two lanes. */
  function vault(u: number, t: number, rise: number) {
    const bed = 0.91 * t + u * 1.85 + phase;
    const roll = 0.46 * Math.cos(bed) + 0.24 * Math.sin(0.9 * u - 0.48 * t + phase);
    return Math.max(Number(ceiling[4 * t]), Math.min(3.59, rise + roll));
  }
  /** @param i - Fractional lateral distance from the near wall in pitches.
   * @param n - Width of the passage in pitches. @param t - Axial reach.
   * @returns Extra shear at a broad interior roof. A future fork shares
   * one slanted tip, whereas already exposed sides keep their clearance.
   * The extra derivative is bounded by .087*(1.57+1.5) pitch per lane;
   * the tightest shoulder span before this shear is .564*.829 pitch. */
  function rake(i: number, n: number, t: number) {
    const weight = smooth(Math.min(i, n - i));
    return 0.087 * pitch * weight * Math.sin(1.57 * i + 0.68 * t + phase);
  }
  return { floor, gap, vault, rake, wander };
}

export type ChannelBed = ReturnType<typeof channelBed>;
