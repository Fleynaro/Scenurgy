import { type Detail, relay } from "../../passages/controls";
import { keypad, face } from "../../passages/shell";
import { Plane, Stock, deck, skin, oval, tau } from "../../passages/stock";
import { room } from "../shell";

/** Freestanding relay with conical plinth, glazed inspection bands and
 * radial keys. The collar remains clear of the entry lane at max diameter. */
export async function buildVenatorRelayHall(
  lod: Detail = 0,
  edits: Partial<typeof relay.defaults> = {},
) {
  const c = relay.read(lod, edits),
    w = new Stock(c, lod);
  return w.finishBay(() => {
    room(w);
    const s = deck([0, 0, 1.25]),
      r = c.radius;
    // Match the physical ring segmentation in all representations. Lights
    // and graphics may simplify, but the floor-facing obstacle never shrinks.
    const ring = (radius: number) => oval(radius, radius, 32);
    w.plate(s, "base", "pedestal", "trim", ring(r + 1.53), 0.86, true, ring(r + 1.22));
    w.ring(s, "base.lamp", "diffuser", "lens", ring(r + 1.17), ring(r + 0.77), 0.864, 0.864);
    w.plate(s.move(0, 0, 0.86), "post", "trunk", "console", ring(r + 0.75), 0.76, true, ring(r));
    w.plate(s.move(0, 0, 1.62), "post.case", "trunk", "trim", ring(r), c.height - 1.62, true);
    for (let i = 0; i < c.ribs; i++) {
      const theta = (i * tau) / c.ribs,
        x = Math.cos(theta),
        z = Math.sin(theta);
      const p = new Plane([x * r, 0, 1.25 + z * r], [z, 0, -x]);
      const id = "post.rib." + String(i);
      w.pad(
        p.move(0, (1.62 + c.height) * 0.5, -0.04),
        id,
        "panel",
        "console",
        (r * 4.1) / c.ribs,
        c.height - 1.69,
        0.065,
      );
      if (lod !== 2)
        for (let j = 0; j < c.tiers; j++) {
          const y = 1.62 + ((j + 0.5) * (c.height - 1.62)) / c.tiers;
          w.pad(
            p.move(0, y, 0.027),
            id + ".signal." + String(j),
            "light",
            (i + j) % 4 ? "telltale" : "blue",
            (r * 2.8) / c.ribs,
            0.042,
          );
        }
      w.pad(
        s.move((r + 0.97) * x, -(r + 0.97) * z, 0.869),
        id + ".divider",
        "latch",
        "trim",
        0.084,
        0.084,
      );
    }
    for (let j = 0; j < c.tiers; j++) {
      const y = 1.62 + ((j + 1) * (c.height - 1.62)) / (c.tiers + 1),
        id = "post.cuff." + String(j);
      w.ring(s, id, "rim", "steel", ring(r + 0.1), ring(r + 0.1), y - 0.08, y + 0.08);
      w.ring(
        s,
        id + ".trace",
        "light",
        "blue",
        ring(r + 0.112),
        ring(r + 0.112),
        y - 0.02,
        y + 0.02,
      );
    }
    // Tall, paired white slits frame blue control strips on each side.
    for (const edge of ["port", "starboard"] as const) {
      const n = Math.round(c.length / c.pitch);
      for (let i = 0; i < n; i++) {
        const p = face(w, edge).move(((i + 0.5 - n / 2) * (c.length - 0.66)) / n, 0, skin + 0.054),
          id = edge + ".bank." + String(i);
        w.pad(p.move(0, c.height * 0.5), id, "rib", "trim", 1.49, c.height, 0.19, 0.14);
        keypad(w, p.move(0, 1.29, 0.19), id + ".keys");
        for (let j = 0; j < 3; j++)
          w.pad(
            p.move((j - 1) * 0.36, c.height * 0.68, 0.19),
            id + ".lamp." + String(j),
            "diffuser",
            "lens",
            0.21,
            c.height * 0.46,
            0.016,
            lod ? 0 : 0.098,
          );
      }
    }
    const front = face(w, "fore").move(0, 0, skin);
    for (let i = -2; i <= 2; i++)
      keypad(w, front.move(i * 1.5, 1.63), "equipment." + String(i + 2));
    w.lid = true;
    w.ring(
      s,
      "roof.collector",
      "rim",
      "steel",
      ring(r + c.iris + 0.03),
      ring(r + 0.05),
      c.height - 0.18,
      c.height - 0.18,
    );
    w.ring(
      s,
      "roof.collector.lens",
      "lamp",
      "lens",
      ring(r + c.iris - 0.06),
      ring(r + c.iris - 0.26),
      c.height - 0.19,
      c.height - 0.19,
    );
    w.lid = false;
  });
}
