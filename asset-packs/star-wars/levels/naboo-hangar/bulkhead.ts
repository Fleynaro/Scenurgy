import type { Vec3 } from "@scenurgy/contracts";
import type { HangarPlan } from "./plan";
import type { Masonry } from "./surface";
import { crown } from "./vault-bay";

/** @param w - Structural writer. @param plan - Verified hall.
 * The three solid wall pieces meet *around*, never across, the finished
 * aperture. The south side lies wholly inside the station, so a bending
 * Levels corridor can leave immediately at the boundary without clipping. */
export function bulkhead(w: Masonry, plan: HangarPlan) {
  const { socket, c, half } = plan,
    x = socket.at[0],
    z = -half,
    h = socket.height,
    r = socket.width / 2,
    s = c.span / 2;
  w.section = "end";
  const left = x - r,
    right = x + r,
    skin = 0.49;
  const seams = (id: string, a: number, b: number, base: number, cap: number) => {
    w.box(
      id,
      "stone",
      [(a + b) / 2, (base + cap) / 2, z + skin / 2],
      [b - a, cap - base, skin],
      0,
      true,
    );
    if (w.lod === 0) {
      const n = Math.ceil(c.spring / 1.48);
      for (let row = 1; row < n; row++) {
        const y = (c.spring * row) / n;
        if (y <= base) continue;
        w.box(id + ".courses", "shadow", [(a + b) / 2, y, z + skin + 0.006], [b - a, 0.018, 0.012]);
        const step = 3.21;
        // Running bond is pinned to the building grid rather than restarting
        // at the jamb, so changing the door offset merely trims the blocks.
        for (let j = -s + step * (0.5 + 0.5 * (row % 2)); j < s; j += step) {
          if (j <= a + 0.04 || j >= b - 0.04 || y - c.spring / n < base) continue;
          w.box(
            id + ".joints",
            "shadow",
            [j, y - c.spring / n / 2, z + skin + 0.006],
            [0.019, c.spring / n, 0.012],
          );
        }
      }
    }
  };
  seams("end.west", -s, left, 0, c.spring);
  seams("end.east", right, s, 0, c.spring);
  seams("end.header", left, right, h, c.spring);
  // Close the arch tympanum on exactly the 24-chord intrados used in the
  // vault. The two shoulder facets are triangles (one vertical side = zero).
  const edge = (i: number, high: boolean): Vec3 => [
    s * (i / 12 - 1),
    high ? crown(c, i / 12 - 1) : c.spring,
    z + skin,
  ];
  for (let i = 0; i < 24; i++) {
    const a = edge(i, false),
      b = edge(i + 1, false),
      A = edge(i, true),
      B = edge(i + 1, true);
    if (i === 0) w.face("end.gable", "stone", a, b, B, undefined, true);
    else if (i === 23) w.face("end.gable", "stone", a, b, A, undefined, true);
    else w.face("end.gable", "stone", a, b, B, A, true);
  }
  for (const sign of [-1, 1]) {
    const key = sign === 1 ? "end.right" : "end.left",
      j = x + sign * (r + 0.21);
    w.box(key + ".jamb", "dark", [j, h / 2, z + 0.67], [0.42, h, 0.36], 0, true);
    if (w.lod !== 2)
      for (let i = 0; i < 3; i++)
        w.box(
          key + ".signal." + String(i),
          "red",
          [j, h * (0.28 + 0.24 * i), z + 0.87],
          [0.064, 0.32, 0.046],
        );
  }
  w.box("end.lintel", "dark", [x, h + 0.23, z + 0.68], [2 * r + 0.84, 0.46, 0.38], 0, true);
  w.box("end.lamp", "pearl", [x, h + 0.24, z + 0.886], [r, 0.07, 0.035]);
  // Stepped pilasters, shadow reveals and a central dark spine. All
  // protrusions respect the jamb's keep-out, even with a centred doorway.
  for (let i = -3; i <= 3; i++) {
    const px = (i * s) / 4,
      base = Math.abs(px - x) < r + 2 ? h + 0.92 : 0.36;
    const stop = c.spring + (c.rise - c.ribDrop) * 0.22,
      mid = (base + stop) / 2;
    const id = "end.reed." + String(i + 3);
    w.box(id + ".reveal", "shadow", [px, mid, z + 0.52], [2.16, stop - base, 0.13]);
    w.box(
      id + ".flute",
      Math.abs(i) <= 1 ? "dark" : "stone",
      [px, mid, z + 0.77],
      [0.75, stop - base, 0.47],
    );
    w.box(id + ".foot", "joint", [px, base + 0.59, z + 0.93], [1.33, 1.18, 0.57]);
    if (w.lod !== 2)
      for (const side of [-1, 1]) {
        w.box(
          id + (side > 0 ? ".right" : ".left"),
          "cap",
          [px + side * 1.12, mid, z + 0.71],
          [0.21, stop - base, 0.43],
        );
        w.box(
          id + ".joint",
          "cap",
          [px + side * 0.86, base + 1.95, z + 0.83],
          [0.27, 1.3, 0.37],
          0,
          false,
          side * 0.65,
        );
      }
  }
  if (w.lod !== 2)
    for (const sign of [-1, 1]) {
      const start = c.span * 0.123,
        end = c.span * 0.372,
        y = Math.max(c.spring * 0.34, h + 2.52);
      const id = sign === 1 ? "end.right" : "end.left";
      w.box(
        id + ".beam",
        "collar",
        [(sign * (start + end)) / 2, y, z + 0.85],
        [end - start, 0.37, 0.44],
      );
      w.box(
        id + ".fillet",
        "shaft",
        [(sign * (start + end)) / 2, y + 0.19, z + 1.06],
        [end - start, 0.17, 0.15],
      );
    }
}

/** @param w - Shared opaque writer. @param plan - Hall frame.
 * A closed flight shutter plugs the complete 24-chord vault profile,
 * including its haunches. Its outside face lies on the fore socket and
 * the solid extends into the hall; the pedestrian mouth remains usable.
 * The cap is independent of the human-scale Levels passage. */
export function flightShutter(w: Masonry, plan: HangarPlan) {
  const { c, half: z } = plan;
  const thickness = 0.32;
  w.section = "gate";
  for (let i = 0; i < 24; i++) {
    const edge = (k: number, dy: boolean, s: number): Vec3 => [
      (c.span / 2) * (k / 12 - 1),
      dy ? crown(c, k / 12 - 1) - c.ribDrop : 0,
      z - s,
    ];
    const a = edge(i, false, 0),
      b = edge(i + 1, false, 0),
      A = edge(i, true, 0),
      B = edge(i + 1, true, 0);
    const d = edge(i, false, thickness),
      e = edge(i + 1, false, thickness),
      D = edge(i, true, thickness),
      E = edge(i + 1, true, thickness);
    const id = "gate.leaf." + String(Math.floor(((i + 0.5) * c.gateLeaves) / 24));
    const coat = i < 12 ? "shaft" : "collar";
    w.face(id, coat, a, b, B, A, true);
    w.face(id, coat, d, D, E, e, true);
    w.face(id, "collar", D, A, B, E, true);
    w.face(id, "collar", d, e, b, a, true);
    if (i === 0) w.face(id, "collar", d, a, A, D, true);
    if (i === 23) w.face(id, "collar", b, e, E, B, true);
  }
  // Place stiles on facet boundaries, not an unchorded analytic arch. The
  // centre meeting strip is broad; both faces can be inspected independently.
  for (let j = 1; j < c.gateLeaves; j++) {
    const t = Math.round((24 * j) / c.gateLeaves) / 12 - 1,
      H = crown(c, t) - c.ribDrop;
    const x = (c.span * t) / 2,
      id = "gate.stile." + String(j);
    for (const side of [-1, 1]) {
      const depth = z - thickness / 2 + side * (thickness / 2 + 0.056);
      w.box(id, "dark", [x, H / 2, depth], [j === c.gateLeaves / 2 ? 0.42 : 0.16, H, 0.118]);
      if (w.lod !== 2)
        w.box(id + ".pilot", "pearl", [x, 2.5, depth + side * 0.062], [0.063, 1.35, 0.022]);
    }
  }
  if (w.lod === 0)
    for (let j = 1; j <= 3; j++) {
      w.box(
        "gate.trim." + String(j),
        "edge",
        [0, (j * (c.spring - c.ribDrop)) / 4, z - thickness - 0.02],
        [c.span, 0.065, 0.045],
      );
    }
}
