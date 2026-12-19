import { grow, sweep } from "../../species/crown-sweep";
import { prefix, type Side } from "../body/frame";
import type { Draft, V } from "../mesh";
import { atlas, read } from "./atlas";
import type { Portrait } from "./portrait";

/** Register to the actual left and right lower lip vertices in the paired
 * cage, not to a point in front of the old analytical head. Growth stays
 * in local millimetres and each rigid arc shares one moving attachment.
 * @param d - Owning asset. @param f - Posed portrait chart.
 * @param side - Anatomical sign. @param amount - Inherited, trimmed size. */
export function canine(d: Draft, f: Portrait, side: Side, amount: number) {
  if (amount < 0.02) return;
  const lip = read(atlas().bindings, side === 1 ? 6956 : 1823),
    at = f.fit.position(lip);
  const s = f.fit.scale * f.fit.headScale;
  const offsets = f.actions(lip);
  const pos = ([x, y, z]: V): V => [at[0] + x * s, at[1] + y * s, at[2] + z * s];
  sweep(
    d,
    { pos },
    {
      id: "tusk." + prefix(side),
      type: "tusk",
      parent: "lowerLip",
      paint: "enamel",
      arc: grow([0, 0, 0], amount, [
        [0, -2, -10],
        [side * 1.4, -2, 14],
        [side * 4, 12, 18],
        [side * 5, 29, 15],
      ]),
      cuts: [
        [14, 12],
        [9, 8],
        [6, 5],
      ],
      section(t) {
        return [6.8 * amount * (1 - t) ** 0.74, 0.76 + 0.24 * t];
      },
      offsets: () => offsets,
    },
  );
}
