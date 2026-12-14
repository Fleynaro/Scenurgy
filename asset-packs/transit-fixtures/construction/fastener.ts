import type { Vec3 } from "@scenurgy/contracts";
import { type Survey, up } from "./survey";

/** The little turning below forms the seat around an existing bolt,
 * without burying its painted head in an oversized generic cylinder.
 * @param at - Washer face in the support plane, in metres. A shore
 * mounting faces +Z; deck fittings use the same section pointing up.
 * @param outer - Washer diameter. @param depth - Visible bolt height. */
export function ferrule(
  w: Survey,
  group: string,
  i: number,
  at: Vec3,
  outer: number,
  depth: number,
  deck: boolean,
) {
  const [x, y, z] = at;
  const point = (d: number): Vec3 => (deck ? [x, y + d, z] : [x, y, z + d]);
  const axis = deck ? ({ rotation: up, last: 0 } as const) : ({ last: 0 } as const);
  w.piece(
    `${group}.collar.${String(i)}`,
    "alloy",
    point(depth * 0.16),
    [outer * 0.836, outer * 0.836, depth * 0.36],
    { ...axis, bore: 0.705 },
    "sleeve",
  );
  if (w.ultra) {
    // The raised head is slotted between two jaws rather than painted
    // with a black line. Each cheek bears on the end of the actual pin.
    for (const side of [-1, 1]) {
      const [u, v, t] = point(depth * 1.043);
      w.piece(
        `${group}.cap.${String(i)}.${String(side + 1)}`,
        "alloy",
        [u + side * outer * 0.108, v, t],
        [outer * 0.16, outer * 0.41, depth * 0.13],
        { ...axis, bevel: Math.min(depth * 0.032, outer * 0.016) },
      );
    }
  }
}
