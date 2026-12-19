import { type Frame, sides, type Shop, shift, type Vec3 } from "./craft";
import type { Settings } from "./recipe";

/** @param frame - Outer edge of a wall at floor height; positive Z points
 * out from this service face. @param span - Breadth of the air-side return.
 * @param cut - Omit the two centre panels when the native door occupies
 * this face. The full pocket width, not just the passage, is reserved.
 * @param c - Shared profile, not a second isolated facade style. */
export function casing(w: Shop, id: string, frame: Frame, span: number, cut: boolean, c: Settings) {
  const outside = span / 2 - 0.06,
    inside = cut ? c.gateWidth + 0.35 : 0.02;
  if (outside - inside < 0.32) return;
  // Only plated faces are exposed. Continuous horizontal metal rails are
  // pressed into ribs; emissive pips are fixtures, never marks on the walls.
  const n = Math.max(1, Math.round((outside - inside) / c.fixturePitch)),
    pitch = (outside - inside) / n;
  for (const hand of sides) {
    for (let i = 0; i < n; i++) {
      const at = hand * (inside + (i + 0.5) * pitch),
        name = id + (hand > 0 ? ".right." : ".left.") + String(i);
      const f = frame.moved(at, 0, 0);
      w.box(
        name,
        "plate",
        "frame",
        f.at(0, 2.39, 0.085),
        [pitch - 0.044, 4.69, 0.206],
        false,
        f.yaw,
      );
      w.box(
        name + ".coating",
        "panel",
        "wall",
        f.at(0, 2.84, 0.23),
        [pitch - 0.18, 3.26, 0.109],
        false,
        f.yaw,
      );
      if (w.lod < 2) {
        w.box(
          name + ".rib",
          "post",
          "alloy",
          f.at((hand * (pitch - 0.18)) / 2, 2.39, 0.235),
          [0.155, 4.74, 0.307],
          false,
          f.yaw,
        );
        w.box(
          name + ".grille",
          "grille",
          "ink",
          f.at(-hand * 0.038, 0.72, 0.191),
          [pitch - 0.235, 0.7, 0.09],
          false,
          f.yaw,
        );
        if (!w.lod)
          for (let j = 0; j < 4; j++)
            w.box(
              name + ".fin." + String(j),
              "grille",
              "alloy",
              f.at(-hand * 0.038, 0.48 + j * 0.15, 0.28),
              [pitch - 0.29, 0.051, 0.12],
              false,
              f.yaw,
            );
        w.box(
          name + ".beacon",
          "light",
          "warm",
          f.at(-hand * 0.038, 4.12, 0.297),
          [Math.min(pitch - 0.3, 0.38), 0.063, 0.057],
          false,
          f.yaw,
        );
      }
    }
  }
}

/** @param x - Available half-width. @param depth - Length after corner
 * clips. Metered roof channels give the same visual rhythm as the bay
 * pitch below. Survey views hide every part of these removable cassettes. */
export function cap(w: Shop, x: number, depth: number, n: number) {
  const step = depth / n;
  for (const s of sides) {
    const id = s < 0 ? "roof.west" : "roof.east";
    w.box(id, "frame", "frame", [s * (x - 0.24), 5.175, 0], [0.39, 0.18, depth - 0.03]);
    w.box(id + ".line", "trim", "alloy", [s * (x - 0.49), 5.135, 0], [0.156, 0.066, depth - 0.02]);
    for (let i = 0; i < n; i++) {
      const name = id + ".plate." + String(i);
      const z = (i - (n - 1) / 2) * step;
      w.box(
        name,
        "plate",
        i % 3 ? "wall" : "frame",
        [(s * (x - 0.59)) / 2, 5.16, z],
        [x - 0.77, 0.15, step - 0.07],
      );
      if (w.lod < 2) {
        w.box(
          name + ".shoulder",
          "plate",
          "alloy",
          [s * (x - 0.95), 5.241, z],
          [0.53, 0.086, step - 0.54],
        );
        if (!w.lod)
          for (let j = 0; j < 4; j++)
            w.box(
              name + ".groove." + String(j),
              "grille",
              "frame",
              [s * (x - 0.95), 5.285, z + (j - 1.5) * (step - 0.54) * 0.187],
              [0.38, 0.021, 0.067],
            );
      }
    }
  }
}

/** The near-bank complex has a layered skin, not a flat plate roof. The
 * high side of the curved canopy turns toward the hillside while its long
 * shoulders stop clear of neighbouring wet routes. These are service
 * enclosures above the finished ceiling, never an additional walk floor. */
export function crown(w: Shop, x: number, z: number, c: Settings) {
  const n = [14, 9, 5][w.lod] ?? 5;
  const h = 2.48,
    r = 0.922 * x;
  const arc = (t: number, d: number, offset = 0): Vec3 => [
    r * Math.cos(t),
    5.18 + (h + offset) * Math.sin(t),
    d,
  ];
  const floor: Vec3 = [0, 5.18, 0];
  for (let j = 0; j < n; j++) {
    const a = (Math.PI * j) / n,
      b = (Math.PI * (j + 1)) / n;
    w.facet(
      "roof.skirt",
      "plate",
      j % 4 ? "wall" : "frame",
      shift(arc((a + b) / 2, 0), floor, -1),
      arc(a, -z),
      arc(a, z),
      arc(b, z),
      arc(b, -z),
    );
    for (const s of sides)
      w.facet("roof.fascia", "plate", "frame", [0, 0, s], arc(a, s * z), arc(b, s * z), [
        0,
        5.17,
        s * z,
      ]);
  }
  const span = (2 * z) / c.shellFins;
  for (let i = 0; i <= c.shellFins; i++) {
    const v = i * span - z;
    const name = "roof.arch." + String(i);
    for (let j = 0; j < n; j++) {
      const a = (Math.PI * j) / n,
        b = (Math.PI * (j + 1)) / n;
      w.tube(
        name,
        "frame",
        "alloy",
        arc(a, v, 0.045),
        arc(b, v, 0.045),
        0.136,
        w.lod === 0 ? 6 : 4,
        false,
      );
    }
  }
  for (const s of sides) {
    const name = s < 0 ? "roof.westFeed" : "roof.eastFeed";
    const x0 = x * s * 0.55;
    const size = [16, 10, 6][w.lod] ?? 6;
    w.tube(name, "pipe", "frame", [x0, 7.13, -z], [x0, 7.13, z], 0.562, size);
    for (let i = 0; i < c.shellFins; i++) {
      const label = name + ".saddle." + String(i);
      const v = (i + 0.5) * span - z;
      w.tube(label, "post", "alloy", [x0, 7.13, v - 0.19], [x0, 7.13, v + 0.19], 0.632, size);
      if (w.lod < 2) w.box(label + ".strip", "light", "warm", [x0, 7.76, v], [0.26, 0.052, 0.163]);
    }
  }
  for (const [j, t] of [-0.57, -0.13, 0.36].entries()) {
    const cn = "roof.stack." + String(j);
    const px = -x * (j === 1 ? 0.13 : 0.194),
      pz = z * t;
    const ht = [10.2, 12.38, 9.46][j] ?? 10,
      side = w.lod === 0 ? 16 : 8;
    w.tube(cn, "pipe", "frame", [px, 7.49, pz], [px, ht, pz], 0.72, side);
    w.tube(cn + ".lip", "pipe", "alloy", [px, ht - 0.29, pz], [px, ht + 0.21, pz], 0.865, side);
    w.tube(cn + ".cap", "grille", "ink", [px, ht + 0.2, pz], [px, ht + 0.237, pz], 0.673, side);
    if (w.lod < 2)
      w.tube(
        cn + ".signal",
        "light",
        "accent",
        [px, ht - 0.46, pz],
        [px, ht - 0.358, pz],
        0.768,
        side,
      );
  }
}
