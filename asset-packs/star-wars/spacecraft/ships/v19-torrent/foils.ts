import type { Vec3 } from "@scenurgy/contracts";
import { across, add, front, mul, sub, tau, up } from "../../shared/sheet-metal";
import { sides, name, type Frames, type Register, type Shop, type Detail } from "./frames";
import { crest, rollingTube } from "./shapes";
import type { TorrentControls as P } from "./parameters";
type Section = readonly [span: number, aft: number, fore: number];
type Outline = readonly [Section, ...Section[]];
type Surface = (r: number, d: number, z: number) => Vec3;
/** @param run - Span in metres. @param rows - Root-to-tip stations, ordered.
 * @param at - Local orthonormal drawing frame. @param n - Outside normal.
 * @param depth - Half thickness. @returns A closed blade with a continuous
 * paint chart. Splitting paint at actual knuckles prevents floating markings
 * and chord distortion when a user edits sweep or length. */
function chart(run: number, rows: Outline, at: Surface, n: Vec3, depth: number) {
  const xy = (r: number, t: number, d: number) => {
    let a = rows[0];
    for (const b of rows.slice(1)) {
      if (r <= b[0]) {
        const h = (r - a[0]) / (b[0] - a[0]);
        return at(
          run * r,
          d,
          (1 - t) * (a[1] * (1 - h) + b[1] * h) + t * (a[2] * (1 - h) + b[2] * h),
        );
      }
      a = b;
    }
    return at(run * r, d, a[1] * (1 - t) + a[2] * t);
  };
  const patch = (
    shop: Shop,
    r0: number,
    r1: number,
    a: number,
    b: number,
    side = 1,
    bias = 0.002,
    c = a,
    d = b,
  ) => {
    const edge = (r: number, t: number, q: number) =>
      xy(r, t + ((q - t) * (r - r0)) / (r1 - r0), side * (depth + bias));
    let j = r0;
    for (const [end] of rows) {
      if (end <= j) continue;
      const k = Math.min(r1, end);
      shop.sheet(mul(n, side), edge(j, a, c), edge(j, b, d), edge(k, b, d), edge(k, a, c));
      if (k === r1) break;
      j = k;
    }
  };
  const skin = (shop: Shop) => {
    for (const side of sides) patch(shop, rows[0][0], 1, 0, 1, side, 0);
    let start = rows[0][0];
    for (const [end] of rows.slice(1)) {
      for (const t of [0, 1]) {
        const q = (r: number, side: number) => xy(r, t, depth * side);
        shop.sheet(
          sub(xy(start, t, 0), xy(start, 1 - t, 0)),
          q(start, -1),
          q(start, 1),
          q(end, 1),
          q(end, -1),
        );
      }
      start = end;
    }
    for (const r of [rows[0][0], 1]) {
      const c = (t: number, side: number) => xy(r, t, depth * side);
      shop.sheet(sub(xy(r, 0.5, 0), xy(0.5, 0.5, 0)), c(0, 1), c(0, -1), c(1, -1), c(1, 1));
    }
  };
  return { xy, patch, skin };
}
/** @param p - User drawing. @param f - Shared poses. @param side - Reflection sign.
 * @param put - Construction sink. @param detail - Observer budget. */
export function foil(p: P, f: Frames, side: number, put: Register, detail: Detail) {
  const { id, pivot, u, n, at } = f.blade(side);
  const t = p.chord / 100,
    s = p.sweep / 100,
    reach = p.reach / 100;
  const { xy, patch, skin } = chart(
    reach,
    [
      [0.05, -1.32, 1.68],
      [0.36, -1.31, 1.51],
      [0.68, s - 1.18 * t, s + 1.13 * t],
      [0.72, s - 1.17 * t, s + 1.21 * t],
      [1, s - 1.04 * t, s + 1.03 * t],
    ],
    at,
    n,
    0.061,
  );
  const c = xy(0.46, 0.5, 0),
    near = p.stripe / 100;
  put(id, "foil", name(side) + ".pod", pivot, "hull", skin);
  put(id + ".root", "band", id, c, "red", (shop) => {
    patch(shop, 0.052, near, 0.003, 0.925);
    patch(shop, near, near + 0.075, 0.003, 0.925, 1, 0.002, 0.003, 0.523);
    patch(shop, 0.052, 1, 0, 0.047, -1);
    patch(shop, 0.868, 1, 0.047, 1, -1);
  });
  put(id + ".flange", "hub", id, xy(0.078, 0.5, 0), "plate", (shop) => {
    const a = f.radius * 0.88,
      b = f.radius + 0.079;
    rollingTube(shop, u, at(0, 0, -0.61), at(0, 0, 0.1), b, b, shop.n(detail.radial, 14, 8), false);
    for (const z of [-0.61, 0.1])
      shop.ring(
        at(0, 0, z),
        u,
        mul(n, (z > 0 ? 1 : -1) * side),
        b,
        a,
        shop.n(detail.radial, 14, 8),
      );
    patch(shop, 0.061, 0.135, 0.217, 0.514, 1, 0.012, 0.252, 0.447);
  });
  put(
    id + ".brace",
    "hinge",
    id,
    xy(0.092, 0.39, 0),
    "iron",
    (shop) => {
      for (const z of [-0.51, -0.031])
        rollingTube(
          shop,
          front,
          at(f.radius, -0.015, z),
          at(f.radius + 0.301, 0.042, z),
          0.076,
          0.043,
          shop.n(10, 7, 5),
        );
    },
    1,
  );
  if (p.bars)
    put(
      id + ".bars",
      "band",
      id,
      c,
      "red",
      (shop) => {
        for (let j = 0; j < p.bars; j++) {
          const a = near + 0.081 + j * 0.021;
          patch(shop, a, a + 0.011, 0.007, 0.205);
        }
      },
      1,
    );
  put(
    id + ".repair",
    "panel",
    id,
    c,
    "plate",
    (shop) => {
      patch(shop, near + 0.096, 0.78, 0.27, 0.72, 1, 0.003, 0.135, 0.496);
      patch(shop, 0.835, 0.889, 0.71, 0.956);
      patch(shop, 0.229, 0.33, 0.315, 0.765, -1);
    },
    1,
  );
  put(
    id + ".seams",
    "panel",
    id,
    c,
    "rim",
    (shop) => {
      for (const face of sides) {
        for (const r of [0.151, near, 0.521, 0.682, 0.823, 0.981])
          patch(shop, r, r + 0.0021, 0.02, 0.988, face, 0.004);
        for (const t of [0.071, 0.228, 0.767, 0.94])
          patch(shop, 0.127, 0.98, t, t + 0.004, face, 0.0045);
      }
    },
    1,
  );
  put(
    id + ".insets",
    "hatch",
    id,
    c,
    "gold",
    (shop) => {
      patch(shop, 0.12, 0.154, 0.771, 0.924, 1, 0.006);
      if (detail.fine) {
        for (let j = 0; j < 6; j++) {
          const t = 0.342 + j * 0.031;
          patch(shop, 0.745, 0.758, t, t + 0.012, 1, 0.006);
        }
      }
    },
    0,
  );
  put(
    id + ".stencils",
    "panel",
    id,
    c,
    "iron",
    (shop) => {
      const hash = (j: number) => ((p.detailSeed + 317 * (side + 1) + j * 913) % 1021) / 1021;
      for (let j = 0; j < (detail.ultra ? 13 : detail.fine ? 8 : 3); j++) {
        const r = 0.14 + 0.69 * hash(j),
          t = 0.079 + 0.777 * hash(j * 3 + 37);
        patch(shop, r, r + 0.005, t, t + 0.043, 1, 0.007);
      }
      for (const t of [0.083, 0.863])
        for (let j = 0; j < 5; j++)
          patch(shop, 0.183 + j * 0.013, 0.19 + j * 0.013, t, t + 0.053, -1, 0.006);
    },
    0,
  );
  if (p.insignia && side < 0)
    put(
      id + ".insignia",
      "emblem",
      id,
      xy(0.57, 0.51, 0.07),
      "black",
      (shop) => { crest(shop, xy(0.57, 0.51, 0.072), u, mul(front, -side), 0.414 * t, detail.fine); },
      1,
    );
  if (!p.tips) return;
  const pod = (z: number) => at(reach - 0.386, 0.171, z + s);
  put(id + ".trim", "pylon", id, pod(-0.1), "plate", (shop) => {
    rollingTube(shop, u, pod(-1.19), pod(0.753), 0.19, 0.232, shop.n(detail.radial / 2, 10, 6));
    rollingTube(shop, u, pod(0.75), pod(0.92), 0.204, 0.155, shop.n(14, 9, 6));
  });
  put(id + ".tip", "extension", id + ".trim", pod(1.58), "iron", (shop) => {
    rollingTube(shop, u, pod(0.885), pod(2.35), 0.067, 0.038, shop.n(12, 8, 6));
    rollingTube(shop, u, pod(2.24), pod(2.51), 0.078, 0.031, shop.n(12, 8, 6));
  });
  put(
    id + ".sleeve",
    "rib",
    id + ".trim",
    pod(0),
    "rim",
    (shop) => {
      for (const z of [-0.93, -0.73, 0.37, 0.512])
        rollingTube(shop, u, pod(z), pod(z + 0.055), 0.239, 0.239, shop.n(16, 8, 6));
      for (let j = 0; j < (detail.fine ? 7 : 4); j++) {
        const a = (tau * j) / (detail.fine ? 7 : 4),
          d = add(mul(u, 0.21 * Math.cos(a)), mul(n, 0.21 * Math.sin(a)));
        rollingTube(shop, u, add(pod(-0.92), d), add(pod(0.385), d), 0.022, 0.022, 6);
      }
    },
    0,
  );
}
/** @param p - Scaled reach. @param f - Staged pitch. @param put - Owner sink.
 * The stepped rear chord leaves a neck for the shaft. Its chord axis rotates
 * with the plate, including the lateral circular accent and annular trim. */
export function stabilizer(p: P, f: Frames, put: Register) {
  const { pivot, turn, at } = f.tail,
    run = p.tail / 100;
  const frame = (r: number, d: number, z: number) => at([d, -r, z]);
  const { skin, patch, xy } = chart(
    run,
    [
      [0.016, -0.119, 0.107],
      [0.286, -0.44, 0.197],
      [0.347, -1.012, 0.215],
      [0.69, -1.184, 0.196],
      [0.747, -1.12, 0.129],
      [1, -0.82, 0.05],
    ],
    frame,
    across,
    0.055,
  );
  put("tail", "keel", "keel", pivot, "hull", skin);
  put("tail.hinge", "hinge", "tail", pivot, "iron", (shop) =>
    { rollingTube(
      shop,
      turn(up),
      at([-0.164, 0, 0]),
      at([0.164, 0, 0]),
      0.131,
      0.131,
      shop.n(20, 12, 6),
    ); },
  );
  put("tail.rake", "band", "tail", xy(0.843, 0.24, 0), "red", (shop) => {
    for (const side of sides) {
      patch(shop, 0.025, 0.935, 0.001, 0.123, side);
      patch(shop, 0.935, 1, 0.001, 1, side);
      patch(shop, 0.706, 0.935, 0.768, 0.998, side, 0.002, 0.874, 0.998);
    }
  });
  put(
    "tail.seams",
    "panel",
    "tail",
    xy(0.42, 0.5, 0),
    "rim",
    (shop) => {
      for (const side of sides) {
        for (const r of [0.13, 0.301, 0.41, 0.594, 0.857])
          patch(shop, r, r + 0.003, 0.055, 0.982, side, 0.004);
        patch(shop, 0.044, 0.94, 0.22, 0.226, side, 0.004);
      }
    },
    1,
  );
  const hub = (z: number) => frame(run * 0.697, 0, z);
  put("tail.hub", "hub", "tail", hub(-0.385), "plate", (shop) => {
    rollingTube(shop, across, hub(-1.242), hub(0.235), 0.267, 0.25, shop.n(28, 16, 8));
    rollingTube(shop, across, hub(0.23), hub(0.304), 0.249, 0.207, shop.n(28, 16, 8));
  });
  put("tail.lens", "emitter", "tail.hub", hub(0.311), "black", (shop) =>
    { shop.ring(hub(0.31), across, turn(up), 0.185, 0, shop.n(24, 12, 6)); },
  );
  put(
    "tail.cuffs",
    "rib",
    "tail.hub",
    hub(-0.4),
    "red",
    (shop) => {
      for (const z of [-1.13, -0.235])
        rollingTube(shop, across, hub(z), hub(z + 0.094), 0.273, 0.273, shop.n(20, 10, 6));
    },
    1,
  );
  if (p.insignia)
    put(
      "tail.crest",
      "emblem",
      "tail",
      xy(0.839, 0.511, 0.06),
      "black",
      (shop) => {
        for (const side of sides)
          crest(
            shop,
            xy(0.839, 0.511, 0.062 * side),
            turn(front),
            turn(mul(up, -side)),
            0.167,
            false,
          );
      },
      1,
    );
}
