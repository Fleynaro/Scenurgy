import type { Vec3 } from "@scenurgy/contracts";
import { add, along, diff, up, down, front, type Yard } from "./stock";
import { need } from "./identity";
import type { BridgePlan } from "./plan";

/** @param p - Half-beam and the two nose landmarks.
 * @param z - Longitudinal position. @returns Intersection of a transverse
 * section with the convex deck outline, used for clipped paving courses. */
const reach = (p: BridgePlan, z: number) =>
  p.x - (p.x - p.nose) * Math.max(0, (z - p.shoulder) / (p.fore - p.shoulder));
/** @param f - Shared yard. Two complete pressure plates carry all furniture.
 * Floor and ceiling contacts are strictly invariant; shallow decorative insets
 * never introduce reduced-detail steps or make furniture sink into the deck. */
export function appendPlanes(f: Yard) {
  const p = f.p,
    { c, edges, roof, roofMountY: h } = p;
  f.name("bridge.deck", "deck", [0, 0, 0]);
  f.name("bridge.roof", "roof", [0, h, 0]);
  f.skin("bridge.deck.bearing", "deck", "dark", up, edges, true);
  f.skin("bridge.roof.bearing", "roof", "roof", down, roof, true);
  f.skin(
    "bridge.roof.cap",
    "roof",
    "rib",
    up,
    roof.map((a) => add(a, up, 0.36)),
    true,
  );
  for (let i = 0; i < edges.length; i++) {
    const a = need(edges[i]),
      b = need(edges[(i + 1) % edges.length]);
    f.skin(
      "bridge.deck.edge." + String(i),
      "edge",
      "rib",
      along(a, b, 0.5),
      [a, b, add(b, down, 0.19), add(a, down, 0.19)],
      true,
    );
  }
  f.skin(
    "bridge.deck.keel",
    "deck",
    "roof",
    down,
    edges.map((a) => add(a, down, 0.19)),
    true,
  );
  // Split at the geometric shoulder before clipping. Without this split a row
  // crossing the bend would interpolate a straight seam through a corner.
  const rows = f.lod === 2 ? 4 : c.panels,
    cols = f.lod === 2 ? 4 : c.across;
  const breaks = [
    ...Array.from({ length: rows + 1 }, (_, i) => c.depth * (i / rows - 0.5)),
    p.shoulder,
  ].sort((a, b) => a - b);
  for (let i = 1; i < breaks.length; i++) {
    const a = need(breaks[i - 1]),
      b = need(breaks[i]);
    if (b - a < 0.025) continue;
    for (let j = 0; j < cols; j++) {
      const at = (x: number, z: number, s: number): Vec3 => [
        reach(p, z) * ((x / cols) * 2 - 1) + s * 0.007,
        0.002,
        z,
      ];
      const l = a + 0.007,
        r = b - 0.007;
      f.skin(
        "bridge.deck." + (f.lod === 2 ? "course." : "tile.") + String(i) + "." + String(j),
        "plate",
        (i + 2 * j + c.seed) % 7 === 0 || Math.abs(j + 0.5 - cols / 2) < 0.7 ? "inlay" : "deck",
        up,
        [at(j, l, 1), at(j + 1, l, -1), at(j + 1, r, -1), at(j, r, 1)],
      );
    }
  }
  // Perforations are individual strokes at close range. At distance the lane
  // remains a readable light conductor without thousands of little emitters.
  for (const sign of [-1, 1])
    for (let j = 0; j < c.grillePairs; j++) {
      const x = sign * c.width * (c.aisle + j * 0.102);
      const end = Math.abs(x) + 0.57;
      const cap = Math.min(
        0.42 * c.depth,
        p.shoulder + ((p.fore - p.shoulder) * (p.x - end)) / (p.x - p.nose) - 0.4,
      );
      const start = p.aft + c.pierDepth + 0.31;
      const pitch = (cap - start) / c.tracks;
      const uid = "bridge.deck." + (sign === 1 ? "right." : "left.") + String(j);
      f.name(uid, "track", [x, 0, (start + cap) / 2]);
      for (let k = 0; k < c.tracks; k++) {
        const name = uid + ".bank." + String(k),
          z = start + (k + 0.5) * pitch;
        const alongZ = (a: number, b: number, w: number, y: number): Vec3[] => [
          [x - w, y, z + a],
          [x + w, y, z + a],
          [x + w, y, z + b],
          [x - w, y, z + b],
        ];
        const span = pitch * (k % 3 === 1 ? 0.38 : 0.265);
        f.skin(name, "grille", "inlay", up, alongZ(-span, span, 0.31, 0.005));
        if (f.lod === 2) {
          f.skin(name + ".line", "lens", "film", up, alongZ(-span * 0.9, span * 0.9, 0.037, 0.009));
          continue;
        }
        const n = f.lod === 0 ? c.slats : Math.ceil(c.slats / 2);
        for (let i = 0; i < n; i++) {
          const u = span * ((2 * (i + 0.5)) / n - 1),
            d = (span * 0.42) / n;
          const channel = name + (f.lod ? ".group." : ".blade.") + String(i);
          if (f.lod === 0)
            f.skin(
              channel + ".well",
              "recess",
              "groove",
              up,
              alongZ(u - d * 1.45, u + d * 1.45, 0.275, 0.007),
            );
          f.skin(channel, "slat", "film", up, alongZ(u - d, u + d, 0.247, 0.009));
        }
      }
    }
  appendRibs(f);
}
/** @param f - The roof is continuous across every interior pendant datum.
 * Exposed seams, the radial coaming and lamp slots are a shallow finish on
 * its underside. The flat cap belongs to the pressure skin, not the preview sky. */
function appendRibs(f: Yard) {
  const { c, roof, roofMountY: h } = f.p;
  const hub: Vec3 = [0, h, -c.depth * 0.11];
  const cap = (r: number, y: number) =>
    Array.from({ length: 8 }, (_, i): Vec3 => {
      const a = ((i + 0.5) * Math.PI) / 4;
      return [r * Math.cos(a), y, hub[2] + r * Math.sin(a)];
    });
  const lower = cap(c.boss, h - 0.045),
    upper = cap(c.boss * 1.35, h - 0.018);
  f.name("bridge.roof.hub", "boss", hub);
  f.skin("bridge.roof.hub.face", "panel", "rib", down, lower);
  for (let j = 0; j < 8; j++) {
    const k = (j + 1) % 8;
    f.skin("bridge.roof.hub.vane." + String(j), "stiffener", j % 2 ? "rib" : "dark", down, [
      need(lower[j]),
      need(lower[k]),
      need(upper[k]),
      need(upper[j]),
    ]);
  }
  for (let j = 0; j < roof.length; j++) {
    const a = need(roof[j]),
      b = need(roof[(j + 1) % roof.length]);
    const id = "bridge.roof.beam." + String(j),
      start = along(hub, a, c.boss / Math.hypot(...diff(a, hub)));
    const near = (v: Vec3, k = 0.012) => add(v, down, k);
    f.bar(id, "rib", "rib", near(start), near(a), c.ribWidth, 0.024, down);
    if (f.lod !== 2) {
      f.bar(
        id + ".edge",
        "edge",
        "silver",
        near(start, 0.027),
        near(a, 0.027),
        0.15 * c.ribWidth,
        0.006,
        down,
      );
      for (let i = 1; i <= c.roofLines; i++) {
        const t = i / (c.roofLines + 1),
          u = along(hub, a, t),
          v = along(hub, b, t);
        f.bar(
          id + ".seam." + String(i),
          "seam",
          "dark",
          near(u, 0.004),
          near(v, 0.004),
          0.038,
          0.008,
          down,
        );
      }
    }
  }
  for (const s of [-1, 1]) {
    const tag = "bridge.roof.trunk." + (s === 1 ? "forward" : "aft");
    const tip: Vec3 = [0, h, s > 0 ? f.p.roofNose : f.p.aft],
      a = add(hub, front, s * c.boss);
    f.bar(
      tag,
      "channel",
      "dark",
      add(a, down, 0.016),
      add(tip, down, 0.016),
      c.ribWidth * 1.9,
      0.032,
      down,
    );
    for (let j = 0; j < c.lamps; j++) {
      const at = (u: number) => add(along(a, tip, (j + u) / c.lamps), down, 0.036);
      f.bar(
        tag + ".light." + String(j),
        "lamp",
        "beam",
        at(0.23),
        at(0.74),
        c.ribWidth * 0.31,
        0.009,
        down,
      );
      if (!f.lod)
        for (let i = 0; i < 3; i++) {
          const t = 0.78 + i * 0.052;
          f.bar(
            tag + ".clip." + String(j) + "." + String(i),
            "fastener",
            "silver",
            at(t),
            at(t + 0.021),
            c.ribWidth * 0.83,
            0.01,
            down,
          );
        }
    }
  }
}
