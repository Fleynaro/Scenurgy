import { rotate } from "./layout";
import type { Bus, V, Pen } from "./mesh";

/** @param lead - Owner of the flexible module. @param next - Following shell.
 * Sweep corresponding points of the ends in the leading frame. Each
 * cross-section is interpolated *after* applying relative yaw so even
 * pleats on the inside of a turn remain anchored at both ends. */
export function join(lead: Bus, next: Bus) {
  const { p, d } = lead,
    tail = next.d;
  const angle = tail.yaw - d.yaw,
    half = d.width / 2,
    z = -d.length - tail.pin;
  const axis: V = [0, 0, z];
  // The two independent attachment records meet exactly at the kingpin.
  lead.add("joint", "Articulation", axis, [], () => {}, -1);
  lead.port("joint", "pivot", axis);
  next.add("pin", "CouplingPin", [0, 0, tail.pin], [], () => {}, -1);
  next.port("pin", "pivot", [0, 0, tail.pin]);
  /** @param x - Lateral station. @param y - Absolute elevation.
   * @param t - Fraction of the ruled span.
   * @returns Coordinates relative to the leading nose. */
  function bridge(x: number, y: number, t: number): V {
    const [u, , v] = rotate(angle, [x, 0, -tail.pin]);
    return [x + (u - x) * t, y, z + tail.pin + (v - tail.pin) * t];
  }
  // The unbroken internal cover and floor plates keep a continuous
  // walking surface. The outer bellows occupy only the wall thickness.
  for (const deck of d.decks) {
    const id = "joint.deck" + String(deck.index),
      w = half - p.foldDepth - 0.018;
    const at = bridge(0, deck.floor, 0.5);
    lead.add(id, "Gangway", at, ["floor", "steel"], (m) => {
      for (const dy of [0, -0.075]) {
        const atY = deck.floor + dy;
        m.face(
          dy ? "steel" : "floor",
          [0, dy ? -1 : 1, 0],
          bridge(-w, atY, 0),
          bridge(w, atY, 0),
          bridge(w, atY, 1),
          bridge(-w, atY, 1),
        );
      }
      if (m.level === 0)
        for (const t of [0.2, 0.4, 0.6, 0.8])
          m.beam(
            "steel",
            bridge(-w, deck.floor + 0.002, t),
            bridge(w, deck.floor + 0.002, t),
            0.021,
            0.005,
          );
    });
    // Keep the proxy narrow at a turn to avoid covering a doorway at the
    // inner edge. Only the central walkable strip bears navigation loads.
    lead.proxy(id, [0, deck.floor - 0.04, z], [w, 0.08, tail.pin * 1.94]);
  }
  const y0 = d.clearance,
    h = d.height;
  /** @param t - Section fraction. @param inset - Inset of a pleat valley.
   * @param samples - Quarter-circle segments per shoulder.
   * @returns Clockwise roof, flanks and underbody in the same order. */
  function ring(t: number, inset: number, samples: number) {
    const w = half - inset,
      top = h - inset;
    const r = p.jointStyle === "square" ? 0.025 : p.jointStyle === "octagonal" ? 0.2 : 0.115;
    const points: V[] = [bridge(-w, y0 + inset, t)];
    for (const s of [-1, 1])
      for (let i = 0; i <= samples; i++) {
        const a = ((s < 0 ? i : samples - i) * Math.PI) / (2 * samples);
        points.push(bridge(s * (w - r + r * Math.cos(a)), top - r + r * Math.sin(a), t));
      }
    points.push(bridge(w, y0 + inset, t));
    return points;
  }
  // Each pleat has its own owner. Medium keeps the same fold stations
  // with simpler shoulder arcs. At distance
  // use a continuous sleeve without claiming a hit on an omitted pleat.
  const centre = bridge(0, (h + y0) / 2, 0.5);
  lead.add("joint.sleeve", "BellowsLiner", centre, ["black"], (m) => {
    const inset = p.foldDepth + 0.018;
    for (const s of [-1, 1]) {
      const x = s * (half - inset);
      m.face(
        "black",
        [-s, 0, 0],
        bridge(x, y0, 0),
        bridge(x, h - inset, 0),
        bridge(x, h - inset, 1),
        bridge(x, y0, 1),
      );
    }
    // Close the passage overhead on the cabin side. The external
    // pleats are outward wound and may be culled when viewed from within.
    const w = half - inset,
      y = h - inset;
    m.face(
      "black",
      [0, -1, 0],
      bridge(-w, y, 0),
      bridge(w, y, 0),
      bridge(w, y, 1),
      bridge(-w, y, 1),
    );
    if (m.level === 2) strip(m, 0, 1, 0, 0, false);
  });
  /** @param m - Current LOD. @param a - First fraction. @param b - Last fraction.
   * @param ia - Inset at a. @param ib - Inset at b. @param rib - Bright reinforcing stock.
   * Use horizontal outboard directions for wall normals. A pleat's steep
   * Z slope must never flip its triangles on the inside of a corner. */
  function strip(m: Pen, a: number, b: number, ia: number, ib: number, rib: boolean) {
    const n = p.jointStyle === "arched" && !m.level ? 4 : 1;
    const left = ring(a, ia, n),
      right = ring(b, ib, n);
    for (const [i, v] of left.entries()) {
      const j = (i + 1) % left.length,
        w = left[j],
        u = right[i],
        q = right[j];
      if (!w || !u || !q) throw Error("Broken bellows ring");
      const normal: V =
        j === 0 ? [0, -1, 0] : i === 0 ? [-1, 0, 0] : j === left.length - 1 ? [1, 0, 0] : [0, 1, 0];
      m.face(rib ? "steel" : m.level === 2 ? "black" : "rubber", normal, v, w, q, u);
    }
  }
  for (let i = 0; i < p.folds; i++) {
    const a = i / p.folds,
      b = (i + 1) / p.folds,
      mid = (a + b) / 2;
    const rib = p.jointRibs && (i === 0 || i === p.folds - 1 || i === Math.floor(p.folds / 2));
    lead.add(
      "joint.fold" + String(i),
      "BellowsFold",
      bridge(0, h, mid),
      rib ? ["steel", "rubber"] : ["rubber"],
      (m) => {
        strip(m, a, mid, 0, p.foldDepth, rib);
        strip(m, mid, b, p.foldDepth, 0, false);
      },
      1,
    );
  }
}
