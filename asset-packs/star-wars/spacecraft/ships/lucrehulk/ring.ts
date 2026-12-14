import { dress, servicePatches, type Patch } from "../../shared/service-surface";
import { up, mul, add } from "../../shared/sheet-metal";
import { crown, section, hangar } from "./hangar";
import type { LucrehulkControls as P } from "./parameters";
import {
  at,
  block,
  grain,
  mix,
  radial,
  tangent,
  lerp,
  receiver,
  sides,
  type Frame,
  type Put,
  type Stock,
} from "./drawing";

/** @param p - Ring section. @param f - Carrier datum. @param put - Part sink.
 * Both halves share the ±X beam stations and the exact crown used by each
 * hangar end plate. No terminal section is hidden by a flat closing disk. */
export function ringShip(p: P, f: Frame, put: Put) {
  const rs = section(p, f),
    origin = [0, 0, 0] as const;
  const each = (s: Stock, draw: (a: number, b: number) => void) => {
    const n = s.n(33, 18, 10);
    for (const sign of sides)
      for (const [u, v] of [
        [f.a, Math.PI / 2],
        [Math.PI / 2, Math.PI],
      ] as const) {
        for (let i = 0; i < n; i++) draw(sign * mix(u, v, i / n), sign * mix(u, v, (i + 1) / n));
      }
  };
  put("carrier", "body", undefined, origin, "shell", (s) => {
    each(s, (a, b) => {
      for (const sign of sides) {
        for (const [l, r] of [
          [rs[0], rs[1]],
          [rs[1], rs[3]],
          [rs[3], rs[5]],
          [rs[5], rs[6]],
        ] as const) {
          // Jamb stations needed by the end caps lie on a single slope; omit
          // them from the crown sweep rather than repeating collinear points.
          const y = crown(p, f, l) * sign,
            h = crown(p, f, r) * sign;
          const n = (theta: number) =>
            add(mul(up, (r - l) * sign), mul(radial(theta), Math.abs(y) - Math.abs(h)));
          const A = at(a, l, y),
            D = at(a, r, h);
          s.sheet(n(a), A, at(b, l, y), at(b, r, h), D, (v) => n(v === A || v === D ? a : b));
        }
        s.sheet(
          radial(a),
          at(a, 500, sign * 13),
          at(b, 500, sign * 13),
          at(b, 500, 17 * sign),
          at(a, 500, 17 * sign),
        );
        s.sheet(
          mul(up, -sign),
          at(a, 491, sign * 13),
          at(a, 500, sign * 13),
          at(b, 500, sign * 13),
          at(b, 491, sign * 13),
        );
      }
    });
  });
  put("trench", "liner", "carrier", origin, "recess", (s) => {
    each(s, (a, b) => {
      s.sheet(radial(a), at(a, 491, -13), at(a, 491, 13), at(b, 491, 13), at(b, 491, -13), (v) => [
        v[0],
        0,
        v[2],
      ]);
    });
  });
  put("wall", "liner", "carrier", origin, "graphite", (s) => {
    each(s, (a, b) => {
      const h = f.h * 0.77;
      s.sheet(
        mul(radial(a), -1),
        at(a, p.inner, -h),
        at(a, p.inner, h),
        at(b, p.inner, h),
        at(b, p.inner, -h),
        (v) => [-v[0], 0, -v[2]],
      );
    });
  });
  for (const sign of sides) {
    hangar(p, f, put, sign);
    armour(p, f, put, sign);
    gallery(p, f, put, sign);
  }
}
/** @param p - Exterior controls. @param f - Carrier profile. @param put - Part sink.
 * @param side - Angular direction. Distinguish broad enamel replacements,
 * machined joints and the narrow angular stations of the fleet markings. */
function armour(p: P, f: Frame, put: Put, side: number) {
  const prefix = side < 0 ? "port." : "starboard.",
    stop = Math.PI - 0.272;
  const pos = (u: number, v: number, h: number, sign = 1) => {
    const r = p.inner + f.span * v;
    return at(side * u, r, (crown(p, f, r) + h) * sign);
  };
  // The hull chords lie beneath the analytic arc. A shallow plate offset
  // compensates for the remaining sagitta where a chart spans a few degrees.
  const plate = (s: Stock, u: number, d: number, v: number, w: number, h: number, sign = 1) => {
    s.sheet(
      mul(up, sign),
      pos(u, v, h, sign),
      pos(u + d, v, h, sign),
      pos(u + d, w, h, sign),
      pos(u, w, h, sign),
    );
  };
  for (let i = 0; i < 27; i++) {
    const start = mix(f.a, stop, i / 27),
      span = (stop - f.a) / 27;
    const id = prefix + "plate" + String(i),
      seed = p.detailSeed + (side > 0 ? 123 : 0);
    const sample = (k: number) => grain(seed, 137 * i + k);
    const centre = pos(start, 0.63, 0);
    put(
      id,
      "groove",
      "carrier",
      centre,
      "rim",
      (s) => {
        // Lay the joints across each facet separately so they never sink into
        // the crease between two armour slopes. Keep the underside less busy.
        for (const sign of sides)
          for (const [v, w] of [
            [0, 0.15],
            [0.15, 0.51],
            [0.51, 0.91],
            [0.91, 0.99],
          ] as const)
            plate(s, start, 0.0024, v, w, 0.61, sign);
        for (const v of [0.13, 0.178, 0.453, 0.58, 0.879])
          plate(s, start, span, v, v + 0.004, 0.62);
      },
      1,
    );
    if (sample(100) * 100 < p.repairs)
      put(
        id + ".panel",
        "patch",
        id,
        centre,
        "plate",
        (s) => {
          for (let k = 0; k < 12; k++) {
            const v = [0.183, 0.271, 0.351, 0.441, 0.55, 0.784][k % 6] ?? 0.183;
            const x = start + span * (Math.floor(k / 6) * 0.45 + 0.04 + sample(k) * 0.21);
            plate(
              s,
              x,
              span * (0.12 + sample(k + 12) * 0.2),
              v,
              v + sample(24 + k) * 0.045 + 0.02,
              0.83,
            );
          }
          if (i % 2 === 0) plate(s, start + 0.004, span * 0.57, 0.56, 0.71, 0.75, -1);
        },
        0,
      );
    put(
      id + ".latches",
      "cabinet",
      id,
      centre,
      "graphite",
      (s) => {
        for (const [j, v] of [0.206, 0.288, 0.37, 0.46, 0.57, 0.804, 0.872].entries()) {
          const x = start + span * (0.04 + sample(40 + j) * 0.63);
          plate(s, x, 0.004 + sample(52 + j) * 0.014, v, v + 0.011, 1.18);
        }
      },
      0,
    );
  }
  if (p.beltPaint > 0) {
    const k = prefix + "belt";
    put(k, "band", "carrier", pos(f.a, 0.7, 0), "band", (s) => {
      const n = s.n(49, 28, 17);
      for (let i = 0; i < n; i++) {
        const x = mix(f.a + 0.012, stop, i / n);
        for (const sign of sides)
          plate(s, x, (stop - f.a - 0.012) / n, 0.633, 0.756, s.n(1.42, 2.1, 4.6), sign);
        plate(s, x, (stop - f.a - 0.012) / n, 0.096, 0.124, s.n(1.19, 1.84, 3.5));
      }
    });
    for (let i = 0; i < p.rays; i++) {
      const x = mix(f.a, stop, (i + 0.58) / p.rays);
      put(k + ".bar" + String(i), "bar", k, pos(x, 0.756, 0), "band", (s) => {
        for (const sign of sides) {
          const h = s.n(1.42, 2.1, 4.6);
          plate(s, x, 0.043, 0.756, 0.91, h, sign);
          plate(s, x, 0.043, 0.91, 0.985, h, sign);
          plate(s, x + 0.053, 0.009, 0.756, 0.887, h, sign);
        }
      });
    }
  }
  if (p.insignia)
    put(prefix + "badge", "badge", "carrier", pos(f.a + 0.199, 0.69, 2), "badge", (s) => {
      // A deliberate gap separates the six wedges of the enamel insignia.
      const vertex = (t: number, scale: number) =>
        pos(
          f.a + 0.199 + 0.039 * scale * Math.cos(t),
          0.698 + 0.067 * scale * Math.sin(t),
          s.n(1.93, 2.81, 5.2),
        );
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3,
          b = ((i + 1) * Math.PI) / 3;
        s.sheet(
          up,
          vertex(a + 0.04, 0.44),
          vertex(a + 0.024, 1),
          vertex(b - 0.024, 1),
          vertex(b - 0.04, 0.44),
        );
      }
    });
  for (let i = 0; i < p.dishes; i++) {
    const u = mix(f.a + 0.29, stop - 0.02, (i + 0.46) / p.dishes),
      c = pos(u, 0.82, 15);
    receiver(put, "carrier", prefix + "dish" + String(i), c, u * side, 12);
  }
}

/** Independent material slots collapse into the ship's existing draw batches.
 * A row of light lenses is pickable, not fifty separate meshes or painted
 * highlights. The pigments on the adjacent alloys are never emissive. */
const channels = {
  plate: ["cabinet", "rim"],
  under: ["cabinet", "deck"],
  trim: ["rail", "nickel"],
  slot: ["groove", "recess"],
  lamp: ["window", "cyan"],
  signal: ["window", "warm"],
} as const;

/** @param p - Sector count and layout seed. @param f - Rim section.
 * @param put - Semantic sink. @param side - Port or starboard.
 * A common strip profile fits the tall inner liner and the low outer rim.
 * Unlike opening a box on every spacing tick, a new support is scheduled
 * after a varying span of three to six exterior bays. There are no posts
 * inside. Both charts stop at the end plate; the hangar remains clear.
 */
function gallery(p: P, f: Frame, put: Put, side: number) {
  const count = p.galleryCount;
  const seed = p.detailSeed ^ (side < 0 ? 0x15ed : 0x203f);
  const span = (Math.PI - f.a) / count;
  const boundary = (j: number) =>
    side * (f.a + span * (j + (j === 0 || j === count ? 0 : 0.36 * grain(seed, j) - 0.18)));
  let support = 1 + Math.floor(grain(seed, 125) * 3);
  for (let i = 0; i < count; i++) {
    const first = boundary(i),
      last = boundary(i + 1),
      bearing = (first + last) / 2;
    const part = (side < 0 ? "port." : "starboard.") + "sector" + String(i);
    const post = i === support;
    if (post) {
      support += 3 + Math.floor(4 * grain(seed, 231 + i));
      const c = at(first, 495.4, 0);
      put(
        part + ".post",
        "rib",
        "trench",
        c,
        "rim",
        (s) => {
          block(s, c, [2.7, 26, 8.8], first);
        },
        1,
      );
    }
    for (const outer of [false, true]) {
      const radius = outer ? 491 : p.inner,
        sign = outer ? 1 : -1;
      const half = outer ? 12.9 : f.h * 0.76;
      const root = outer ? "trench" : "wall";
      const name = outer ? part + ".rim" : part;
      const centre = at(bearing, radius, 0);
      const outward = mul(radial(bearing), sign),
        along = mul(tangent(bearing), side);
      // Project a whole cluster on a single chord. All layers are parallel,
      // including the lamps, at any sector width: no coplanar shimmer or
      // crossing through the parent lid. On the convex face the chord
      // needs one sagitta of headroom. On the inside allow for the coarser
      // liner at Medium. The return feet tuck into the substrate.
      const sagitta = radius * (1 / Math.cos((last - first) / 2) - 1);
      const project = (u: number, v: number, lift: number) => {
        const shift =
          lift === 0
            ? -(outer ? 0.6 : sagitta + 0.4)
            : (outer ? sagitta + 0.1 : 0.34) + lift * (outer ? 3.1 : 3.3);
        const y = (2 * v - 1) * half;
        const r = radius + sign * shift;
        return lerp(at(first, r, y), at(last, r, y), u);
      };
      const rows = outer ? 2 : 5;
      const byStock = new Map<Patch["stock"], Patch[]>();
      const key = seed ^ Math.imul(i + 1, 7193) ^ (outer ? 41177 : 1345);
      for (const p1 of servicePatches(key, 0, 1, rows, 0.4 + 0.006 * p.repairs)) {
        const list = byStock.get(p1.stock);
        if (list) list.push(p1);
        else byStock.set(p1.stock, [p1]);
      }
      for (const [stock, parts] of byStock) {
        const [role, finish] = channels[stock];
        const through = parts.some((p1) => p1.through === 1) ? 1 : 0;
        put(
          name + "." + stock,
          role,
          root,
          centre,
          finish,
          (s) => {
            for (const piece of parts)
              dress(piece, s.level, project, outward, along, (n, A, B, C, D) => {
                s.sheet(n, A, B, C, D);
              });
          },
          through,
        );
      }
    }
  }
}
