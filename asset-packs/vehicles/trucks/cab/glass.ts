import type { Paint, Truck, V } from "../mesh";
import type { Drawing, Patch } from "./profile";
import { detail, mix, move, panel } from "./profile";

/** @param t - Assembly. @param id - Pane address below its door or frame.
 * @param type - Semantic glass role. @param at - Unit square on a parent
 * sheet, with physical curvature and any rake already applied.
 * @param out - Outward reference. @param trim - Outer brightwork.
 * @param broad - Increase transverse resolution for wide curved glass.
 * @returns Nothing. The metal, trim, seal and glass partition one aperture.
 * Sill and header cuts rise at the ends, clipping off all four sharp corners
 * without pasting a transparent surface on top of an opaque sheet. */
export function windowPanel(
  t: Truck,
  id: string,
  type: string,
  at: Patch,
  out: V,
  trim: Paint,
  broad = false,
): void {
  // Each curved corner takes 7% of the width and 9% of the height. A cubic
  // concentrates the rise at the edge so most of the frame remains straight.
  const edge = (x: number) => 0.09 * Math.max(0, 1 - Math.min(x, 1 - x) / 0.07) ** 3;
  const map: Patch = (x, y) => at(x, mix(edge(x), 1 - edge(x), y));
  const n = broad ? 16 : 6;
  t.add(id, type, at(0.5, 0.5), ["glass"], (m) => {
    panel(
      m,
      "glass",
      out,
      map,
      0.025,
      0.975,
      0.048,
      0.952,
      detail(m, n, n / 2, 2),
      detail(m, 4, 2, 1),
    );
  });
  // Carry the glazing cut into the border at the same sample positions,
  // including the short returns at each end of a curved windscreen.
  t.add(id + ".seal", "WindowSeal", map(0.5, 0.03), ["rubber", trim], (m) => {
    const cols = detail(m, n, n / 2, 2),
      rows = detail(m, 4, 2, 1);
    for (const s of [-1, 1]) {
      const a = s < 0 ? 0 : 0.975,
        b = a + 0.025;
      panel(m, "rubber", out, map, a, b, 0.048, 0.952, 1, rows);
      const low = s < 0 ? 0.02 : 0.952;
      panel(m, "rubber", out, map, 0.025, 0.975, low, low + 0.028, cols);
      for (const left of [0, 0.975])
        panel(m, "rubber", out, map, left, left + 0.025, low, low + 0.028);
      // The outer band is a trapezoid between the arched cut and the
      // original frame rectangle. Its depth stays positive even at x=0.5.
      const strip: Patch = (u, h) =>
        at(
          u,
          s < 0
            ? h * mix(edge(u), 1 - edge(u), 0.02)
            : 1 - (1 - h) * mix(edge(u), 1 - edge(u), 0.02),
        );
      panel(m, trim, out, strip, 0.025, 0.975, 0, 1, cols);
      for (const left of [0, 0.975]) panel(m, trim, out, strip, left, left + 0.025, 0, 1);
    }
  });
}

/** @param t - Cab assembly. @param a - Shared header equations.
 * @param e - +1 forward, -1 aft. @returns Nothing. A split windscreen has
 * individually selectable panes and metal mullions. Rear glass can be fully
 * replaced by a solid wall when the sleeper or a load blocks the view. */
export function screens(t: Truck, a: Drawing, e: number): void {
  const { p } = t,
    out: V = [0, 0, e],
    at = a.end(e);
  const front = e > 0,
    id = front ? "cab.screen" : "cab.rear";
  const count = !front ? 1 : p.glazing === "single" ? 1 : p.glazing === "split" ? 2 : 3;
  const width = 1 - a.pillar / (a.half - a.radius),
    step = (2 * width) / count;
  const gap = Math.min(0.047, 0.022 / (a.half - a.radius));
  const solid = !front && !p.rearWindow;
  t.add(id, front ? "WindshieldFrame" : "CabPanel", at(0, 0.96), ["cab"], (m) => {
    const n = detail(m, 16, 8, 4);
    if (solid) {
      panel(m, "cab", out, at, -1, 1, 0, 1, 1, 2);
      return;
    }
    panel(m, "cab", out, at, -1, 1, 0, 0.04, n);
    panel(m, "cab", out, at, -1, 1, 0.96, 1, n);
    panel(m, "cab", out, at, -1, -width, 0.04, 0.96);
    panel(m, "cab", out, at, width, 1, 0.04, 0.96);
  });
  if (solid) return;
  for (let i = 0; i < count; i++) {
    const start = -width + i * step,
      left = start + (i === 0 ? 0 : gap),
      right = start + step - (i === count - 1 ? 0 : gap);
    if (i > 0)
      t.add(id + ".post" + String(i), "RoofPillar", at(start, 0.5), ["cab"], (m) => {
        panel(m, "cab", out, at, start - gap, start + gap, 0.04, 0.96);
      });
    windowPanel(
      t,
      id + ".pane" + String(i),
      front ? "Windshield" : "RearWindow",
      (u, v) => at(mix(left, right, u), mix(0.04, 0.96, v)),
      out,
      a.trim,
      true,
    );
  }
  if (!front) return;
  for (let i = 0; i < p.wipers; i++) {
    // Divide the available screen by count before positioning the parks,
    // leaving space for the return arm between adjacent rubber blades.
    const x = -0.94 * width + (i * 1.88 * width) / p.wipers,
      dx = (1.88 * width) / p.wipers;
    const blade = (u: number) =>
      move(at(x + dx * (0.04 + 0.9 * u), 0.135 - 0.038 * u), 0, 0.004, 0.017);
    const key = id + ".wiper" + String(i);
    const foot = at(x + dx * 0.91, 0.034);
    t.add(
      key,
      "Wiper",
      foot,
      ["black", "steel"],
      (m) => {
        m.rod("black", foot, move(foot, 0, 0, 0.031), 0.022, detail(m, 10, 5, 4));
        m.rod("steel", move(foot, 0, 0, 0.028), blade(0.5), 0.011, 6, false);
      },
      1,
    );
    t.add(
      key + ".blade",
      "WiperBlade",
      blade(0.5),
      ["rubber"],
      (m) => {
        const n = detail(m, 6, 3, 1);
        for (let j = 0; j < n; j++)
          m.rod("rubber", blade(j / n), blade((j + 1) / n), 0.011, 5, false);
      },
      1,
    );
  }
}
