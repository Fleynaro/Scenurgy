import { Jig, Mason, tau } from "./kit";
import { variation } from "./controls";
import type { Module, TheedPlan } from "./plan";

/** Water is a single shared datum, not one infinite sheet per room.
 * A rise on the route changes pier height, never the water surface.
 * Every load-bearing footing stops at the same bed, even on a 45° turn.
 * Free-standing cards intentionally finish at their mating plane. */
export function quay(k: Mason, m: Module) {
  const c = m.controls,
    f = m.entry,
    L = m.length,
    p = m.id + ".quay",
    y = -c.drop - 0.88 - f.at[1],
    a = c.width / 2;
  const base = (id: string, u: Jig, r: number, h: number) => {
    k.box(u, id + ".foot", "plinth", "wall", -r, r, y, h, 0, L, true);
    k.box(u, id + ".moulding", "cornice", "rib", -r - 0.09, r + 0.09, h - 0.23, h - 0.11, 0, L);
    k.box(u, id + ".tide", "course", "slate", -r - 0.04, r + 0.04, y + 0.27, y + 0.44, 0, L);
  };
  switch (m.kind) {
    case "terrace":
    case "plaza": {
      base(p, f, c.square / 2, -0.72);
      for (const s of [-1, 1]) {
        // Pair the roof ledger exactly with the wing width, including drums
        // wider than three metres. Staggered rooflines share a continuous base.
        const depth = Math.max(6, 2 * Math.min(c.drum, L * 0.24 - 0.22) + 0.32);
        base(p + ".wing" + s, f.move((s * (c.square + depth)) / 2, 0, 0), depth / 2, -0.62);
      }
      break;
    }
    case "compass": {
      const center = f.move(0, 0, m.radius),
        r = m.radius / Math.cos(Math.PI / 8);
      const u = new Jig(center.at, center.yaw + Math.PI / 8);
      k.lathe(
        u,
        p + ".shoe",
        "plinth",
        "wall",
        [
          [y, r],
          [y + 0.34, r],
          [y + 0.43, r - 0.18],
          [-0.78, r - 0.18],
          [-0.68, r],
        ],
        8,
        true,
      );
      break;
    }
    case "bridge":
      break; // Its own barrel vault spans the shared basin.
    case "flight":
      base(p, f, a + 0.58, -0.69);
      break;
    case "overlook":
      base(p, f, a + 0.77, -0.72);
      break;
    case "gate":
      base(p, f, a + 1.19, -0.64);
      break;
    case "gallery": {
      // Transfer each pair of column loads to the bed. A continuous slab
      // beside this open arcade would hide the channel under the promenade.
      for (const s of [-1, 1]) {
        const u = f.move(s * (a + 0.68), 0, 0);
        k.box(u, p + ".string" + s, "fascia", "rib", -0.53, 0.53, -0.86, -0.61, 0, L, true);
        for (let j = 0; j <= c.bays; j++) {
          const axis = u.move(0, 0, 0.8 + j * c.pitch),
            id = p + ".pier" + s + "." + j;
          k.box(axis, id + ".legs", "pillar", "wall", -0.45, 0.45, y, -0.86, -0.45, 0.45, true);
          k.box(
            axis,
            id + ".shoe",
            "plinth",
            "slate",
            -0.54,
            0.54,
            y,
            -0.03 + y + 0.58,
            -0.54,
            0.54,
          );
          k.box(axis, id + ".table", "capital", "rib", -0.53, 0.53, -1.03, -0.86, -0.56, 0.56);
        }
      }
    }
  }
}
/** Closed timber shutters on a service elevation or distant residence.
 * The public side instead has full cut-through framed glass. Geometry is
 * installed only on exposed walls; trim, light and oxide are distinct. */
export function shutters(
  k: Mason,
  f: Jig,
  id: string,
  w: number,
  h: number,
  n: number,
  coarse = false,
) {
  const dx = w / n,
    half = Math.min(0.78, dx * 0.28),
    b = 0.79,
    t = h - 0.69;
  k.box(f, id + ".belt", "cornice", "rib", -w / 2, w / 2, h - 0.17, h, 0, 0.105);
  for (let j = 0; j < n; j++) {
    const g = f.move((j + 0.5) * dx - w / 2, 0, 0),
      p = id + ".l" + j;
    function inset(
      name: string,
      paint: "slate" | "copper" | "rib" | "bronze" | "gold",
      a: number,
      d: number,
      y: number,
      z: number,
      off: number,
    ) {
      k.face(
        p + "." + name,
        "reveal",
        paint,
        g.p(a, y, off),
        g.p(d, y, off),
        g.p(d, z, off),
        g.p(a, z, off),
      );
    }
    inset("frame", "rib", -half - 0.126, half + 0.126, b - 0.103, t + 0.1, 0.028);
    inset("inset", j % 3 ? "slate" : "copper", -half, half, b, t, 0.041);
    if (!coarse && k.c.lod !== 2) {
      inset("seam", "bronze", -0.043, 0.043, b, t, 0.064);
      inset("transom", "gold", -half, half, t - 0.49, t - 0.44, 0.067);
      k.box(g, p + ".shelf", "coping", "rib", -half - 0.17, half + 0.17, b - 0.16, b, 0, 0.16);
      k.box(g, p + ".hood", "lintel", "rib", -half - 0.19, half + 0.19, t, t + 0.13, 0, 0.19);
    }
  }
}
/** Secondary skyline modules live beyond the route envelope. They require
 * no full-resolution interiors. Their stone divisions, lantern drums and
 * cornices still respond to the same light as the near architecture. */
function skyline(k: Mason, f: Jig, p: string, w: number, n: number, r: number, crown: boolean) {
  const h = 3.49,
    Y = n * h,
    D = 7.7;
  k.box(f, p + ".cell", "wall", "wall", -w / 2, w / 2, -0.41, Y, -D, 0);
  for (let j = 0; j < n; j++)
    shutters(k, f.move(0, j * h, 0), p + ".s" + j, w, h, Math.floor(w / 2.6), true);
  k.box(
    f,
    p + ".crown",
    "coping",
    "rib",
    -w / 2 - 0.19,
    w / 2 + 0.19,
    Y,
    Y + 0.28,
    -D - 0.19,
    0.19,
  );
  k.box(
    f,
    p + ".cap",
    "cornice",
    "copper",
    -w / 2 - 0.23,
    w / 2 + 0.23,
    Y + 0.28,
    Y + 0.63,
    -D - 0.23,
    0.23,
  );
  if (crown) {
    const t = f.move(0, Y + 0.63, -D / 2),
      seg = k.c.lod === 2 ? 10 : 18;
    k.lathe(
      t,
      p + ".drum",
      "drum",
      "rib",
      [
        [0, r],
        [0.7, r],
        [0.76, r + 0.16],
      ],
      seg,
    );
    const H = 0.76 + r * k.c.crown;
    k.lathe(
      t,
      p + ".dome",
      "cupola",
      "copper",
      [
        [0.76, r],
        [0.76 + r * k.c.crown * 0.4, r * 0.92],
        [0.76 + r * k.c.crown * 0.8, r * 0.6],
        [H, 0.21],
      ],
      seg,
    );
    k.lathe(
      t,
      p + ".spire",
      "spire",
      "gold",
      [
        [H, 0.16],
        [H + 0.45, 0.22],
        [H + 1.53, 0.02],
      ],
      8,
    );
  }
}
/** Join the canals across the assembled route, without a stage plane or
 * pre-lit matte. Fit the promenade beyond every rotated module rectangle.
 * The elevated buildings own their geometry and can be omitted entirely. */
export function waterline(k: Mason<TheedPlan>) {
  const { c, pieces } = k.plan;
  k.beginSite();
  const points = pieces.flatMap((m) => {
    const d =
      m.kind === "compass"
        ? m.radius * 1.1
        : m.kind === "plaza" || m.kind === "terrace"
          ? m.controls.square / 2 + 7.2
          : m.controls.width / 2 + 1.6;
    return [-d, d].flatMap((s) => [m.entry.p(s, 0, 0), m.exit.p(s, 0, 0)]);
  });
  const x = points.map((p) => p[0]),
    z = points.map((p) => p[2]);
  const ax = (Math.max(...x) + Math.min(...x)) / 2,
    az = (Math.max(...z) + Math.min(...z)) / 2;
  const r = Math.max(...points.map((p) => Math.hypot(p[0] - ax, p[2] - az))) + 8;
  const f = new Jig([ax, -c.drop - 0.48, az]),
    n = 40;
  k.lathe(
    f,
    "basin.floor",
    "basin",
    "slate",
    [
      [-0.68, r + 0.24],
      [-0.4, r + 0.24],
    ],
    n,
    true,
  );
  // A horizontal, fan-tessellated body of water. Re-use the bridge
  // current instead of doubling up transparent faces in its local span.
  const side = (j: number) =>
    f.p(r * Math.cos((tau * (j % n)) / n), 0, r * Math.sin((tau * (j % n)) / n));
  for (let j = 0; j < n; j++) {
    k.face("basin.surface", "water", "pool", f.at, side(j + 1), side(j));
    const u = new Jig(f.at, (-tau * (j + 0.5)) / n + Math.PI / 2).move(
      0,
      0,
      r * Math.cos(Math.PI / n),
    );
    const w = r * Math.sin(Math.PI / n);
    k.box(
      u,
      "basin.bank" + j,
      "coping",
      "wall",
      -w - 0.07,
      w + 0.07,
      -0.4,
      1.53,
      -0.13,
      1.05,
      true,
    );
    k.box(u, "basin.rim" + j, "rail", "rib", -w - 0.06, w + 0.06, 1.53, 1.78, -0.23, 1.11);
  }
  k.water.push({ surfaces: ["basin.surface"], current: [0.42, 0] });
  for (let j = 0; j < c.district; j++) {
    const yaw = (tau * (j + 0.02)) / c.district,
      front = new Jig(f.at, yaw).move(0, 0, r + 0.26);
    const w = Math.min(18, 2 * r * Math.tan(Math.PI / Math.max(3, c.district)) - 0.4);
    const seed = c.seed + 71 * j;
    skyline(
      k,
      new Jig(front.at, yaw + Math.PI),
      "skyline.b" + j,
      w,
      2 + Math.floor(variation(seed, 0) * 5),
      2.16 + variation(seed, 1) * 1.55,
      variation(seed, 2) < 0.7,
    );
  }
}
