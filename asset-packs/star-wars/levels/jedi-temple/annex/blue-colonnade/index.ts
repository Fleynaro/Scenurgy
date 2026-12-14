import type { HallDetail } from "../../halls/controls";
import { profile, type Piece } from "../kit";
import { runFields, colonnade } from "../colonnade";

/** The dark fluting and light bevelled stone side cheeks are different
 * assemblies from the metal cove in the terminal colonnade. */
export const blueProfile = profile(
  {
    ...runFields,
    height: [4.7, 9, 0.1, 6.4, "Clear ceiling (m)", "Plan"],
    piers: [2, 8, 1, 4, "Pairs per straight leg", "Structure"],
    runnerWidth: [1.4, 3.6, 0.05, 2.9, "Carpet width (m)", "Pavement"],
    flutes: [5, 18, 1, 12, "Flutes per shaft", "Structure"],
    bevel: [0.14, 0.72, 0.01, 0.53, "Slope rise (m)", "Structure"],
    footing: [0.67, 1.27, 0.01, 0.87, "Stone plinth height (m)", "Structure"],
  },
  {
    fabric: 0x234ca5,
    trim: 0xe6dfd2,
    floor: 0xe9e6e2,
    wall: 0xcdc6bd,
    stone: 0x313137,
    grain: 0.08,
  },
  true,
);
/** Local +Z is the inward axis. The plinth has a small chamfered
 * ledge and a sharply inclined shoulder meeting the fluted shaft. */
export function flutedPier(p: Piece, c: typeof blueProfile.defaults) {
  const r = c.radius,
    t = c.footing,
    h = c.height,
    d = r + 0.116;
  const shaft = p.child("shaft", "column", [0, 0, d]);
  shaft.turn(
    "stone",
    [
      [t, r],
      [h - t, r],
    ],
    shaft.steps(32, 18, 9),
  );
  shaft.turn(
    "stone",
    [
      [t, r],
      [h - t, r],
    ],
    16,
    1,
    0,
    "proxy",
  );
  if (p.w.lod !== 2)
    for (let i = 0; i < c.flutes; i++) {
      const a = (i * 2 * Math.PI) / c.flutes;
      shaft
        .child("flute" + String(i), "flute", [r * 0.94 * Math.cos(a), 0, r * 0.94 * Math.sin(a)])
        .turn(
          "shade",
          [
            [t, r * 0.125],
            [h - t, r * 0.125],
          ],
          p.steps(7, 4, 3),
        );
    }
  for (const upper of [false, true]) {
    const block = p.child(upper ? "cap" : "base", upper ? "capital" : "plinth");
    const y = (u: number) => (upper ? h - u : u);
    block.box("wall", -d, d, upper ? h - t : 0, upper ? h : t, 0, 2 * d, "solid");
    block.box(
      "trim",
      -d - 0.065,
      d + 0.065,
      upper ? h - 0.13 : 0,
      upper ? h : 0.13,
      0,
      2 * d + 0.07,
      "solid",
    );
    block
      .child("relief", "panel")
      .rect(
        "trim",
        -0.84 * d,
        0.84 * d,
        Math.min(y(0.23), y(t - 0.09)),
        Math.max(y(0.23), y(t - 0.09)),
        2 * d + 0.004,
      );
    for (const k of [-d, d])
      block.face(
        "trim",
        [k, y(t), 0],
        [k, y(t), 2 * d],
        [k, y(t + c.bevel), 0],
        undefined,
        "solid",
      );
    block.face(
      "trim",
      [-d, y(t), 2 * d],
      [d, y(t), 2 * d],
      [d, y(t + c.bevel), 0],
      [-d, y(t + c.bevel), 0],
      "solid",
    );
  }
}
export function buildBlueColonnade(
  lod: HallDetail,
  edits: Partial<typeof blueProfile.defaults> = {},
) {
  const c = blueProfile.resolve({ ...edits, lod });
  return colonnade(c, lod, true, (b, v) => {
    flutedPier(b.mount("pillar", "column", [0, 0, 0]), v);
  });
}
