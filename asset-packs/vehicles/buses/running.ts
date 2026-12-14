import { wheels } from "../fabrication/wheels";
import type { Bus, V } from "./mesh";
/** @param b - Section in metres. Build inside the same bays used for
 * the floor cutouts. Axles are portals on low floors, with their centre
 * tube below the aisle and wheel-end reduction cases beside the steps. */
export function running(b: Bus) {
  const { d, p } = b,
    deck = d.decks[0];
  if (!deck) throw Error("Missing lower floor");
  const railY = deck.floor - 0.16;
  // The central underframe stays within the clear 40% tunnel, leaving
  // the full inner-tyre envelope available even on a narrow chassis.
  const first = d.axles[0] ?? d.front;
  const head = Math.max(first + 0.13, d.front);
  const mid = (head + d.back) / 2;
  b.add("frame", "Underframe", [0, railY, mid], [], () => {}, -1);
  for (const s of [-1, 1]) {
    const id = s < 0 ? "L" : "R";
    b.box(
      "frame.rail" + id,
      "FrameRail",
      "frame",
      [s * d.width * 0.135, railY, mid],
      [0.08, 0.098, head - d.back],
    );
  }
  for (const [i, z] of d.axles.entries()) {
    const id = "frame.axle" + String(i),
      dual = p.dual && (d.index !== 0 || i !== 0);
    const y = Math.max(0.105, Math.min(d.radius, railY - 0.062));
    const out = d.width / 2 - 0.025 - d.tyreWidth * (dual ? 1.5 : 0.5) - (dual ? 0.025 : 0);
    b.add(id, "Axle", [0, y, z], ["gunmetal"], (m) => {
      if (m.level === 2) m.box("gunmetal", [0, y, z], [2 * out, 0.105, 0.105]);
      else m.rod("gunmetal", [-out, y, z], [out, y, z], 0.063, m.level ? 6 : 12);
    });
    for (const side of [-1, 1]) {
      wheels(b, { z, lift: 0, dual }, id, side, 0.025, 0.025);
      const path = id + (side < 0 ? ".port" : ".starboard");
      const x = side * d.width * 0.135,
        hub = side * out;
      // A recess needs a back as well as a cutout. Otherwise the sky
      // shows through the opposite arch at eye level. The backplate is
      // 2 mm inboard of the innermost sidewall, never across the tread.
      // Extend the crown to the skirt with vertical ends on a low body.
      const well = hub - side * (d.tyreWidth / 2 + 0.002);
      b.add(path + "Liner", "WheelLiner", [well, d.radius, z], ["rubber"], (m) => {
        const height = Math.max(d.radius, d.clearance);
        const n = m.level === 0 ? 24 : m.level === 1 ? 14 : 8;
        const r = d.arch + 0.012;
        const out: V = [side, 0, 0];
        const centre: V = [well, d.radius, z];
        const point = (i: number): V => [
          well,
          d.radius + r * Math.sin((i * Math.PI) / n),
          z + r * Math.cos((i * Math.PI) / n),
        ];
        for (let i = 0; i < n; i++) m.face("rubber", out, centre, point(i), point(i + 1));
        if (height - d.clearance > 1e-4)
          m.face(
            "rubber",
            out,
            point(0),
            point(n),
            [well, d.clearance, z - r],
            [well, d.clearance, z + r],
          );
      });
      const top = Math.max(y + 0.08, railY);
      b.add(
        path,
        "Suspension",
        [x, (top + y) / 2, z],
        ["steel", "rubber"],
        (m) => {
          if (d.radius - y > 0.01)
            m.box("steel", [hub, (y + d.radius) / 2, z], [0.12, d.radius - y, 0.14]);
          if (p.suspension === "leaf") {
            // Stack tapered leaves fore and aft of the spindle.
            for (let j = 0; j < (m.level ? 1 : 4); j++)
              m.box("steel", [x, y + 0.06 + j * 0.015, z], [0.087, 0.016, 0.47 + j * 0.1]);
            for (const sign of [-1, 1])
              m.beam(
                "rubber",
                [x, y + 0.07, z + sign * 0.22],
                [x, top, z + sign * 0.39],
                0.065,
                0.05,
              );
          } else {
            const air = p.suspension === "air";
            m.rod(
              air ? "rubber" : "steel",
              [x, y, z],
              [x, top, z],
              air ? 0.082 : 0.028,
              m.level ? 6 : 10,
            );
            if (!m.level)
              for (let j = 0; j < 5; j++) {
                const h = y + ((top - y) * (j + 0.4)) / 5;
                m.rod(
                  air ? "steel" : "rubber",
                  [x, h, z],
                  [x, h + 0.009, z],
                  air ? 0.086 : 0.06,
                  8,
                );
              }
          }
        },
        1,
      );
      if (p.mudflaps) {
        const h = Math.max(0.06, d.clearance - 0.06);
        b.box(
          path + ".flap",
          "Mudflap",
          "rubber",
          [side * (d.width / 2 - d.tyreWidth * 0.55), 0.06 + h / 2, z - d.arch - 0.018],
          [d.tyreWidth, h, 0.023],
          1,
        );
      }
    }
  }
  if (d.last && p.exhaust !== "none")
    for (const s of [-1, 1]) {
      if (p.exhaust !== "pair" && s !== (p.exhaust === "left" ? -1 : 1)) continue;
      const a: V = [s * d.width * 0.26, d.clearance - 0.052, -d.length + 0.44],
        end: V = [a[0], a[1], -d.length - 0.13];
      b.add(
        "frame.pipe" + (s < 0 ? "L" : "R"),
        "Exhaust",
        end,
        ["steel", "black"],
        (m) => {
          m.rod("steel", a, end, 0.043, 12, false);
          m.rod("black", a, [a[0], a[1], end[2] + 0.012], 0.036, 12);
        },
        1,
      );
    }
}
