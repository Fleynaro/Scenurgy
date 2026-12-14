import type { Aircraft, V } from "../mesh";
import type { Side } from "./skin";
import { mix } from "./skin";

/** @param a - Resolved drawing. @param id - Articulated pressure door.
 * @param side - Sign of outboard X. @param anchor - Sill hinge in metres.
 * @param opening - Fraction of the full door swing. @param move - Current
 * leaf transform with an optional offset along its original outside normal.
 *
 * The curved shell can end well above ground on a tall gear. Keep the sill
 * end pinned as the last part of the travel deploys two telescoping side
 * stringers. The treads sit between them. Use a smoothstep so the extension
 * has zero endpoint velocity at release and at the display plane. */
export function stairs(
  a: Aircraft,
  id: string,
  side: Side,
  anchor: V,
  opening: number,
  move: (x: number, y: number, lift?: number) => V,
) {
  const count = a.p.stairCount,
    folded = move(0, 1),
    length = Math.hypot(folded[0] - anchor[0], folded[1] - anchor[1]);
  const u = Math.max(0, (opening - 0.72) / 0.28),
    release = u * u * (3 - 2 * u);
  const run = Math.max(anchor[1] * 1.12, side * (folded[0] - anchor[0]) * 1.32, length * 0.86);
  const rise = mix(length, anchor[1], release) / count;
  const half = Math.abs(move(0.78, 0)[2] - anchor[2]);
  const rail = Math.min(rise * 0.17, half * 0.14);
  // The two rails span the same longitudinal interval in both poses.
  // At rest, hide them just behind the opaque panel. Fully unfolded,
  // inset the last cross section by half its projected vertical gauge.
  const offset = Math.min(0.07 * length, 0.14 * a.d.r);
  // A pitched rectangular beam extends below its end datum by half
  // the thickness times the cosine of the slope. The correction itself
  // changes that slope. Five contractions put it below upload precision.
  let drop = anchor[1];
  for (let i = 0; i < 5; i++) drop = anchor[1] - (rail * 0.5 * run) / Math.hypot(run, drop);
  const top = move(0, -1, -offset),
    bottom = move(0, 1, -offset);
  /** @param f - Relative station down the ladder. @param edge - Signed
   * position across the treads. @returns Interpolated ladder centreline. */
  const at = (f: number, edge: number): V => [
    mix(mix(top[0], bottom[0], f), anchor[0] + side * f * run, release),
    mix(mix(top[1], bottom[1], f), anchor[1] - f * drop, release),
    anchor[2] + edge * half,
  ];
  for (const edge of [-1, 1]) {
    const uid = id + (edge < 0 ? ".aftRail" : ".foreRail");
    a.add(
      uid,
      "StairStringer",
      at(0.5, edge),
      ["metal"],
      (m) => {
        m.beam("metal", at(0, edge), at(1, edge), rail, rail);
      },
      1,
    );
  }
  for (let i = 0; i < count; i++) {
    const f = (i + 0.5) / count;
    a.add(
      id + ".tread" + String(i),
      "StairTread",
      at(f, 0),
      ["metal"],
      (m) => {
        m.beam(
          "metal",
          at(f, -1),
          at(f, 1),
          mix(Math.min(offset, 0.8 * rise), (0.89 * run) / count, release),
          rise * 0.15,
        );
      },
      1,
    );
  }
}
