import type { Workshop } from "../../technical/plan";
import { turn, type Point, type Finish } from "../../technical/mesh";

/** Shared weather case, separate from any fuel, burner, seat or circuit. */
export type CaseDials = Readonly<{
  width: number;
  depth: number;
  height: number;
  post: number;
  roof: number;
  crossbars: number;
  ventCount: number;
}>;

/** @param g - Working stock. @param p - Native housing millimetres.
 * @param seat - Exact case base in the same authoring frame. The original
 * carry lantern uses the origin; the exterior mount sets its real offset.
 * @returns Body radius and cap top, in the same units. */
export function lanternCase(
  g: Workshop,
  p: CaseDials,
  seat: Point = [0, 0, 0],
  band: Finish = "accent",
) {
  const { width: w, depth: d, height: h, post: t, roof, crossbars, ventCount } = p;
  const at = (x: number, y: number, z = 0): Point => [seat[0] + x, seat[1] + y, seat[2] + z];
  g.box("frame.plinth", "shell", at(0, 12), [w + 9, 24, d + 9], 4);
  g.box("frame.top", "shell", at(0, h + 32), [w + 12, 19, d + 12], 4);
  for (const side of [-1, 1]) {
    for (const s of [-1, 1])
      g.box(
        "frame.post" + String(side) + "s" + String(s),
        "shell",
        at((side * (w - t)) / 2, h / 2 + 23, (s * (d - t)) / 2),
        [t, h + 3, t],
        2,
      );
    g.box("pane.front" + String(side), "glass", at(0, h / 2 + 23, (side * (d - t)) / 2), [
      w - 2 * t,
      h,
      2,
    ]);
    g.box("pane.side" + String(side), "glass", at((side * (w - t)) / 2, h / 2 + 23), [
      2,
      h,
      d - 2 * t,
    ]);
    for (let i = 0; i < crossbars; i++) {
      const y = 23 + (h * (i + 1)) / (crossbars + 1);
      g.box(
        "guard.side" + String(side) + "rail" + String(i),
        "shell",
        at(0, y, (side * d) / 2),
        [w, 5, 4],
        0.8,
        1,
      );
    }
  }
  // Physical height includes the frame and independently controlled vent stack.
  const top = h + 39 + roof,
    r = Math.min(w, d);
  g.rod("hood.cap", "shell", at(0, h + 39), at(0, top), r * 0.61, r * 0.26);
  g.rod("hood.band", band, at(0, top - 15), at(0, top + 5), r * 0.29);
  for (let i = 0; i < ventCount; i++)
    g.rod(
      "hood.slot" + String(i),
      "ink",
      at(0, top - 5),
      at(
        r * 0.308 * Math.cos((turn * i) / ventCount),
        top - 5,
        r * 0.308 * Math.sin((turn * i) / ventCount),
      ),
      3,
      3,
      0,
      true,
    );
  return { r, top: seat[1] + top };
}
