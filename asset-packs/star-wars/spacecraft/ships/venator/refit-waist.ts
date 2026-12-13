import type { Vec3 } from "@scenurgy/contracts";
import { aft, bow, down, out, up } from "../cruiser/mesh";
import { section, type Frame } from "./loft";
import { venatorDatums, venatorSockets, waistBack } from "./mounts";
import type { RefitSkin } from "./refit-skin";
import { sample, type Paint } from "./skin";
import { stripedFin } from "./ventral";
import { plateWing } from "./wings";

const [cx, floor, centre] = venatorDatums.aft;
const { depth, clearWidth, clearHeight } = venatorSockets.aft;
const x = cx + depth / 2,
  half = clearWidth / 2,
  head = floor + clearHeight,
  left = centre - half,
  right = centre + half;
// The ledges occupy the outer 27% of the wing edge above and below the
// trench. Both are made by plateWing, not superimposed on the service runs.
const lip = 0.73;
const sides = [-1, 1] as const;

/** @param m - One reflected or positive sponson writer.
 * @param start - Aft station in drawing metres. @param stop - Fore station.
 * @param seed - Addressable variation key. The same small kit fits both
 * short straight cheeks and both swept walls around the flight entrance.
 * A cassette is dimensioned along the sloping wall, not the Z projection.
 */
function services(m: RefitSkin, start: number, stop: number, seed: number) {
  const a = section(start),
    b = section(stop);
  const span = stop - start,
    sweep = b[2] - a[2];
  const axis: Vec3 = [span, 0, -sweep];
  const count = Math.ceil(Math.hypot(span, sweep) / 29);
  // The 4 m inset returns to the two ledges. Relief is measured outboard
  // from that bed, always less than four. Interpolate endpoint heights too:
  // the sponsons narrow above and below as they sweep away from the socket.
  const at = (u: number, v: number, rise: number): Vec3 => [
    a[2] + sweep * u - 4 + rise,
    (a[4] + (b[4] - a[4]) * u) * lip * v,
    start + u * span,
  ];
  m.face("trench", axis, at(0, -1, 0), at(1, -1, 0), at(1, 1, 0), at(0, 1, 0));
  if (m.level === 2) return;
  for (let i = 0; i < count; i++) {
    // Normalized spans [0,1] and signed heights [-1,1] keep neighbouring
    // cassettes disjoint. The centre equipment sits between two trunk runs.
    const p = (u: number, v: number, rise: number) => at((i + u) / count, v, rise);
    const plate = (
      paint: Paint,
      l: number,
      r: number,
      lo: number,
      hi: number,
      rise: number,
      depth = 0,
    ) => {
      const corner = (u: number, v: number) => p(u, v, rise);
      const A = corner(l, lo),
        B = corner(r, lo),
        C = corner(r, hi),
        D = corner(l, hi);
      m.face(paint, axis, A, B, C, D);
      if (!depth || m.level !== 0) return;
      // Four returns, no hidden rear or six-sided box for a graphic seam.
      // Reverse fore/aft normals when traversing a rectangular housing.
      const e = p(l, lo, rise - depth),
        f = p(r, lo, rise - depth),
        g = p(r, hi, rise - depth),
        h = p(l, hi, rise - depth);
      m.face(paint, down, e, f, B, A);
      m.face(paint, up, h, g, C, D);
      m.face(paint, aft, e, h, D, A);
      m.face(paint, bow, f, g, C, B);
    };
    const key = i + 79 * start;
    const inset = sample(seed, key) < 0.5;
    const height = inset ? 1.25 : 2.05;
    const face = inset ? "steel" : "slate";
    plate(face, 0.018, 0.71, -0.49, 0.49, height, height);
    plate("ash", 0.74, 0.975, -0.54, 0.54, 2.45, 2.45);
    const lamps = sample(seed, key + 47) < 0.5 ? 1 : -1;
    for (const s of sides) {
      const y = s * 0.76;
      // Lower trunk and upper duct span the cassette. Thin seams and
      // separate optical strips use the same material batches as the wing.
      plate(s === lamps ? "slate" : "steel", 0.01, 0.99, y - 0.164, y + 0.164, 1.45, 1.45);
      if (s === lamps) {
        plate("carbon", 0.05, 0.53, y - 0.094, y + 0.094, 1.54);
        for (let j = 0; j < 3; j++) {
          const u = 0.074 + 0.15 * j;
          plate("window", u, u + 0.118, y - 0.033, y + 0.033, 1.62);
        }
      }
      if (m.level !== 0) continue;
      plate("ash", 0.58, 0.65, y - 0.185, y + 0.185, 1.9, 1.9);
      plate("steel", 0.68, 0.95, y - 0.085, y + 0.085, 1.62);
      plate("dusk", 0.7, 0.93, y + 0.01, y + 0.044, 1.72);
    }
    if (m.level !== 0 || sample(seed, key + 19) * 100 >= m.params.panelDensity) continue;
    // A seam in a cross-brace is two thin inlays rather than a modelled
    // lattice. Keep narrow slots offset from the tops of their parent caps.
    for (const s of sides) {
      const u = 0.86 + s * 0.057;
      plate("steel", u - 0.034, u + 0.034, -0.44, 0.44, 2.52);
      plate("dusk", u - 0.019, u + 0.019, -0.35, 0.37, 2.68);
      plate("window", u - 0.017, u + 0.017, -0.38, -0.27, 2.8);
    }
    // Alternate service lids along the run rather than independently tossing
    // a coin: even a short succession should have some structural rhythm.
    if ((i + Math.floor(sample(seed, start) * 2)) % 2 === 0) {
      for (const l of [0.052, 0.38]) {
        plate("ash", l, l + 0.29, -0.41, 0.41, height + 0.3, 0.3);
        for (const s of sides)
          m.face(
            "steel",
            axis,
            p(l, 0.38 * s, height + 0.36),
            p(l + 0.02, 0.38 * s, height + 0.36),
            p(l + 0.29, -0.38 * s, height + 0.36),
            p(l + 0.27, -0.38 * s, height + 0.36),
          );
        plate("slate", l + 0.092, l + 0.192, -0.126, 0.126, height + 0.45);
      }
    } else {
      // Louvred plate beside a raised inset access lid.
      plate("carbon", 0.045, 0.31, -0.4, 0.4, height + 0.07);
      for (let j = 0; j < 6; j++) {
        const y = -0.34 + j * 0.125;
        plate("slate", 0.058, 0.3, y, y + 0.074, height + 0.15);
      }
      plate("dusk", 0.352, 0.661, -0.39, 0.38, height + 0.6, 0.6);
      plate("slate", 0.379, 0.634, -0.31, 0.28, height + 0.68);
      for (const s of sides)
        plate("window", 0.535, 0.61, s * 0.11 - 0.027, s * 0.11 + 0.027, height + 0.75);
    }
  }
}

/** @param m - Selected wing. @param fitted - Only the actual starboard room
 * owns the return past the seal. Otherwise draw a shallow, open-ended reveal
 * with a real deck, overhead and rear service wall; never a flat split grille.
 */
function apron(m: RefitSkin, fitted: boolean) {
  if (fitted) return;
  m.tile("steel", floor, waistBack, x, left, right, up);
  m.tile("trench", head, waistBack, x, left, right, down);
  m.face(
    "carbon",
    out,
    [waistBack, floor, left],
    [waistBack, floor, right],
    [waistBack, head, right],
    [waistBack, head, left],
  );
  for (const s of sides) {
    const z = centre + s * half,
      inward = s < 0 ? bow : aft;
    const wall = (paint: Paint, a: number, b: number, y: number, t: number, d: number) => {
      const v = z - s * d;
      m.face(paint, inward, [a, y, v], [b, y, v], [b, t, v], [a, t, v]);
    };
    wall("trench", waistBack, x, floor, head, 0);
    if (m.level === 2) continue;
    const lane = centre + s * half * 0.69;
    m.tile("ash", floor + 0.04, waistBack, x - 0.2, lane - 0.13, lane + 0.13, up);
    // Repeated guides recede into the opening; there is no centre support.
    for (let i = 0; i < 4; i++) {
      const a = x - 4.3 - 5 * i;
      wall("steel", a, a + 2.7, floor, head, 0.09);
      wall("window", a + 1, a + 1.57, floor + 1.7, head - 1.7, 0.16);
      if (s === 1)
        m.tile("window", head - 0.1, a, a + 0.45, centre - half * 0.8, centre + half * 0.8, down);
      m.tile("window", floor + 0.1, a, a + 0.8, lane - 0.5, lane + 0.5, up);
    }
    // A pair of recessed end-wall service docks gives the exterior-only
    // reveal readable depth without drawing the optional full interior.
    const rear = (paint: Paint, a: number, b: number, y: number, t: number, d: number) => {
      const u = waistBack + d,
        v = centre + s * a,
        w = centre + s * b;
      m.face(paint, out, [u, y, v], [u, y, w], [u, t, w], [u, t, v]);
    };
    rear("trench", 1, half - 1, floor + 0.25, head - 1.2, 0.1);
    rear("steel", 2, half - 2, head - 2, head - 0.8, 0.24);
    for (let j = 0; j < 3; j++) {
      const lo = 3 + j * 6.4;
      rear("carbon", lo, lo + 5.5, floor + 0.6, head - 3.1, 0.2);
      rear("window", lo + 0.45, lo + 4.6, head - 2.75, head - 2.55, 0.34);
      if (m.level === 0) rear("steel", lo + 0.18, lo + 0.66, floor + 0.8, head - 3.1, 0.33);
    }
  }
}

/** @param m - Reflected drawing writer. @param fitted - The real room
 * contributes clipped corner stock only when mounted. The inner octagon
 * matches its default 18% rake; every successive ring expands outwards.
 */
function collar(m: RefitSkin, fitted: boolean) {
  const cut = clearHeight * 0.18;
  const contour = (rise: number, extension: number) => {
    const w = half + extension,
      t = head + extension,
      b = floor - extension;
    const pt = (z: number, y: number): Vec3 => [x + rise, y, centre + z];
    return [
      pt(-w + cut, b),
      pt(w - cut, b),
      pt(w, b + cut),
      pt(w, t - cut),
      pt(w - cut, t),
      pt(-w + cut, t),
      pt(-w, t - cut),
      pt(-w, b + cut),
    ] as const;
  };
  // The outer edge stays inside the 10.22 m ledges even on the diagonal.
  const inner = contour(0, 0);
  const ring = (paint: Paint, base: typeof inner, cap: typeof inner) => {
    for (const [i, v] of base.entries()) {
      const j = (i + 1) % 8;
      m.face(paint, out, v, base[j] ?? base[0], cap[j] ?? cap[0], cap[i] ?? cap[0]);
    }
  };
  if (!fitted) {
    for (const s of sides)
      for (const t of sides) {
        const z = centre + s * half,
          y = t > 0 ? head : floor;
        m.face("steel", out, [x, y, z], [x, y - t * cut, z], [x, y, z - s * cut]);
      }
  }
  // Rise and width both increase along the inside return: the direction
  // toward the viewer is always positive X. The outslope closes the bezel.
  const high = contour(2.4, 0.54);
  ring("steel", inner, high);
  const edge = contour(2.4, 0.99);
  ring("ash", high, edge);
  ring("slate", edge, contour(0, 1.2));
}

/** @param m - Refit hull writer. @param seed - Stable panel addresses.
 * @param side - Mirror indicator supplied by the assembly job. The reflected
 * wing carries the same opening, not a second instance of the occupied room.
 */
export function refitWing(m: RefitSkin, seed: number, side: number) {
  const port = side < 0,
    owner = port ? "portWing" : "starboardWing";
  const fitted = !port && m.fitted;
  const bank = (a: number, b: number) => {
    m.use(port ? "portServiceBank" : "starboardServiceBank");
    services(m, a, b, seed);
    m.use(owner);
  };
  const waist = () => {
    m.use(port ? "portWaistFrame" : "waistFrame");
    const panel = (paint: Paint, a: number, b: number, y: number, t: number, rise: number) => {
      m.face(paint, out, [x + rise, y, a], [x + rise, y, b], [x + rise, t, b], [x + rise, t, a]);
    };
    const rail = lip * section(centre)[4],
      clearance = 2.7;
    panel("steel", left, right, -rail, floor, 0);
    panel("steel", left, right, head, rail, 0);
    panel("steel", left - clearance, left, -rail, rail, 0);
    panel("steel", right, right + clearance, -rail, rail, 0);
    apron(m, fitted);
    collar(m, fitted);
    m.use(port ? "portGuides" : "starboardGuides");
    for (const s of sides) {
      const z = centre + s * (half + 1.93);
      if (m.level === 0) m.box("slate", [x, floor, z - 0.56], [x + 1.95, head, z + 0.56]);
      else panel("slate", z - 0.56, z + 0.56, floor, head, 1.95);
      for (const j of [-1, 0, 1])
        panel("window", z - 0.25, z + 0.25, j * 5.1 - 2.3, j * 5.1 + 2.3, 2.05);
    }
    bank(-157, left - clearance);
    bank(right + clearance, -81);
  };
  // Only the two swept neighbours share the exposed service trench. The
  // remaining runs retain their cheaper fleet-scale ribbing and markings.
  const shoulder = (a: Frame, b: Frame) => {
    if (b[0] !== -157 && a[0] !== -81) return false;
    bank(a[0], b[0]);
    return true;
  };
  plateWing(m, seed, waist, (z) => stripedFin(m, z), shoulder);
}
