import { dress, servicePatches } from "../../shared/service-surface";
import type { Vec3 } from "@scenurgy/contracts";
import { aft, bow, down, out, up } from "../cruiser/mesh";
import { section, trim, type Frame } from "./loft";
import { mountedAft, venatorSockets, waistBack, waistCentreY } from "./mounts";
import type { RefitSkin } from "./refit-skin";
import { type Paint } from "./skin";
import { stripedFin } from "./ventral";
import { shoulderRow } from "./refit-shoulder";
import { dorsalFrame, waistRise } from "./refit-profile";
import { plateWing } from "./wings";

const [cx, floor, centre] = mountedAft;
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
 * @param start - Aft station. @param stop - Fore station.
 * @param seed - Stable variation key for this half of the ship.
 * @param tier - Full wall (0), lintel (+1), or sill (-1) around the centred collar.
 * Continue a recessed service strip around every change of sweep. The bed
 * terminates exactly on the original rolled lip, including the narrow bow.
 * The hangar guards have a shorter run and need a thicker frame return.
 */
function services(m: RefitSkin, start: number, stop: number, seed: number, tier: -1 | 0 | 1 = 0) {
  const a = section(start),
    b = section(stop);
  const span = stop - start,
    sweep = b[2] - a[2];
  const axis: Vec3 = [span, 0, -sweep];
  const run: Vec3 = [sweep, 0, span];
  const inset = (f: Frame) => Math.min(4, trim(f) * 0.53);
  const aftDepth = inset(a),
    foreDepth = inset(b);
  const cheek = tier === 0 && a[2] === 119 && b[2] === 119;
  const lift = waistRise(start),
    endLift = waistRise(stop);
  // The two strips around the collar each take half the new material.
  // On the cheeks and the long runs alike, leave
  // the lower row at its original height; stretching tall utility panels
  // across both rows would reintroduce the old divider-like pattern.
  const level = (u: number, v: number) => {
    const rail = (a[4] + (b[4] - a[4]) * u) * lip;
    const halfLift = (lift + (endLift - lift) * u) / 2;
    if (tier === 1) return halfLift + rail + v * halfLift;
    if (tier === -1) return -rail + v * halfLift;
    return rail * (2 * v - 1) + 2 * halfLift * Math.max(0, 2 * v - 1);
  };
  const at = (u: number, v: number, h: number): Vec3 => [
    a[2] + sweep * u - (aftDepth + (foreDepth - aftDepth) * u) * (1 - h),
    level(u, v),
    start + u * span,
  ];
  m.face("trench", axis, at(0, 0, 0), at(1, 0, 0), at(1, 1, 0), at(0, 1, 0));
  // Short weld between the fixed collar and the first sloping station.
  // The opening and both complete longitudinal rails belong to the frame.
  if (cheek) {
    m.face(
      "steel",
      axis,
      at(0, 0.23, 0.38),
      at(1, 0.23, 0.38),
      at(1, 0.76, 0.38),
      at(0, 0.76, 0.38),
    );
  }
  if (m.level === 2) return;
  const chart = (u: number, v: number, h: number) => at(u, v, cheek ? 0.38 + 0.6 * h : h * 0.79);
  const length = Math.hypot(span, sweep);
  const count = Math.ceil(length / (tier ? 54 : 27));
  const stock = {
    under: "steel",
    plate: "slate",
    trim: "ash",
    slot: "carbon",
    lamp: "window",
    signal: "signal",
  } as const;
  for (let i = 0; i < count; i++) {
    for (const p of servicePatches(
      seed ^ Math.round(97 * start) ^ (tier === -1 ? 0x58b7 : 0),
      i,
      count,
      length < 16 || tier !== 0 ? 1 : 2,
      m.params.panelDensity / 100,
    )) {
      dress(p, m.level, chart, axis, run, (n, A, B, C, D) => {
        m.face(stock[p.stock], n, A, B, C, D);
      });
    }
  }
}

/** @param m - Selected wing. @param fitted - An occupied side room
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
 * wing carries the same collar; the corresponding recipe reserves its own room.
 */
export function refitWing(m: RefitSkin, seed: number, side: number) {
  const port = side < 0,
    owner = port ? "portWing" : "starboardWing";
  // A reserved bay has its own floor, roof and chamfered threshold. Stop the
  // exterior here: the historical deep apron would become a false bulkhead
  // inside the installed room, even at Far. Unreserved v2 shells keep it.
  const fitted = port
    ? m.params.reservePortHangar === true
    : m.fitted || m.params.reserveSideHangar === true;
  const bank = (a: number, b: number, tier: -1 | 0 | 1 = 0) => {
    m.use(port ? "portServiceBank" : "starboardServiceBank");
    services(m, a, b, seed ^ (port ? 0xe9dc : 0x27ca), tier);
    m.use(owner);
  };
  const waist = () => {
    m.use(port ? "portWaistFrame" : "waistFrame");
    const panel = (paint: Paint, a: number, b: number, y: number, t: number, rise: number) => {
      m.face(paint, out, [x + rise, y, a], [x + rise, y, b], [x + rise, t, b], [x + rise, t, a]);
    };
    const rail = lip * section(centre)[4],
      low = waistCentreY - rail,
      high = waistCentreY + rail,
      clearance = 2.7;
    panel("steel", left, right, low, floor, 0);
    panel("steel", left, right, head, high, 0);
    panel("steel", left - clearance, left, low, high, 0);
    panel("steel", right, right + clearance, low, high, 0);
    apron(m, fitted);
    collar(m, fitted);
    m.use(port ? "portGuides" : "starboardGuides");
    for (const s of sides) {
      const z = centre + s * (half + 1.93);
      if (m.level === 0) m.box("slate", [x, floor, z - 0.56], [x + 1.95, head, z + 0.56]);
      else panel("slate", z - 0.56, z + 0.56, floor, head, 1.95);
      for (const j of [-1, 0, 1])
        panel(
          "window",
          z - 0.25,
          z + 0.25,
          waistCentreY + j * 5.1 - 2.3,
          waistCentreY + j * 5.1 + 2.3,
          2.05,
        );
    }
    for (const tier of sides) bank(left - clearance, right + clearance, tier);
    bank(-157, left - clearance);
    bank(right + clearance, -81);
  };
  // Replace all repeated lateral webs. The signed World edition still
  // calls plateWing without this callback and follows its original path.
  const shoulder = (a: Frame, b: Frame) => {
    bank(a[0], b[0]);
    return true;
  };
  plateWing(m, seed, {
    waist,
    fin: (z) => stripedFin(m, z),
    service: shoulder,
    rise: waistRise,
    dorsal: dorsalFrame,
    shoulder: () => {
      shoulderRow(m, port);
    },
  });
}
