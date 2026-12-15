import type { Vec3 } from "@scenurgy/contracts";
import { across, add, front, mul, tau, up } from "../../shared/sheet-metal";
import { sides, name, sill, type Frames, type Register, type Shop, type Detail } from "./frames";
import { collar, oriented, solid, rollingTube } from "./shapes";
import type { TorrentControls as P } from "./parameters";

/** @param p - Native metric recipe. @param f - Fixed and moving stations.
 * @param put - Owner sink. A closed belly supports two cheek walls and two
 * solid end caps. The void is built by omission, not a black painted roof. */
export function body(p: P, f: Frames, put: Register) {
  const fore = 1.224,
    back = -0.46;
  const ring = (z: number, w: number, top: number, base: number) =>
    [
      [-w, base, z],
      [w, base, z],
      [w, top, z],
      [-w, top, z],
    ] as const;
  put("keel", "body", undefined, [0, -0.634, 0], "iron", (shop) =>
    { solid(shop, ring(-1.62, 0.382, -0.535, -0.757), ring(1.73, 0.44, -0.535, -0.757)); },
  );
  put("aft", "fairing", "keel", [0, -0.16, -1.036], "hull", (shop) =>
    { solid(shop, ring(-1.57, 0.463, 0.196, -0.572), ring(back, 0.534, sill, -0.591)); },
  );
  put("bow", "nose", "keel", [0, -0.21, 1.831], "hull", (shop) =>
    { solid(shop, ring(fore, 0.54, sill, -0.593), ring(2.717, 0.301, 0.074, -0.197)); },
  );
  put("bow.glare", "fairing", "bow", [0, 0.322, 1.473], "plate", (shop) => {
    solid(shop, ring(fore, 0.281, 0.399, 0.308), ring(1.538, 0.208, 0.33, 0.237));
    solid(shop, ring(1.538, 0.208, 0.33, 0.237), ring(1.944, 0.099, 0.224, 0.15));
  });
  put("bow.channel", "duct", "bow", [0, -0.04, 2.79], "black", (shop) =>
    { shop.box([0, -0.048, 2.774], [0.32, 0.169, 0.19]); },
  );
  for (const side of sides) {
    const id = name(side);
    put(id + ".nose", "nose", "bow", [side * 0.252, -0.028, 2.68], "hull", (shop) => {
      const rail = (z: number, x: number, lo: number, hi: number, w: number) =>
        [
          [side * x, lo, z],
          [side * (x + w), lo, z],
          [side * (x + w), hi, z],
          [side * x, hi, z],
        ] as const;
      solid(shop, rail(1.834, 0.107, -0.167, 0.229, 0.245), rail(3, 0.147, -0.133, 0.059, 0.128));
    });
    put(id + ".cheek", "body", "keel", [side * 0.579, -0.118, 0.347], "hull", (shop) => {
      const wall = (z: number) =>
        [
          [side * 0.491, -0.577, z],
          [side * 0.634, -0.528, z],
          [side * 0.679, sill - 0.061, z],
          [side * 0.491, sill, z],
        ] as const;
      solid(shop, wall(back), wall(fore));
    });
    put(id + ".accent", "band", "aft", [side * 0.322, 0.181, -1.611], "red", (shop) =>
      { shop.box([side * 0.322, 0.137, -1.596], [0.405, 0.214, 0.325]); },
    );
    put(
      id + ".aftGrate",
      "grille",
      "aft",
      [side * 0.198, -0.213, -1.599],
      "black",
      (shop) => {
        for (let j = 0; j < 6; j++)
          shop.box([side * 0.19, -0.391 + 0.079 * j, -1.584], [0.315, 0.046, 0.049]);
      },
      1,
    );
  }
  for (const side of sides) shoulder(p, f, put, side);
  if (p.astromech) service(f, put);
}
/** @param p - Well installation. @param f - Fixed wing frames. @param put - Owner sink.
 * @param side - Reflection sign. The same clipped strip router emits deck
 * and paint. An installed well removes an entire cell in the right shoulder;
 * a mirrored drawing removes it on the left instead, never on both sides. */
function shoulder(p: P, f: Frames, put: Register, side: number) {
  const id = name(side) + ".wing",
    w = f.well,
    bay = p.astromech && side === w.sign;
  const x0 = 0.519,
    x1 = f.hub;
  const surface = (x: number, t: number, d: number): Vec3 => {
    const h = (x - x0) / (x1 - x0);
    return [
      side * (x - 0.209 * (1 - h) * t),
      0.295 - 0.23 * h - 0.093 * t * t + d,
      1.199 + t * (1.391 - 0.453 * h),
    ];
  };
  const top = (x: number, z: number): Vec3 => [side * x, 0.295 - (0.23 * (x - x0)) / (x1 - x0), z];
  const rectangle = (shop: Shop, xa: number, xb: number, a: number, b: number, d: number) => {
    const ring = (x: number) =>
      [
        [side * x, -0.136, a],
        [side * x, -0.136, b],
        add(top(x, b), mul(up, d)),
        add(top(x, a), mul(up, d)),
      ] as const;
    solid(shop, ring(xa), ring(xb));
  };
  put(id, "wing", "keel", top(1.44, 0.14), "hull", (shop) => {
    if (bay) {
      rectangle(shop, x0, w.left, -1.366, 1.199, 0);
      rectangle(shop, w.right, x1, -1.366, 1.199, 0);
      rectangle(shop, w.left, w.right, -1.366, w.back, 0);
      rectangle(shop, w.left, w.right, w.nose, 1.199, 0);
    } else rectangle(shop, x0, x1, -1.366, 1.199, 0);
    const ring = (x: number) =>
      [
        top(x, 1.199),
        surface(x, 1, 0),
        [surface(x, 1, 0)[0], -0.092, surface(x, 1, 0)[2]],
        [side * x, -0.136, 1.199],
      ] as const;
    solid(shop, ring(x0), ring(x1));
  });
  put(id + ".paint", "band", id, top(1.2, 2.161), "red", (shop) => {
    const edge = (x: number, t: number) => {
      const a = top(x, 1.199),
        b = surface(x, 1, 0);
      return add(add(mul(a, 1 - t), mul(b, t)), [0, 0.004, 0.002 * t]);
    };
    shop.sheet(up, edge(x0, 0.68), edge(x1, 0.68), edge(x1, 1), edge(x0, 1));
    shop.sheet(
      front,
      edge(x0, 1),
      edge(x1, 1),
      [edge(x1, 1)[0], -0.071, edge(x1, 1)[2]],
      [edge(x0, 1)[0], -0.071, edge(x0, 1)[2]],
    );
    shop.sheet(
      up,
      ...([
        top(x0, -1.366),
        top(x1, -1.366),
        top(x1, bay ? w.back : -0.742),
        top(x0, bay ? w.back : -0.742),
      ].map((r) => add(r, [0, 0.004, 0])) as [Vec3, Vec3, Vec3, Vec3]),
    );
  });
  put(
    id + ".panels",
    "hatch",
    id,
    top(1.48, 0.442),
    "plate",
    (shop) => {
      const plate = (a: number, b: number, c: number, d: number) =>
        { shop.sheet(
          up,
          add(top(a, c), [0, 0.003, 0]),
          add(top(b, c), [0, 0.003, 0]),
          add(top(b, d), [0, 0.003, 0]),
          add(top(a, d), [0, 0.003, 0]),
        ); };
      plate(0.914, 1.713, -0.324, 0.274);
      plate(0.754, 1.214, 0.499, 1.122);
      plate(1.753, 1.862, -0.313, 1.112);
      for (let j = 0; j < 6; j++) plate(1.38 + j * 0.051, 1.408 + j * 0.051, 0.825, 1.083);
    },
    1,
  );
  put(
    id + ".line",
    "panel",
    id,
    top(1.1, 0.372),
    "iron",
    (shop) => {
      const seam = (x: number, z: number) => add(top(x, z), [0, 0.006, 0]);
      for (const z of [-0.404, 0.325, 1.166])
        shop.sheet(
          up,
          seam(0.676, z),
          seam(2.04, z),
          seam(2.04, z + 0.011),
          seam(0.676, z + 0.011),
        );
      for (const x of [0.733, 1.319, 1.743])
        shop.sheet(
          up,
          seam(x, -0.404),
          seam(x, 1.166),
          seam(x + 0.009, 1.166),
          seam(x + 0.009, -0.404),
        );
    },
    0,
  );
  put(id + ".root", "fairing", id, [side * 0.539, -0.231, 0.303], "plate", (shop) => {
    const end = (z: number) =>
      [
        [side * 0.338, -0.739, z],
        [side * 0.731, -0.186, z],
        [side * 0.737, -0.058, z],
        [side * 0.366, -0.317, z],
      ] as const;
    solid(shop, end(-1.367), end(1.344));
  });
}
/** @param f - Already clipped shoulder. @param put - Well and lip writer.
 * All braces end outside the full-size deckMount throat, not at an
 * assumed droid radius. No solid spans the opening above the floor. */
function service(f: Frames, put: Register) {
  const { lip, base } = f.well;
  put("socket", "socket", name(f.well.sign) + ".wing", base, "iron", (shop) =>
    { shop.box(add(base, [0, -0.053, 0]), [1.011, 0.106, 0.75]); },
  );
  for (const i of sides) {
    const id = "socket." + name(i);
    put(id, "socket", "socket", add(lip, [i * 0.465, 0, 0]), "plate", (shop) => {
      shop.box(add(base, [i * 0.465, 0.377, 0]), [0.06, 0.754, 0.748]);
      shop.box(add(base, [0, 0.377, i * 0.342]), [0.871, 0.754, 0.064]);
    });
    put(id + ".lip", "seal", id, lip, "rim", (shop) => {
      shop.box(add(lip, [i * 0.468, -0.021, 0]), [0.065, 0.042, 0.763]);
      shop.box(add(lip, [0, -0.021, i * 0.346]), [0.872, 0.042, 0.068]);
    });
    put(
      id + ".tab",
      "hatch",
      id,
      add(lip, [0, -0.129, i * 0.389]),
      "gold",
      (shop) => {
        for (const j of sides)
          shop.box(add(lip, [0.298 * j, -0.129, i * 0.386]), [0.122, 0.18, 0.031]);
      },
      1,
    );
  }
}
/** @param p - Fluting, pigment and radius controls. @param f - Symmetric bearings.
 * @param put - Delayed component sink. @param side - Reflection sign. @param d - Near sampling.
 * Axes stay horizontal. Neither the recessed intake nor the aft outlet
 * is covered by a generic cylinder cap. */
export function engine(p: P, f: Frames, put: Register, side: number, d: Detail) {
  const id = name(side) + ".pod",
    r = f.radius,
    centre: Vec3 = [side * f.hub, 0, 0];
  const point = (z: number) => add(centre, mul(front, z));
  const count = (s: Shop) => s.n(d.radial, 16, 8);
  put(id, "pod", name(side) + ".wing", centre, "hull", (shop) => {
    const tube = (z: number, q: number, a: number, b: number) =>
      { shop.tube(point(z), point(q), r * a, r * b, count(shop), false); };
    tube(-1.343, -0.758, 0.842, 1);
    tube(-0.758, 1.912, 1, 0.956);
    tube(1.912, 2.413, 0.956, 0.837);
    collar(shop, -1.343, centre, r * 0.842, r * 0.611, -1, count(shop));
  });
  put(id + ".intake", "intake", id, point(2.391), "plate", (shop) => {
    shop.tube(point(2.279), point(2.519), r * 0.921, r * 0.882, count(shop), false);
    collar(shop, 2.519, centre, r * 0.882, r * 0.739, 1, count(shop));
  });
  put(id + ".throat", "duct", id, point(2.438), "black", (shop) => {
    shop.tube(point(2.191), point(2.518), r * 0.741, r * 0.739, count(shop), false);
    shop.ring(point(2.202), across, up, r * 0.753, 0, count(shop));
  });
  if (p.vanes)
    put(id + ".grille", "grille", id, point(2.384), "iron", (shop) => {
      for (const i of sides)
        shop.tube(
          add(point(2.398), [-0.521 * r, -0.521 * r * i, 0]),
          add(point(2.398), [0.521 * r, 0.521 * r * i, 0]),
          r * 0.078,
          r * 0.078,
          shop.n(9, 7, 4),
        );
    });
  put(id + ".drive", "tube", id, point(-2.125), "rim", (shop) => {
    shop.tube(point(-1.294), point(-2.939), r * 0.765, r * 0.587, count(shop), false);
    shop.tube(point(-2.939), point(-3), r * 0.587, r * 0.59, count(shop), false);
    collar(shop, -3, centre, r * 0.59, r * 0.474, -1, count(shop));
  });
  put(id + ".lens", "exhaust", id + ".drive", point(-2.958), "glow", (shop) =>
    { shop.ring(point(-2.958), across, mul(up, -1), r * 0.483, 0, count(shop)); },
  );
  put(
    id + ".sleeves",
    "rib",
    id,
    centre,
    "plate",
    (shop) => {
      for (const z of [-1.106, 0.534, 1.391, 1.832])
        shop.tube(point(z), point(z + 0.104), r * 1.024, r * 1.011, shop.n(d.radial, 14, 8));
    },
    1,
  );
  put(id + ".stripe", "band", id, point(0.936), "red", (shop) => {
    shop.tube(point(0.842), point(1.049), r * 0.997, r * 0.996, count(shop), false);
  });
  put(
    id + ".flutes",
    "rib",
    id + ".drive",
    point(-2.114),
    "iron",
    (shop) => {
      for (let j = 0; j < p.ribs; j++) {
        const t = (tau * j) / p.ribs;
        const radial = (z: number, k: number) =>
          add(point(z), [r * k * Math.cos(t), r * k * Math.sin(t), 0]);
        shop.tube(
          radial(-1.49, 0.74),
          radial(-2.833, 0.601),
          0.026,
          0.019,
          shop.n(d.fine ? 7 : 5, 4, 4),
        );
      }
    },
    1,
  );
  put(
    id + ".clips",
    "hatch",
    id,
    point(1.209),
    "iron",
    (shop) => {
      for (let j = 0; j < (d.ultra ? 12 : 6); j++) {
        const t = (tau * j) / (d.ultra ? 12 : 6),
          off: Vec3 = [r * 0.976 * Math.cos(t), r * 0.976 * Math.sin(t), 0];
        shop.tube(add(point(1.174), off), add(point(1.311), off), 0.026, 0.026, 6);
      }
    },
    0,
  );
}
/** @param f - Final shoe poses after angular travel. @param put - Staged struts.
 * Rotation occurs in the unloaded phase. The three soles are coplanar only
 * at the deck endpoint; until then this is not a static landing surface. */
export function gear(f: Frames, put: Register) {
  for (const l of f.legs) {
    const { id, top, reach, at, shoe } = l;
    put(
      id + ".mount",
      "hinge",
      top[0] === 0 ? "keel" : name(top[0]) + ".wing",
      top,
      "plate",
      (shop) => {
        shop.box(add(top, [0, 0.108, 0]), [0.164, 0.335, 0.216]);
        shop.tube(
          add(top, [-0.155, 0, 0]),
          add(top, [0.155, 0, 0]),
          0.094,
          0.094,
          shop.n(16, 10, 6),
        );
      },
    );
    put(id, "leg", id + ".mount", top, "iron", (shop) =>
      { rollingTube(shop, across, top, at([0, -reach, 0]), 0.076, 0.055, shop.n(12, 8, 6)); },
    );
    put(
      id + ".cuff",
      "actuator",
      id,
      top,
      "rim",
      (shop) =>
        { rollingTube(
          shop,
          across,
          at([0, -reach * 0.12, 0]),
          at([0, -reach * 0.55, 0]),
          0.089,
          0.089,
          shop.n(16, 8, 6),
        ); },
      1,
    );
    put(id + ".shoe", "pad", id, shoe, "plate", (shop) =>
      { oriented(shop, shoe, [0.232, 0.096, 0.244], l.turn); },
    );
  }
}
