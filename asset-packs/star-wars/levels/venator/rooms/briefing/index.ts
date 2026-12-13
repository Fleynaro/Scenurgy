import { type Detail, briefing } from "../../passages/controls";
import { keypad, observation, face } from "../../passages/shell";
import { Stock, deck, skin, oval } from "../../passages/stock";
import { room, ceiling } from "../shell";

/** A cut through the room wall shows the actual world behind it. Desks,
 * controls and seats are fitted architecture, not actor or vehicle props. */
export async function buildVenatorBriefingRoom(
  lod: Detail = 0,
  edits: Partial<typeof briefing.defaults> = {},
) {
  const c = briefing.read(lod, edits),
    w = new Stock(c, lod);
  return w.finishBay(() => {
    room(w, (side, p, span) => {
      if (!c.displayGlass || side !== "port") return false;
      for (let i = 0; i < c.monitors; i++)
        observation(
          w,
          p.move(((i + 0.5 - c.monitors / 2) * span) / c.monitors, 0),
          "window." + String(i),
          span / c.monitors,
          c.sill,
        );
      return true;
    });
    // Individual carved feet support an octagonal table. Centres are tied to
    // length; even at the shortest setting there is a clear turn at each end.
    for (const i of [-1, 1])
      w.pad(
        deck([0, 0, i * c.table * 0.3]),
        "base." + String(i + 1),
        "pedestal",
        "trim",
        1.18,
        0.48,
        0.84,
        0.12,
        true,
      );
    w.pad(deck([0, 0.84, 0]), "table", "desk", "panel", 2.28, c.table, 0.15, 0.38, true);
    w.pad(deck([0, 0.99, 0]), "table.edge", "rim", "steel", 2.18, c.table - 0.1, 0.022, 0.34);
    w.pad(deck([0, 1.012, 0]), "table.face", "panel", "trim", 2.1, c.table - 0.18, 0.006, 0.32);
    for (const i of [-1, 1])
      for (let j = 0; j < c.seats; j++) {
        const id = "seat." + String(i + 1) + "." + String(j),
          z = (j + 0.5 - c.seats / 2) * Math.max(c.table / c.seats, 0.78);
        w.pad(deck([1.79 * i, 0, z]), id, "seat", "trim", 0.59, 0.68, 0.43, 0.08, true);
        w.pad(deck([1.79 * i, 0.43, z]), id + ".pad", "seat", "seam", 0.63, 0.7, 0.09, 0.09, true);
        w.pad(
          deck([2.08 * i, 0.52, z]),
          id + ".back",
          "seat",
          "trim",
          0.13,
          0.68,
          0.63,
          0.05,
          true,
        );
      }
    // Fixed work ledges and inset readouts sit below the window line. A
    // single structural proxy covers each cabinet instead of its small keys.
    for (const edge of ["port", "starboard"] as const) {
      const count = c.monitors;
      for (let i = 0; i < count; i++) {
        const span = (c.length - 0.91) / count,
          q = face(w, edge).move((i + 0.5 - count * 0.5) * span, 0, skin + 0.06);
        const id = edge + ".station." + String(i);
        w.pad(q.move(0, 0.42), id, "desk", "trim", span - 0.12, 0.84, 0.59, 0.08, true);
        w.pad(
          q.move(0, 0.6, 0.591),
          id + ".band",
          "panel",
          "console",
          span - 0.29,
          0.29,
          0.03,
          0.04,
        );
        for (let j = 0; j < 6; j++)
          w.pad(
            q.move(0.113 * span * (j - 2.5), 0.6, 0.623),
            id + ".switch." + String(j),
            "light",
            j === i ? "blue" : "lens",
            0.25,
            0.087,
          );
        if (edge === "starboard") {
          w.pad(q.move(0, 1.82), id + ".screen", "screen", "trim", span * 0.79, 1.97, 0.12, 0.21);
          w.pad(
            q.move(0, 1.82, 0.12),
            id + ".array",
            "screen",
            "console",
            span * 0.74,
            1.83,
            0.03,
            0.14,
          );
          for (let j = 0; j < 6; j++)
            w.pad(
              q.move(-0.064 * span, 1.4 + j * 0.16, 0.154),
              id + ".line." + String(j),
              "light",
              j === 2 ? "telltale" : "blue",
              span * (0.24 + 0.025 * j),
              0.032,
            );
        }
      }
    }
    const wall = face(w, "fore").move(0, 0, skin);
    w.pad(wall.move(0, 2.3), "display", "screen", "trim", c.width * 0.6, 2.92, 0.21, 0.25);
    w.pad(
      wall.move(0, 2.3, 0.21),
      "display.face",
      "screen",
      "console",
      c.width * 0.57,
      2.63,
      0.03,
      0.18,
    );
    // Status data are emissive contours, not a flat screenshot or a reused sky.
    for (let i = 0; i < c.monitors; i++) {
      const s = wall.move(((i + 0.5 - c.monitors / 2) * c.width * 0.54) / c.monitors, 2.3, 0.242);
      const id = "panel." + String(i);
      keypad(w, wall.move(c.width * 0.34 * (i % 2 ? 1 : -1), 1.2 + Math.floor(i / 2) * 1.28), id);
      const radius = Math.min(0.75, (c.width * 0.21) / c.monitors);
      w.ring(
        s,
        id + ".scope",
        "light",
        "blue",
        oval(radius, radius, 24),
        oval(radius - 0.044, radius - 0.044, 24),
        0,
        0,
      );
      if (lod !== 2)
        for (let j = 0; j < 5; j++)
          w.pad(
            s.move(0, ((j - 2) * radius) / 6),
            id + ".readout." + String(j),
            "light",
            j % 2 ? "blue" : "telltale",
            radius * (1 - j * 0.12),
            0.024,
          );
    }
    ceiling(w, 2);
  });
}
