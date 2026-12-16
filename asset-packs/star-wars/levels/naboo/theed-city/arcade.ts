import type { MechanismOutput } from "@scenurgy/asset-sdk/mechanisms";
import { Jig, Mason, tau, type Quad } from "./kit";
import type { Module } from "./plan";
import { variation } from "./controls";

/** A row is defined by axis pitch and finished spring, not box height.
 * The shoe, pier, astragal and abacus meet with flat bearing faces. */
export function pillar(k: Mason, f: Jig, id: string, spring: number, r = k.c.shaft) {
  const b = r * 1.42;
  k.box(f, id + ".shoe", "plinth", "rib", -b, b, 0, 0.26, -b, b, true);
  k.lathe(
    f,
    id + ".shaft",
    "pillar",
    "column",
    [
      [0.26, r],
      [spring - 0.42, 0.84 * r],
    ],
    12,
    true,
  );
  k.lathe(
    f,
    id + ".bell",
    "capital",
    "rib",
    [
      [spring - 0.42, 0.84 * r],
      [spring - 0.24, b],
    ],
    k.count,
  );
  k.box(f, id + ".table", "capital", "rib", -b, b, spring - 0.24, spring, -b, b, true);
  if (k.c.lod !== 2)
    for (const [i, y] of [0.26, spring - 0.49].entries()) {
      const a = r * (i ? 0.93 : 1.12);
      k.lathe(
        f,
        id + ".neck" + i,
        "collar",
        i ? "gold" : "rib",
        [
          [y, a],
          [y + 0.052, a * 1.08],
          [y + 0.084, a],
        ],
        k.count,
      );
    }
}
/** Elliptical voussoir ring, in the XY plane. Inner and outer radii use
 * the same angle sample, so the wedge never pinches at the crown. Wedges
 * meet at the structural ring. Projecting fronts reveal actual masonry
 * joints rather than painted highlights. */
export function arcade(
  k: Mason,
  f: Jig,
  id: string,
  r: number,
  spring: number,
  depth: number,
  t = k.c.ring,
  rise = r * k.c.arch,
) {
  // Small window hoods get fewer wedges than a processional arch.
  const n = Math.max(7, r < 1.2 ? 2 * Math.floor(k.count / 6) + 1 : k.count - 1),
    step = Math.PI / n;
  function band(
    name: string,
    i: number,
    a: number,
    b: number,
    inner: number,
    outer: number,
    z0: number,
    z1: number,
  ) {
    const edge = (z: number): Quad => {
      const p = (u: number, h: number) =>
        f.p((r + h) * Math.cos(u), spring + (rise + h) * Math.sin(u), z);
      return [p(a, inner), p(a, outer), p(b, outer), p(b, inner)];
    };
    k.prism(
      name,
      "voussoir",
      i < 0 ? "wall" : i === Math.floor(n / 2) ? "column" : "rib",
      edge(z0),
      edge(z1),
    );
  }
  for (let i = 0; i < n; i++) {
    const a = i * step,
      b = a + step;
    band(id + ".arch", -1, a, b, 0, t, -depth, depth);
    if (k.c.lod !== 2 && r >= 1.2) {
      const j = Math.min(0.005 / r, step * 0.09),
        keystone = i === Math.floor(n / 2);
      const thick = keystone ? t * 1.29 : t * 0.98;
      for (const s of [-1, 1]) {
        const mid = s * (depth + (keystone ? 0.058 : 0.028)),
          h = keystone ? 0.058 : 0.028;
        band(
          id + ".stone" + i + (s < 0 ? "a" : "b"),
          i,
          a + j,
          b - j,
          0.008,
          thick,
          mid - h,
          mid + h,
        );
      }
    }
  }
}
/** A mushroom finial with a real emitting ceramic lens. Local light
 * output is separate from stone colour and all texture coordinates. */
export function lamp(k: Mason, f: Jig, id: string) {
  const n = Math.max(6, k.count >> 1);
  k.lathe(
    f,
    id + ".stem",
    "armature",
    "bronze",
    [
      [0, 0.14],
      [0.23, 0.065],
      [0.29, 0.17],
    ],
    n,
  );
  k.lathe(
    f,
    id + ".lens",
    "lamp",
    "amber",
    [
      [0.29, 0.155],
      [0.61, 0.19],
    ],
    n,
  );
  k.lathe(
    f,
    id + ".roof",
    "finial",
    "gold",
    [
      [0.61, 0.23],
      [0.77, 0.045],
    ],
    n,
  );
}
/** A two-by-three curtain of genuine glass panels. A 104 × 196 unit
 * source opening is interpreted as two roughly equal columns and
 * 72/60/64 bands. Mullions are fixed contact dividers at every LOD. */
export function panes(k: Mason, f: Jig, id: string, half: number, h: number) {
  const ys = [0, (h * 72) / 196, (h * 132) / 196, h];
  for (const [j, top] of ys.entries()) {
    if (!j) continue;
    const base = ys[j - 1] ?? 0;
    for (const s of [-1, 1])
      k.box(
        f.move((s * half) / 2, 0, 0),
        id + ".pane" + j + (s < 0 ? "a" : "b"),
        "pane",
        "glass",
        -half / 2 + 0.021,
        half / 2 - 0.021,
        base + 0.019,
        top - 0.019,
        -0.016,
        0.016,
        true,
      );
    k.box(
      f,
      id + ".bar" + j,
      "crossbar",
      "bronze",
      -half,
      half,
      top - 0.019,
      top + 0.019,
      -0.049,
      0.049,
      true,
    );
  }
  k.box(f, id + ".post", "crossbar", "bronze", -0.022, 0.022, 0, h, -0.067, 0.067, true);
}
/** A pleated folded hem, not a flat colour rectangle. The fold function
 * is signed in local Z. Emit a reverse face for the far side of the cloth. */
export function standard(k: Mason, f: Jig, id: string, w: number, h: number) {
  k.box(f, id + ".bar", "armature", "gold", -w * 0.61, w * 0.61, h, h + 0.058, -0.053, 0.053);
  const n = k.c.lod === 2 ? 4 : k.count;
  for (let i = 0; i < n; i++) {
    const at = (j: number, top: boolean) => {
      const t = j / n;
      return f.p(
        (t - 0.5) * w,
        top ? h : 0.23 * h * Math.abs(2 * t - 1),
        0.056 * Math.sin(2 * tau * t),
      );
    };
    const a = at(i, false),
      b = at(i + 1, false),
      c = at(i + 1, true),
      d = at(i, true);
    k.face(id + ".cloth", "standard", "cloth", a, b, c, d);
    k.face(id + ".cloth", "standard", "cloth", d, c, b, a);
  }
}
/** Rotating door skins occupy a real passage, never a painted back panel.
 * In the closed pose each half extends toward x=0. A positive rotation
 * moves a local -X vector towards +Z. All applied trim shares its pivot. */
export function gate(k: Mason, m: Module) {
  const c = k.c,
    f = m.entry.move(0, 0, 1.15),
    a = c.width / 2,
    h = c.head,
    t = 0.55;
  k.box(
    m.entry,
    m.id + ".sill",
    "threshold",
    "paving",
    -a - 1.32,
    a + 1.32,
    -0.64,
    0,
    0,
    m.length,
    true,
  );
  arcade(k, f, m.id + ".head", a, h, 0.41);
  const outputs: MechanismOutput[] = [];
  for (const s of [-1, 1]) {
    const id = s < 0 ? m.id + ".west" : m.id + ".east",
      j = f.move(s * (a + 0.58), 0, 0);
    k.box(j, id + ".jamb", "jamb", "wall", -0.58, 0.58, 0, h, -0.55, 0.55, true);
    k.box(j, id + ".impost", "impost", "rib", -0.58, 0.58, h - 0.2, h, -0.71, 0.71);
    k.box(j, id + ".seat", "plinth", "rib", -0.58, 0.58, 0, 0.48, -0.69, 0.69);
    standard(k, j.move(0, 0.9, -0.66), id + ".pennant", 0.76, h - 1.48);
    lamp(k, j.move(s * 0.19, h, 0), id + ".lamp");
    const pivot = f.p(s * (a + 0.14), 0, t + 0.31),
      radians = (s * Math.PI) / 2,
      half = a / 2 + 0.068,
      leaf = new Jig(pivot, f.yaw + c.open * radians).move(-s * half, 0, 0);
    // SDK mechanisms transform *from the initial pose*. Store the unfolded
    // sweep once instead of scaling it by whatever clearance the preset uses.
    const bind = (name: string) => {
      const part = id + "." + name;
      outputs.push({ part, kind: "hinge", pivot, axis: [0, 1, 0], radians });
      return part;
    };
    k.box(leaf, bind("panel"), "leaf", "bronze", -half, half, 0.02, h - 0.025, -0.067, 0.067);
    for (let i = 0; i < c.coffers; i++) {
      const y = 0.09 + ((h - 0.18) * i) / c.coffers,
        hh = (h - 0.18) / c.coffers;
      for (const face of [-1, 1]) {
        const slot = String(i) + (face === 1 ? "f" : "b");
        k.box(
          leaf,
          bind("field" + slot),
          "coffer",
          "copper",
          -half + 0.103,
          half - 0.103,
          y + 0.057,
          y + hh - 0.057,
          0.088 * face - 0.021,
          0.088 * face + 0.021,
        );
        k.box(
          leaf,
          bind("boss" + slot),
          "boss",
          "gold",
          -0.066,
          0.066,
          y + hh / 2 - 0.06,
          y + hh / 2 + 0.06,
          face * 0.121 - 0.012,
          face * 0.121 + 0.012,
        );
      }
    }
    k.box(
      leaf.move(s * (half - 0.064), 0, 0),
      bind("stile"),
      "hinge",
      "gold",
      -0.041,
      0.041,
      0.025,
      h - 0.028,
      -0.123,
      0.123,
    );
  }
  k.controls.push({
    id: "portal",
    path: [m.id],
    label: "Paired bronze gates",
    initial: c.open,
    durationTicks: 92,
    outputs,
    endpointLabels: ["Closed", "Open"],
  });
}
/** Covered through route with aligned side arches and clerestory glass.
 * The column rows always reserve the full requested rectangle between
 * their bases. The ribs are independent of the open air below the roof. */
export function gallery(k: Mason, m: Module) {
  const c = k.c,
    f = m.entry,
    L = m.length,
    d = c.width / 2 + 0.68,
    h = c.head + 0.19,
    y = h + c.arch * (c.pitch / 2 - c.shaft) + c.ring + 0.12;
  k.box(f, m.id + ".slab", "deck", "paving", -d - 0.76, d + 0.76, -0.61, 0, 0, L, true);
  for (const s of [-1, 1]) {
    const tag = s < 0 ? m.id + ".west" : m.id + ".east";
    const row = f.move(s * d, 0, 0.8);
    for (let i = 0; i <= c.bays; i++) {
      const shaft = row.move(0, 0, i * c.pitch);
      pillar(k, shaft, tag + ".column" + i, h);
      if (i === c.bays) continue;
      const wall = new Jig(shaft.p(0, 0, c.pitch / 2), f.yaw + Math.PI / 2);
      const id = tag + ".bay" + i;
      arcade(k, wall, id, c.pitch / 2 - c.shaft, h, 0.31);
      const panel = c.pitch / 2 - 1.42 * c.shaft;
      k.box(wall, id + ".sill", "wall", "wall", -panel, panel, 0, 0.69, -0.24, 0.24, true);
      k.box(wall, id + ".lip", "coping", "rib", -panel, panel, 0.69, 0.81, -0.29, 0.29, true);
      if (variation(c.seed, 37 + i + 11 * s) < c.glaze)
        panes(k, wall.move(0, 0.81, 0), id + ".window", panel, h - 0.81);
      else if (!((i + s) % 2)) lamp(k, wall.move(0, 0.81, 0), id + ".lamp");
    }
    k.box(
      f.move(s * d, 0, 0),
      tag + ".frieze",
      "fascia",
      "wall",
      -0.46,
      0.46,
      y - 0.21,
      y + 0.27,
      0,
      L,
      true,
    );
    k.box(
      f.move(s * (d - 0.61), 0, 0),
      tag + ".filet",
      "border",
      "inlay",
      -0.09,
      0.09,
      0,
      0.008,
      0,
      L,
    );
  }
  k.box(f, m.id + ".canopy", "vault", "rib", -d - 0.62, d + 0.62, y + 0.27, y + 0.51, 0, L, true);
  k.box(f, m.id + ".seal", "cornice", "copper", -d - 0.69, d + 0.69, y + 0.51, y + 0.65, 0, L);
  // A shallow barrel over a stable soffit. The plan is flat only at the
  // serving table of the entablature; crest and longitudinal seams are curved.
  const n = k.count;
  for (let i = 0; i < n; i++) {
    const edge = (z: number): Quad => {
      const pt = (j: number, dy: number) =>
        f.p((d + 0.5) * ((2 * j) / n - 1), y + 0.65 + dy + Math.sin((Math.PI * j) / n) * 1.25, z);
      return [pt(i, 0), pt(i + 1, 0), pt(i + 1, 0.09), pt(i, 0.09)];
    };
    k.prism(m.id + ".skin", "vault", "copper", edge(0), edge(L));
  }
  if (c.lod !== 2)
    for (let i = 0; i <= c.bays; i++) {
      const at = 0.8 + c.pitch * i;
      k.box(
        f,
        m.id + ".tie" + i,
        "crossbar",
        "bronze",
        -d,
        d,
        y + 0.15,
        y + 0.27,
        at - 0.095,
        at + 0.095,
      );
      k.box(
        f,
        m.id + ".reglet" + i,
        "border",
        "gold",
        -d,
        d,
        y + 0.12,
        y + 0.15,
        at - 0.041,
        at + 0.041,
      );
    }
}
