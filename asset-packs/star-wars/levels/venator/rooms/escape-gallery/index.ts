import { type Detail, escape } from "../../passages/controls";
import { keypad, web, face } from "../../passages/shell";
import { Plane, Stock, deck, skin, oval, tau } from "../../passages/stock";
import { room, ceiling } from "../shell";

/** Escape gallery with sealed radial sockets, pressure ribs and fender
 * shelves. Deliberately no free-standing pods, vehicles, or moving actors. */
export async function buildVenatorEscapeGallery(
  lod: Detail = 0,
  edits: Partial<typeof escape.defaults> = {},
) {
  const c = escape.read(lod, edits),
    w = new Stock(c, lod);
  return w.finishBay(() => {
    room(w);
    const span = (c.length - 2 * skin) / c.berths;
    for (let j = 0; j < c.berths; j++) {
      const z = (j + 0.5 - c.berths * 0.5) * span;
      if (j)
        web(
          w,
          new Plane([0, 0, z - span / 2]),
          "frame." + String(j),
          c.width - 2 * skin,
          c.height,
          c.rail + 0.28,
          0.4,
          c.chamfer + 2.1,
        );
      for (const edge of ["port", "starboard"] as const) {
        const id = edge + ".berth." + String(j),
          sign = edge === "port" ? -1 : 1;
        const p = face(w, edge).move(sign * z, c.collar + 0.27, skin + 0.054),
          q = deck([sign * (c.width / 2 - 1.51), 0, z]);
        const circle = (k: number) => oval(c.collar * k, c.collar * k, 24);
        w.plate(p, id, "collar", "trim", circle(1.12), 0.29, true);
        w.plate(p.move(0, 0, 0.29), id + ".lip", "rim", "steel", circle(1.04), 0.08);
        w.plate(p.move(0, 0, 0.37), id + ".seal", "shutter", "seam", circle(0.96), 0.03);
        w.plate(p.move(0, 0, 0.4), id + ".leaf", "shutter", "panel", circle(0.85), 0.018);
        for (let i = 0; i < c.fasteners; i++) {
          const a = (i * tau) / c.fasteners,
            r = c.collar * 0.68;
          w.pad(
            p.move(r * Math.cos(a), r * Math.sin(a), 0.42),
            id + ".latch." + String(i),
            "latch",
            "trim",
            0.13,
            0.13,
            lod === 2 ? 0 : 0.034,
          );
        }
        w.ring(p, id + ".warning", "light", "telltale", circle(0.42), circle(0.38), 0.421, 0.421);
        for (let i = 0; i < 2; i++) {
          const k = i === 0 ? 1 : -1,
            rail = q.move(-sign * 0.63, k * span * 0.32);
          w.pad(rail, id + ".fender." + String(i), "base", "skin", 2.48, 0.62, 0.69, 0.27, true);
          w.pad(
            rail.move(0, 0, 0.69),
            id + ".stripe." + String(i),
            "stripe",
            "trim",
            2.31,
            0.52,
            0.05,
            0.23,
          );
        }
        w.pad(
          deck([sign * (c.width / 2 - 3.54), 0.006, z]),
          id + ".guide",
          "diffuser",
          "lens",
          0.14,
          span - 0.48,
        );
      }
    }
    const end = face(w, "fore").move(0, 0, skin);
    w.pad(end.move(0, 1.88), "fore.recess", "panel", "trim", 3.87, 3.71, 0.24, 0.47);
    for (let i = -2; i <= 2; i++) {
      const id = "bank." + String(i + 2),
        p = end.move(i * 0.64, 1.13, 0.24);
      keypad(w, p, id);
      keypad(w, p.move(0, 1.42), id + ".upper");
    }
    ceiling(w, c.berths);
  });
}
