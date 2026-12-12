import type { Pen } from "../mesh";
import { flank, sides } from "./frame";
import type { Bed } from "./frame";
import { load } from "./cargo";
import { platform } from "./platform";

/** @param b - Moving bed. The same section generator produces a straight box,
 * a raked quarry skip and a rounded half-pipe. All three have closed steel
 * walls with a recessed lining, a real interior and exposed reinforcing ribs. */
export function hopper(b: Bed) {
  const { p, H, L, X, W } = b;
  const round = p.dumpShape === "halfpipe",
    mine = p.dumpShape === "quarry";
  // Reserve room behind the cab for the stone guard. A wider guard brings
  // the headboard closer to the hinge, never through the back of the cab.
  const cap = p.dumpCanopy * 0.01 * Math.min(0.83, L * 0.19);
  const front = L - cap - 0.04,
    top = H * (mine ? 0.83 : 0.93);
  // A square bed has only a slight draft. Rolled stock needs a wider
  // transition to accommodate its curved heel and a finite flat floor.
  const base =
    (X - 0.06) *
    (1 -
      (round ? 0.27 : mine ? 0.12 : 0.018) -
      p.dumpFlare * (round ? 0.0026 : mine ? 0.002 : 0.0004));
  const span = X - 0.06 - base;
  const rake = mine ? Math.min(0.15 * L, 0.85 * top) : 0;
  platform(b, 2 * base + 0.055);
  /** @param u - Normalized wall height. @returns Inner half-width.
   * The quarter ellipse starts with a tangent parallel to the floor.
   * The final 25% is deliberately straight for the reinforcing channel. */
  function x(u: number) {
    return base + span * (round ? Math.sqrt(1 - (1 - Math.min(1, u / 0.75)) ** 2) : u);
  }
  /** @param u - Normalized wall height. @returns Rear boundary in bed space. */
  function tail(u: number) {
    return 0.025 + rake * (1 - u);
  }
  /** @param u - Normalized wall height. @returns Sloping gunwale in metres. */
  function height(u: number) {
    return top * u;
  }
  for (const e of sides) {
    const id = flank(e) + "Wall";
    b.add(id, "Panel", [e * base, 0, 0], ["body", "gunmetal"], (m) => {
      const n = round ? (m.level === 0 ? 14 : m.level === 1 ? 7 : 4) : 1;
      /** @param u - Height fraction. @param rear - Select rear edge.
       * @param wall - Exterior thickness. @returns Shared point on one sheet. */
      const v = (u: number, rear: boolean, wall: number) =>
        b.point([e * (x(u) + wall), height(u), rear ? tail(u) : front]);
      for (let i = 0; i < n; i++) {
        const a = i / n,
          c = (i + 1) / n;
        // The liner faces inward. End returns close the cut edges even on
        // open-back haulers without a gate.
        m.face(
          "body",
          [e, 0, 0],
          v(a, true, 0.04),
          v(a, false, 0.04),
          v(c, false, 0.04),
          v(c, true, 0.04),
        );
        m.face(
          "gunmetal",
          [-e, 0, 0],
          v(a, true, 0),
          v(a, false, 0),
          v(c, false, 0),
          v(c, true, 0),
        );
        for (const rear of [true, false])
          m.face(
            "body",
            b.axis([0, 0, rear ? -1 : 1]),
            v(a, rear, 0),
            v(a, rear, 0.04),
            v(c, rear, 0.04),
            v(c, rear, 0),
          );
      }
      m.face(
        "body",
        b.axis([0, -1, 0]),
        v(0, true, 0),
        v(0, true, 0.04),
        v(0, false, 0.04),
        v(0, false, 0),
      );
    });
    b.box(id + ".rail", "Rail", "body", [e * (X - 0.033), top, front / 2], [0.111, 0.103, front]);
    b.box(
      id + ".lip",
      "Trim",
      "steel",
      [e * (X + 0.024), top + 0.034, front / 2],
      [0.012, 0.031, front],
      1,
    );
    // Follow the actual rolled section, including the narrow bottom, rather
    // than bridging straight through the curved surface with a single beam.
    for (let j = 0; j < p.dumpRibs; j++) {
      const f = (j + 0.5) / p.dumpRibs;
      b.add(
        id + ".brace" + String(j),
        "Rib",
        [e * base, 0, tail(0) + f * (front - tail(0))],
        ["body"],
        (m) => {
          const n = round ? (m.level === 0 ? 6 : 3) : 1;
          /** @param u - Section fraction. @returns Rib centre aligned to the outer skin. */
          const v = (u: number) =>
            b.point([e * (x(u) + 0.059), height(u), tail(u) + f * (front - tail(u))]);
          for (let i = 0; i < n; i++)
            m.beam(
              "body",
              v(i / n),
              v((i + 1) / n),
              0.083,
              Math.min(0.088, front / (2 * p.dumpRibs)),
            );
        },
        1,
      );
    }
  }
  /** @param m - Active writer. @param rear - Gate or fixed head sheet.
   * Both surfaces use the same sampling as the sides, so changing LOD
   * cannot leave a crescent of sky along the rolled wall. */
  function end(m: Pen, rear: boolean) {
    const n = round ? (m.level === 0 ? 14 : m.level === 1 ? 7 : 4) : 1;
    /** @param e - Side. @param u - Height fraction. @param offset - Thickness.
     * @returns A corner of the profiled closure plate. */
    const v = (e: number, u: number, offset: number) =>
      b.point([e * (x(u) + 0.039), height(u), rear ? tail(u) - offset : front + offset]);
    for (let i = 0; i < n; i++) {
      const a = i / n,
        c = (i + 1) / n;
      for (const side of sides) {
        const off = side > 0 ? 0.04 : 0;
        m.face(
          side > 0 ? "body" : "gunmetal",
          b.axis([0, 0, rear ? -side : side]),
          v(-1, a, off),
          v(1, a, off),
          v(1, c, off),
          v(-1, c, off),
        );
        m.face(
          "body",
          [side, 0, 0],
          v(side, a, 0),
          v(side, a, 0.04),
          v(side, c, 0.04),
          v(side, c, 0),
        );
      }
    }
    for (const i of [0, 1])
      m.face(
        "body",
        b.axis([0, 2 * i - 1, 0]),
        v(-1, i, 0),
        v(1, i, 0),
        v(1, i, 0.04),
        v(-1, i, 0.04),
      );
  }
  b.add("front", "Headboard", [0, 0, front], ["body", "gunmetal"], (m) => {
    end(m, false);
  });
  b.box("front.extension", "Panel", "body", [0, (H + top) / 2, front], [W, H - top, 0.068]);
  if (cap > 0) {
    b.box("front.canopy", "Canopy", "body", [0, H, front + cap / 2], [W, 0.078, cap + 0.066]);
    for (const e of sides)
      b.beam(
        "front.canopy." + flank(e),
        "Brace",
        "gear",
        [e * X * 0.77, H * 0.81, front],
        [e * X * 0.77, H, front + 0.88 * cap],
        0.068,
        0.065,
        1,
      );
  }
  if (p.dumpGate) {
    b.add("gate", "Tailgate", [0, top, tail(1)], ["body", "gunmetal"], (m) => {
      end(m, true);
    });
    b.box("gate.cap", "Rail", "steel", [0, top, 0.019], [W, 0.067, 0.067]);
    for (const i of [-0.8, -0.28, 0.28, 0.8]) {
      const key = "gate.rib" + String(Math.round((i + 1) * 100));
      b.beam(
        key,
        "Rib",
        "body",
        [base * i, 0, tail(0) - 0.047],
        [X * i, top, tail(1) - 0.047],
        0.063,
        0.086,
        1,
      );
    }
    for (const e of sides)
      b.rod("gate." + flank(e), "Hinge", "gunmetal", [e * X * 0.7, top, 0], [e * X, top, 0], 0.053);
  }
  // Loose material may reach the gunwales. Rigid goods must clear the
  // narrowest throat even if the body has a pronounced flare.
  const loose = b.d.cargo === "rubble" || b.d.cargo === "bulk";
  load(b, {
    key: "load",
    start: tail(0) + 0.046,
    length: front - tail(0) - 0.092,
    width: base * 2 - 0.062,
    height: loose ? H : top - 0.02,
    y: 0.005,
  });
}
