import type { Car, Paint, V } from "../mesh";
import { beam, endName, flank, roof, sides } from "./stock";

/** @param t - Transporter. @param id - Carriage and bay address.
 * @param y - Tyre contact height. @param z - Bay centre. @param l - Fitted length.
 * @param paint - Car finish. Build a cargo-scale car directly into the wagon
 * batch. It is stationary stock without a drivetrain or road contact ports.
 * The two axles keep exact vertical tangencies at every representation. */
function vehicle(t: Car, id: string, y: number, z: number, l: number, paint: Paint) {
  // The smooth waist reaches 40% of the overall length across the doors.
  // These are silhouette landmarks, not a manufacturer's dimensional data.
  const r = 0.073 * l,
    at: V = [0, y + l * 0.144, z];
  /** @param x - Normalised transverse offset. @param h - Relative elevation.
   * @param q - Relative length. @returns A single body station in car metres. */
  const v = (x: number, h: number, q: number): V => [l * x, y + l * h, z + l * q];
  t.add(id, "Car", at, [paint, "gear"], (m) => {
    // Chamfered bumper corners meet a wider tyre arch and broad shoulder.
    // Adjacent rings share top and bottom edges, without solid interior caps.
    const sections = [
      [-0.5, 0.163, 0.19],
      [-0.427, 0.196, 0.209],
      [0.357, 0.196, 0.209],
      [0.5, 0.163, 0.172],
    ] as const;
    for (const [i, [q, x, h]] of sections.entries()) {
      const next = sections[i + 1];
      if (next) {
        const [u, w, b] = next;
        m.face(paint, [0, 1, 0], v(-x, h, q), v(x, h, q), v(w, b, u), v(-w, b, u));
        m.face(
          "gear",
          [0, -1, 0],
          v(-x, 0.069, q),
          v(x, 0.069, q),
          v(w, 0.069, u),
          v(-w, 0.069, u),
        );
        for (const s of sides)
          m.face(
            paint,
            [s, 0, 0],
            v(s * x, 0.069, q),
            v(s * x, h, q),
            v(s * w, b, u),
            v(s * w, 0.069, u),
          );
      }
      if (!i || !next)
        m.face(
          paint,
          [0, 0, Math.sign(q)],
          v(-x, 0.069, q),
          v(x, 0.069, q),
          v(x, h, q),
          v(-x, h, q),
        );
    }
  });
  t.proxy(id, v(0, 0.16, 0), [0.435 * l, 0.32 * l, l]);
  // A low roof between four genuine glass panes. Preserve each pane at far
  // distance because the transmitted colour differs from solid paint.
  t.box(id + ".roof", "Roof", paint, v(0, 0.313, -0.054), [0.309 * l, 0.017 * l, 0.361 * l]);
  /** @param s - Side. @param e - End. @param upper - Roof or beltline.
   * @returns A shared glazing corner, offset towards the rear for the bonnet. */
  const pane = (s: number, e: number, upper: boolean) =>
    v(s * (upper ? 0.154 : 0.186), upper ? 0.305 : 0.209, e * (upper ? 0.18 : 0.302) - 0.054);
  for (const s of sides) {
    const side = id + "." + flank(s);
    t.add(side, "Window", v(s * 0.17, 0.257, -0.054), ["glass"], (m) => {
      m.face(
        "glass",
        [s, 0, 0],
        pane(s, -1, false),
        pane(s, -1, true),
        pane(s, 1, true),
        pane(s, 1, false),
      );
    });
    beam(
      t,
      side + ".pillar",
      "Frame",
      paint,
      v(s * 0.186, 0.209, -0.04),
      v(s * 0.154, 0.31, -0.04),
      0.018 * l,
      0.011 * l,
    );
    t.add(id + "." + endName(s), "Window", v(0, 0.257, 0.241 * s - 0.054), ["glass"], (m) => {
      m.face(
        "glass",
        [0, 0, s],
        pane(-1, s, false),
        pane(-1, s, true),
        pane(1, s, true),
        pane(1, s, false),
      );
    });
    for (const e of sides) {
      const wheel = id + "." + flank(s) + endName(e),
        q = e * 0.306;
      t.add(wheel, "Wheel", v(s * 0.19, 0.073, q), ["rubber"], (m) => {
        const n = m.level === 0 ? 16 : m.level === 1 ? 8 : 4;
        m.rod("rubber", v(s * 0.151, 0.073, q), v(s * 0.216, 0.073, q), r, n);
      });
      t.add(
        wheel + ".hub",
        "Hub",
        v(s * 0.216, 0.073, q),
        ["steel", "gear"],
        (m) => {
          m.rod(
            "steel",
            v(s * 0.216, 0.073, q),
            v(s * 0.218, 0.073, q),
            r * 0.604,
            m.level === 0 ? 12 : 6,
          );
          if (!m.level) m.rod("gear", v(s * 0.218, 0.073, q), v(s * 0.22, 0.073, q), r * 0.248, 8);
        },
        1,
      );
      t.box(
        id + ".lamp" + flank(s) + endName(e),
        "Lamp",
        e < 0 ? "red" : "white",
        v(s * 0.122, 0.147, e * 0.501),
        [0.067 * l, 0.032 * l, 0.01 * l],
        0,
      );
      t.box(
        wheel + ".chock",
        "Support",
        "accent",
        v(s * 0.18, 0.017, q + e * 0.071),
        [0.068 * l, 0.034 * l, 0.031 * l],
        0,
      );
    }
  }
}

/** @param t - Automobile carrier. @param floor - Lower deck top.
 * Both levels use the same inner free span between posts and stowed ramps.
 * Solve one isotropic car scale from three independent constraints so a
 * short slot never produces an elongated roof, oval wheels or a clash with
 * the platform above. The high rack remains below 5 m above the chassis. */
export function autoRack(t: Car, floor: number) {
  const { p, d } = t,
    n = p.rackTiers,
    span = d.length - 0.165,
    x = d.width / 2 - 0.087;
  const total = d.height * (n === 2 ? 1.32 : 0.859) - 0.08 - (p.rackRoof ? 0.183 : 0);
  const pitch = total / n,
    gap = pitch - 0.123;
  if (p.rackRoof)
    roof(t, "body.roof", x + 0.055, 0, span + 0.064, floor + total, 0.157, p.rackPosts - 1);
  for (const s of sides) {
    const id = "body." + flank(s);
    t.box(id, "Rack", "body", [s * x, floor + total - 0.063, 0], [0.117, 0.126, span]);
    for (let i = 0; i < p.rackPosts; i++) {
      const q = (span - 0.118) * (i / (p.rackPosts - 1) - 0.5);
      const at: V = [s * x, floor + total / 2, q],
        size: V = [0.098, total, 0.12];
      const key = id + ".post" + String(i);
      t.box(key, "Post", "body", at, size);
      t.proxy(key, at, size);
      t.box(
        key + ".flange",
        "Trim",
        "accent",
        [s * (x + 0.053), floor + total / 2, q],
        [0.014, total - 0.252, 0.129],
        1,
      );
    }
  }
  for (let j = 0; j < n; j++) {
    const y = floor + j * pitch,
      id = "body.tier" + String(j);
    t.add(id, "Deck", [0, y, 0], [], () => {}, -1);
    if (j > 0) {
      const at: V = [0, y - 0.059, 0],
        size: V = [2 * x - 0.096, 0.118, span];
      t.box(id + ".floor", "Deck", "gear", at, size);
      t.proxy(id + ".floor", at, size);
    }
    for (const s of sides) {
      const key = id + "." + flank(s);
      t.box(key, "Rail", "steel", [s * (x - 0.128), y + 0.061, 0], [0.142, 0.122, span]);
      if (p.rackSides === "open") continue;
      const closed = p.rackSides === "panels",
        count = closed ? 1 : 3;
      // Horizontal strips leave genuine optical gaps in front of the load.
      // The panel option closes those slots for enclosed vehicle transport.
      for (let i = 0; i < count; i++) {
        const at: V = [s * (x - 0.066), y + (gap * (i + 0.5)) / count, 0],
          size: V = [0.035, gap * (closed ? 0.963 : 0.115), span];
        const panel = key + ".panel" + String(i);
        t.box(panel, "Panel", "secondary", at, size);
        t.proxy(panel, at, size);
        if (closed)
          for (let k = 1; k <= 9; k++)
            t.box(
              panel + ".ridge" + String(k),
              "Rib",
              "steel",
              [s * (x - 0.048), y + (gap * k) / 10, 0],
              [0.021, 0.031, span - 0.125],
              1,
            );
      }
    }
    if (p.rackRamps)
      for (const e of sides)
        for (const s of sides) {
          const key = id + ".ramp" + flank(s) + endName(e),
            at: V = [s * x * 0.53, y + 0.306, e * (span / 2 - 0.031)];
          t.box(key, "Ramp", "gear", at, [0.501 * x, 0.612, 0.059]);
          t.box(
            key + ".hinge",
            "Hinge",
            "steel",
            [at[0], y + 0.048, at[2]],
            [0.548 * x, 0.08, 0.085],
            1,
          );
        }
    if (!p.rackAutos) continue;
    const bay = (span - 0.3) / p.rackAutos;
    const length = Math.min(4.806, bay * 0.915, gap / 0.35, (x - 0.2) / 0.226);
    const colours = ["cargo", "secondary", "body", "accent"] as const;
    for (let i = 0; i < p.rackAutos; i++) {
      const z = bay * (i + 0.5 - p.rackAutos / 2),
        paint = colours[(i + 2 * j + d.index) % colours.length] ?? "body";
      vehicle(t, id + ".auto" + String(i), y, z, length, paint);
    }
  }
}
