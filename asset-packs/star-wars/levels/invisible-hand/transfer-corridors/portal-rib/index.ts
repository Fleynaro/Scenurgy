import { need } from "../safe";
import { frame, type Bay } from "../chart";
import { Plate, add, sub, down, type Skin, type Chart } from "../surface";
/** @param w - Writer. @param id - Independent hoop. @param bay - Receiving
 * station. @param loose - Build around the centre of a loose preview.
 * Every rib lives strictly inside its own bay. The two end rings are kept
 * free of material so arbitrary chained mouths meet at full clearance. */
export function portalRib(w: Skin, id: string, bay: Bay, loose = false) {
  const { c, lod } = w;
  const u = 0.009,
    U = u + c.ribSize;
  const drop = 0.13 + Math.min(0.22, c.projection * 0.44),
    lip = Math.min(0.058, c.projection * 0.55);

  for (const side of [-1, 1]) {
    const key = id + (side < 0 ? ".port" : ".starboard"),
      wall = bay.wall(side),
      out = bay.inward(side);
    const arch = (v: number) =>
      c.arch * (0.06 + 0.34 * Math.sin(Math.max(0, (v - 0.54) / 0.46) * Math.PI));
    const inner: Chart = (x, v, d = 0) => {
      // Do not reduce the width by more than a quarter of the actual local
      // chord. Very narrow vault crowns still have a positive span.
      const max = Math.hypot(...sub(wall(x, v), bay.wall(-side)(x, v))) * 0.235;
      const width = Math.min(max, c.projection + arch(v) + d);
      const dy = Math.min(1, Math.max(0, (v - 0.6) / 0.4)) * drop;
      return add(add(wall(x, v), out, width), down, dy);
    };
    // Place each shoe on a real wall foot, never at the empty centreline.
    const a = (u + U) / 2;
    w.mount(key, "rib", frame(wall(a, 0), out), [...bay.witness, c.ribSize], loose);
    const cuts = [0, ...bay.cuts, 1];
    for (let i = 0; i < cuts.length - 1; i++) {
      const y = need(cuts[i]),
        Y = need(cuts[i + 1]);
      w.skin(key, "rib", "frame", out, inner(u, y), inner(U, y), inner(U, Y), inner(u, Y), true);
      for (const [j, x] of [u, U].entries()) {
        const n = j ? bay.tangent : sub([0, 0, 0], bay.tangent);
        w.skin(key, "rib", "frame", n, wall(x, y), inner(x, y), inner(x, Y), wall(x, Y), true);
        if (!lod && y < 0.69) {
          const edge = (v: number) => add(inner(x, v, -lip), n, 0.002);
          w.skin(
            key + ".trim",
            "trim",
            "lining",
            n,
            edge(y),
            edge(Y),
            add(edge(Y), out, 0.016),
            add(edge(y), out, 0.016),
          );
        }
      }
    }
    // Close the upper beam at the actual inner haunch chord, not a nominal
    // width; on a vault this can be much narrower than the floor.
    for (const [j, x] of [u, U].entries()) {
      const n = j ? bay.tangent : sub([0, 0, 0], bay.tangent);
      w.skin(
        key + ".crown",
        "rib",
        "frame",
        n,
        wall(x, 1),
        inner(x, 1),
        add(bay.ceiling(x, 0.5), down, drop),
        bay.ceiling(x, 0.5),
        true,
      );
    }
    w.skin(
      key + ".crown",
      "rib",
      "frame",
      down,
      inner(u, 1),
      inner(U, 1),
      add(bay.ceiling(U, 0.5), down, drop),
      add(bay.ceiling(u, 0.5), down, drop),
      true,
    );
    if (c.amber > 0) {
      const p = new Plate(w, inner, out, bay.cuts),
        x = (u + U) / 2,
        rx = (U - u) * 0.38,
        ry = 0.082 * c.amber + 0.01;
      p.box(key + ".console", "panel", "shadow", x - rx, 0.215, x + rx, 0.5, 0.031, 0);
      p.box(
        key + ".console.foot",
        "rail",
        "edge",
        x - rx * 0.97,
        0.215,
        x + rx * 0.97,
        0.24,
        0.039,
        0.03,
      );
      p.oval(key + ".bezel", "trim", "edge", x, 0.346, rx * 0.94, ry * 1.26, 0.042);
      p.oval(key + ".lens", "lens", "amber", x, 0.346, rx * 0.78, ry, 0.046);
      if (lod !== 2)
        for (const [j, coat] of (["amber", "red"] as const).entries())
          p.oval(
            key + ".pilot." + String(j),
            "pilot",
            coat,
            x,
            0.465 + j * 0.022,
            rx * 0.11,
            0.006,
            0.048,
          );
    }
  }
  const beam = new Plate(w, bay.ceiling, down);
  for (let i = 0; i < c.downlights; i++) {
    const x = (i + 0.5) / c.downlights,
      h = 0.34 / c.downlights,
      k = id + ".roof.lamp." + String(i);
    beam.box(k, "lamp", "shadow", u, x - h, U, x + h, drop + 0.027, drop, true);
    beam.box(
      k + ".lens",
      "lens",
      "light",
      u + c.ribSize * 0.21,
      x - h * 0.83,
      U - c.ribSize * 0.21,
      x + h * 0.83,
      drop + 0.031,
    );
    if (!lod)
      for (const j of [0.04, 0.92])
        beam.box(
          k + ".rail",
          "rail",
          "edge",
          u + j * c.ribSize,
          x - h,
          u + (j + 0.04) * c.ribSize,
          x + h,
          drop + 0.038,
          drop + 0.027,
        );
  }
}
