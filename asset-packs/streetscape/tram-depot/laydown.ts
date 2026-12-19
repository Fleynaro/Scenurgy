import type { Assembly } from "../construction/assembly";
import type { V } from "../construction/frame";

/** @param w - Existing depot assembly receiving all parts and collisions.
 * @param point - Converts positive service-wing metres to the selected side of the shed.
 * @param inner - Start of the strip beyond the main shed and its service walk.
 * @param outer - End set back from the motor gate for visibility and turning.
 * @param fenceZ - Inside face of the front fence (local longitudinal metres).
 * @param laneZ - Nearest edge of the continuous motor lane.
 * @param fill - Fraction of usable strip requested for outdoor maintenance stock.
 * @param foundation - Distance from the installation datum down to prepared ground.
 * Shallow strips cannot hold material plus a loading-side footway. Short bays
 * store sleepers; long bays can take rail sections. Never expand the site. */
export function addLaydown(
  w: Assembly,
  point: (u: number, y: number, z: number) => V,
  inner: number,
  outer: number,
  fenceZ: number,
  laneZ: number,
  fill: number,
  foundation: number,
) {
  const available = (outer - inner) * fill;
  const rear = fenceZ + 0.26,
    front = laneZ - 0.86;
  if (front - rear < 1.16 || available < 3.8) return;
  const count = Math.max(1, Math.ceil(available / 11));
  let remaining = available - (count - 1) * 1.25,
    cursor = inner;
  if (remaining < count * 3.8) return;
  const z = (rear + front) / 2,
    group = "campus.laydown";
  for (let i = 0; i < count; i++) {
    // Fit a full rail bay when possible; reserve enough space for each smaller bundle.
    const len = i === count - 1 ? remaining : Math.min(10.2, remaining - (count - i - 1) * 3.8);
    const u = cursor + len / 2;
    cursor += len + 1.25;
    remaining -= len;
    const id = "bay." + i;
    w.box(group, "base", id, "joint", point(u, (0.04 - foundation) / 2, z), [
      len,
      0.04 + foundation,
      1.16,
    ]);
    const usable = len - 0.36;
    if (usable > 5.2 && (i === 0 || i < count - 1)) {
      // Continuous sections bear on timbers; web + head detail drops with distance.
      for (const sign of [-1, 1])
        w.box(
          group,
          "stave",
          id + ".bearer." + sign,
          "wood",
          point(u + sign * usable * 0.34, 0.18, z),
          [0.24, 0.28, 1.08],
        );
      for (let j = 0; j < 3; j++) {
        const station = z + (j - 1) * 0.31;
        w.box(group, "rail", id + ".foot." + j, "trim", point(u, 0.35, station), [
          usable,
          0.06,
          0.15,
        ]);
        w.box(
          group,
          "rib",
          id + ".web." + j,
          "metal",
          point(u, 0.425, station),
          [usable, 0.09, 0.052],
          { last: 1 },
        );
        w.box(
          group,
          "rail",
          id + ".head." + j,
          "metal",
          point(u, 0.494, station),
          [usable, 0.048, 0.084],
          { last: 1 },
        );
      }
    } else {
      // Smaller bundles fit shorter frontages; the service aisle stays clear.
      const stacks = Math.floor(usable / 3.05);
      for (let b = 0; b < stacks; b++) {
        const x = u + (b - (stacks - 1) / 2) * 3.05;
        for (let h = 0; h < 3; h++)
          for (let j = 0; j < 3; j++)
            w.box(
              group,
              "stave",
              id + ".tie." + b + "." + h + "." + j,
              "wood",
              point(x, 0.13 + h * 0.18, z + (j - 1) * 0.29),
              [2.65, 0.18, 0.28],
            );
        for (const sign of [-1, 1])
          w.box(
            group,
            "band",
            id + ".strap." + b + "." + sign,
            "trim",
            point(x + sign * 0.86, 0.584, z),
            [0.064, 0.008, 0.86],
            { last: 0 },
          );
      }
    }
  }
}
