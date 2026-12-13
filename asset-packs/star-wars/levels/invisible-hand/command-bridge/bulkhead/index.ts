import { section } from "@scenurgy/levels-pack";
import type { Vec2, Vec3 } from "@scenurgy/contracts";
import { add, along, front, type Yard } from "../stock";
import { stations } from "../visor";
import { need, type Finish, type Role } from "../identity";

/** @param f - Common hull and native Levels contour. The aft face is the
 * termination of the flared viewer frame, not an arbitrary rectangular wall.
 * Every strip outside the opening ends exactly on one Levels jamb interval. */
export function appendBridgeBulkhead(f: Yard) {
  const { socket, c, aft, x, edges } = f.p;
  f.name("bridge.aft", "bulkhead", socket.at);
  const at = (u: number, y: number, d = 0): Vec3 => [u, y, aft + d];
  const bore = section(socket),
    half = bore.length / 2;
  const span = c.doorWidth / 2 + c.surround + 0.25;
  for (const sign of [-1, 1]) {
    const side = sign > 0 ? "right" : "left",
      id = "bridge.aft." + side;
    const out = stations(f, need(edges[sign > 0 ? 1 : 0]));
    f.name(id, "pylon", at(sign * span, 0));
    for (let i = 1; i < out.length; i++) {
      const a = need(out[i - 1]),
        b = need(out[i]);
      f.skin(
        id + ".wing",
        "panel",
        "shell",
        front,
        [at(sign * span, a[1]), a, b, at(sign * span, b[1])],
        true,
      );
    }
    // Mirror the left half of the authoritative Levels contour. An open
    // aperture is not an alpha trick: no face spans the jamb-to-jamb chord.
    for (let i = 0; i < half - 1; i++) {
      const [u, y] = need(bore[i]),
        [v, z] = need(bore[i + 1]);
      const a = at(-u * sign, y),
        b = at(-v * sign, z),
        A = add(a, front, c.jamb),
        B = add(b, front, c.jamb);
      f.skin(
        id + ".liner",
        "panel",
        "rib",
        front,
        [a, at(sign * span, y), at(sign * span, z), b],
        true,
      );
      f.skin(id + ".reveal", "jamb", "dark", [-sign, 0, 0], [a, b, B, A], true);
      const stripe = (name: string, r: Role, paint: Finish, w: number, d: number) => {
        const from = (p: Vec3) => add(p, front, d),
          to = (p: Vec3) => add(from(p), [sign * w, 0, 0]);
        f.skin(id + "." + name, r, paint, front, [from(A), from(B), to(B), to(A)]);
      };
      stripe("collar", "jamb", "rib", c.surround, 0);
      stripe("gasket", "seal", "groove", c.surround * 0.36, 0.008);
      if (f.lod < 2) stripe("lip", "edge", "silver", c.surround * 0.14, 0.014);
      if (i === 1 || i === 7) stripe("lamp." + String(i), "lens", "beam", c.surround * 0.11, 0.022);
    }
    flank(f, sign, span, x);
  }
  f.skin(
    "bridge.aft.lintel",
    "panel",
    "shell",
    front,
    [at(-span, c.doorHeight), at(span, c.doorHeight), at(span, c.height), at(-span, c.height)],
    true,
  );
  const top = c.doorHeight + c.surround / 2;
  f.bar(
    "bridge.aft.head",
    "jamb",
    "rib",
    at(-span, top, c.jamb / 2),
    at(span, top, c.jamb / 2),
    c.surround,
    c.jamb,
    front,
    true,
  );
  if (c.sealed) seal(f, bore);
}
/** @param ring - Exact structural opening. A rectangular, arched or round
 * sleeve may all accept this static pressure cap. Its outer backing covers
 * the real void, even outside the circular mechanism's stroke. */
function seal(f: Yard, ring: readonly Vec2[]) {
  const { c, aft } = f.p,
    x = c.doorWidth / 2,
    h = c.doorHeight / 2,
    d = c.jamb + 0.029;
  const at = (a: number, r: number, t: number): Vec3 => [
    Math.cos(a) * x * r,
    h + Math.sin(a) * h * r,
    aft + t,
  ];
  const id = "bridge.aft.shutter";
  f.name(id, "shutter", at(0, 0, d));
  // Triangulate by paired jamb stations, not by a fan from a corner.
  // A square profile has eleven collinear landmarks on each cheek and a
  // corner fan would generate zero-area triangles (and NaN PBR normals).
  const backing = ring.map(([u, y]): Vec3 => [u, y, aft + 0.026]);
  for (let i = 1; i < backing.length / 2; i++) {
    const other = backing.length - i;
    f.skin(
      id + ".back",
      "door",
      "dark",
      front,
      [need(backing[i - 1]), need(backing[other]), need(backing[other - 1]), need(backing[i])],
      true,
    );
  }
  const n = ([48, 32, 16] as const)[f.lod];
  // Concentric rings are flat mechanisms, not additional passage sockets.
  // Separate the nearly coplanar plates by millimetres to avoid z-fighting.
  for (let i = 0; i < n; i++) {
    const a = (i * Math.PI * 2) / n,
      b = ((i + 1) * Math.PI * 2) / n;
    const band = (suffix: string, r: Role, p: Finish, lo: number, hi: number, t: number) => {
      f.skin(id + "." + suffix, r, p, front, [
        at(a, lo, t),
        at(a, hi, t),
        at(b, hi, t),
        at(b, lo, t),
      ]);
    };
    f.skin(id + ".leaf." + String(Math.floor((i * 4) / n)), "door", "shell", front, [
      at(0, 0, d),
      at(a, 0.76, d),
      at(b, 0.76, d),
    ]);
    band("ring", "cuff", "rib", 0.76, 0.95, d + 0.013);
    band("track", "channel", "groove", 0.84, 1, d + 0.024);
    band("edge", "edge", "silver", 0.94, 0.987, d + 0.032);
    band("hub", "spindle", "dark", 0.03, 0.13, d + 0.046);
    if (f.lod < 2) band("pilot", "lens", "amber", 0.069, 0.086, d + 0.053);
  }
  for (let j = 0; j < 6; j++) {
    const a = Math.PI / 2 + (j * Math.PI) / 3;
    f.bar(
      id + ".score." + String(j),
      "seam",
      "groove",
      at(a, 0.13, d + 0.014),
      at(a, 0.76, d + 0.014),
      0.037,
      0.026,
      front,
    );
  }
  if (f.lod === 2) return;
  for (const side of [-1, 1]) {
    const origin = side === 1 ? 0 : Math.PI;
    for (let i = 0; i < c.locks; i++) {
      const a = origin + 1.42 * ((i + 0.5) / c.locks - 0.5);
      const tag = id + ".lock." + (side === 1 ? "right." : "left.") + String(i);
      f.bar(
        tag,
        "lockingDog",
        "silver",
        at(a, 0.8, d + 0.045),
        at(a, 0.965, d + 0.045),
        0.067,
        0.058,
        front,
      );
      if (!f.lod)
        f.bar(
          tag + ".bolt",
          "fastener",
          "dark",
          at(a, 0.83, d + 0.079),
          at(a, 0.91, d + 0.079),
          0.031,
          0.019,
          front,
        );
    }
  }
}
/** @param side - −1 port / +1 starboard. @param span - Limit of the working
 * doorway. @param outer - Half beam. The mirrored trapezoidal yokes surround
 * a recessed service bay. Local U is normalized from the jamb outwards;
 * local V from deck to soffit. The sloping white strips are lens geometry. */
function flank(f: Yard, side: number, span: number, outer: number) {
  const { c, roofMountY: h, aft } = f.p,
    w = outer - span,
    d = c.pierDepth;
  const id = "bridge.aft." + (side === 1 ? "right" : "left") + ".bay";
  const at = (u: number, v: number, t: number): Vec3 => [side * (span + u * w), v * h, aft + t * d];
  f.name(id, "service", at(0.4, 0.5, 0));
  const face = (name: string, r: Role, paint: Finish, depth: number, ring: readonly Vec2[]) => {
    f.skin(
      id + "." + name,
      r,
      paint,
      front,
      ring.map(([u, v]) => at(u, v, depth)),
    );
  };
  face("recess", "recess", "dark", 0.075, [
    [0.185, 0.33],
    [0.54, 0.33],
    [0.682, 0.74],
    [0.57, 0.93],
    [0.121, 0.93],
    [0.04, 0.735],
  ]);
  face("lower", "panel", "rib", 0.09, [
    [0.195, 0.055],
    [0.55, 0.055],
    [0.546, 0.325],
    [0.184, 0.325],
  ]);
  // A segmented V-shaped brace rises to an inward swept shoulder. Align
  // lenses with the actual yoke rather than with an unprojected rectangle.
  for (const s of [-1, 1]) {
    const name = id + (s < 0 ? ".inner" : ".outer");
    const foot = at(s < 0 ? 0.212 : 0.509, 0.024, 0.7),
      bend = at(s < 0 ? 0.039 : 0.681, 0.715, 0.7),
      tip = at(s < 0 ? 0.14 : 0.547, 0.984, 0.7);
    f.bar(name, "pylon", "rib", foot, bend, c.pylon * 1.65, 0.6 * d, front, true);
    f.bar(name + ".hook", "stiffener", "shell", bend, tip, c.pylon * 1.65, 0.6 * d, front, true);
    const rim = (k: number) => add(along(foot, bend, k), front, 0.302 * d);
    f.bar(name + ".guide", "lamp", "beam", rim(0.078), rim(0.935), c.pylon * 0.41, 0.042, front);
    const shoe = at(s < 0 ? 0.2 : 0.521, 0.035, 0.62);
    f.bar(
      name + ".shoe",
      "edge",
      "dark",
      add(shoe, [0, 0, -d * 0.46]),
      add(shoe, [0, 0, d * 0.48]),
      c.pylon * 2.37,
      0.07 * h,
      [0, 1, 0],
      true,
    );
    if (f.lod !== 2) {
      const u = 0.36 + s * 0.154;
      const v = id + (s < 0 ? ".port" : ".starboard");
      face(s < 0 ? "left" : "right", "manifold", "silver", 0.17, [
        [u - 0.05, 0.79],
        [u + 0.05, 0.79],
        [u + 0.065, 0.71],
        [u + 0.027, 0.457],
        [u - 0.027, 0.457],
        [u - 0.065, 0.71],
      ]);
      f.bar(
        v + ".valve",
        "valve",
        "groove",
        at(u, 0.52, 0.197),
        at(u, 0.748, 0.197),
        0.51,
        0.089,
        front,
      );
      for (let k = 0; k < c.vents; k++) {
        const y = 0.541 + (0.185 * (k + 0.5)) / c.vents;
        f.bar(
          v + ".slot." + String(k),
          "vent",
          k === 0 ? "amber" : "rib",
          at(u - 0.021, y, 0.29),
          at(u + 0.021, y, 0.29),
          Math.min(0.031, (h * 0.084) / c.vents),
          0.032,
          front,
        );
      }
    }
  }
  f.bar(
    id + ".feed",
    "pipe",
    "rib",
    at(0.36, 0.16, 0.267),
    at(0.36, 0.94, 0.267),
    0.18,
    0.22,
    front,
  );
  f.bar(
    id + ".housing",
    "manifold",
    "dark",
    at(0.36, 0.42, 0.4),
    at(0.36, 0.84, 0.4),
    w * 0.134,
    0.4 * d,
    front,
  );
  for (let i = 0; i < 3; i++) {
    const y = 0.472 + i * 0.104;
    f.bar(
      id + ".cuff." + String(i),
      "cuff",
      i === 1 ? "amber" : "silver",
      at(0.36, y, 0.466),
      at(0.36, y + 0.083, 0.466),
      w * 0.126,
      d * 0.32,
      front,
    );
  }
  if (f.lod === 2) return;
  for (let i = 0; i < c.conduits; i++) {
    const y = 0.34 + 0.056 * i,
      u = 0.92 - 0.015 * i;
    const tag = id + ".run." + String(i);
    f.bar(tag, "pipe", "rib", at(0.691, y, 0.21), at(u, y, 0.21), 0.104, 0.113, front);
    if (!f.lod) {
      f.bar(
        tag + ".neck",
        "return",
        "rib",
        at(u, y, 0.21),
        at(u + 0.028, y - 0.079, 0.21),
        0.104,
        0.113,
        front,
      );
      f.bar(
        tag + ".seal",
        "cuff",
        "dark",
        at(0.721, y, 0.21),
        at(0.776, y, 0.21),
        0.157,
        0.15,
        front,
      );
    }
  }
  if (!f.lod)
    for (let k = 0; k < 6; k++) {
      const a = 0.256 + k * 0.044;
      f.bar(
        id + ".indicator." + String(k),
        "lens",
        k % 2 ? "beam" : "amber",
        at(a, 0.362, 0.304),
        at(a + 0.017, 0.362, 0.304),
        0.052,
        0.046,
        front,
      );
    }
}
