import { type Detail, stairs } from "../../passages/controls";
import { keypad, face } from "../../passages/shell";
import { Plane, Stock, deck, skin } from "../../passages/stock";
import { room, ceiling } from "../shell";

/** Compact rising companionway. At least 13 treads keep the tallest riser
 * below 17 cm; each horizontal going is 31 cm. A blind upper room has a
 * genuine landing and no false passage to the ship's separate bridge. */
export async function buildVenatorCompanionway(
  lod: Detail = 0,
  edits: Partial<typeof stairs.defaults> = {},
) {
  const c = stairs.read(lod, edits),
    w = new Stock(c, lod);
  return w.finishBay(() => {
    room(w);
    const start = -c.length * 0.28,
      run = c.treads * 0.31,
      stop = start + run;
    for (let i = 0; i < c.treads; i++) {
      const height = (c.rise * (i + 1)) / c.treads,
        p = deck([0, 0, start + (i + 0.5) * 0.31]),
        id = "stair." + String(i);
      w.pad(p, id, "step", "panel", c.spread, 0.31, height, 0, true);
      for (const sign of [-1, 1])
        w.pad(
          p.move(c.spread * 0.247 * sign, 0.098, height + 0.004),
          id + ".lamp." + String(sign + 1),
          "diffuser",
          "lens",
          c.spread * 0.39,
          0.062,
          0,
          lod ? 0 : 0.029,
        );
    }
    const len = c.length / 2 - skin - stop;
    w.pad(
      deck([0, 0, stop + len * 0.5]),
      "landing",
      "raised",
      "deck",
      c.width - 2 * skin,
      len,
      c.rise,
      0,
      true,
    );
    // Independently solid guards run along the open balcony edges. The stair
    // opening spans the same clear width as every tread, without a raised lip.
    for (const i of [-1, 1]) {
      const wing = (c.width - 2 * skin - c.spread) / 2;
      const at = deck([i * (wing + c.spread) * 0.5, c.rise, stop + 0.13]),
        id = "guard." + String(i + 1);
      w.pad(at, id, "rail", "panel", wing, 0.23, 0.97, 0, true);
      w.pad(at.move(0, 0, 0.97), id + ".cap", "rail", "steel", wing, 0.25, 0.063);
      for (let j = 0; j < 2; j++)
        keypad(
          w,
          face(w, "fore").move(i * (1.05 + j * 1.46), c.rise + 1.34, skin),
          id + ".keys." + String(j),
        );
      const x = i * (c.spread / 2 + 0.22);
      w.pad(
        deck([x, 0, start + 0.12]),
        id + ".column",
        "post",
        "trim",
        0.4,
        0.4,
        c.height,
        0,
        true,
      );
      w.pad(
        new Plane([x, c.height * 0.5, start - 0.082], [-1, 0, 0]),
        id + ".line",
        "light",
        "blue",
        0.061,
        c.height - 0.22,
      );
    }
    ceiling(w, 2);
  });
}
