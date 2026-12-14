import { glasshouse } from "./cabin";
import { deck, painted, patch, run, stripe } from "./coachwork";
import { mix } from "./layout";
import type { Car, Paint, Pen, V } from "./mesh";

/** A sheet parameterised across its width and along its length. */
type Skin = (u: number, t: number) => V;
/** Unit outward vector on the upper skin of a horizontal panel. */
const up: V = [0, 1, 0];

/** @param m - Scoped writer. @param finish - Face coating.
 * @param normal - Exterior hemisphere. @param skin - Parametric panel.
 * @param columns - Ordered transverse knots. @param rows - Longitudinal steps.
 * @returns Nothing. Use smooth derivatives even at the material boundaries.
 * A function-valued finish selects whole columns by their midpoint. */
function sheet(
  m: Pen,
  finish: Paint | ((u: number) => Paint),
  normal: V,
  skin: Skin,
  columns: readonly number[],
  rows: number,
): void {
  for (const [i, u] of columns.entries()) {
    const v = columns[i + 1];
    if (v === undefined) break;
    const paint = typeof finish === "string" ? finish : finish((u + v) / 2);
    for (let j = 0; j < rows; j++) patch(m, paint, normal, skin, u, v, j / rows, (j + 1) / rows);
  }
}

/** @param car - Vehicle with an admitted raised bonnet treatment.
 * @returns Nothing. Continue the parent stripes over the actual upper skin
 * instead of placing a second, nearly coplanar decal over painted triangles. */
function raisedBonnet(car: Car): void {
  const scoop = car.p.hoodDetail === "scoop";
  const id = scoop ? "bonnet.scoop" : "bonnet.bulge";
  // The blunt induction cowl ends well short of the grille. The closed
  // pressing runs farther forward and eases back into the parent at both ends.
  const half = scoop ? 0.29 : 0.405,
    nose = scoop ? 0.635 : 0.875;
  const rise = (scoop ? 0.095 : 0.067) * Math.min(1, (car.d.nose - car.d.frontBase) / 0.93);
  /** @param u - Signed deck width. @param t - Local rear to front progress.
   * @returns Height in metres. The eighth power rolls a generous radius
   * into the outer edge while retaining a broad, nearly level scoop top. */
  const offset = (u: number, t: number): number => {
    const x = u / half;
    const relief = scoop
      ? t * (2 - t) * (1 - 0.18 * x * x - 0.32 * x ** 8)
      : 4 * t * (1 - t) * (1 - x * x) ** 2 * (1 - 0.55 * t * x * x);
    // Bury the perimeter by 7 mm so it still meets the coarsest lid chords.
    return rise * relief - 0.007;
  };
  const top: Skin = (u, t) => deck(car, 1, u, mix(0.08, nose, t), offset(u, t));
  const paint = (u: number): Paint => (painted(car, u) ? "accent" : "body");
  /** @param m - Requested tessellation. @returns Shared knots for the
   * scoop skin and inlet lip. Independent grids would leave a gap at
   * the curved rim, especially on the coarse assembly. */
  const cuts = (m: Pen) => {
    const n = m.level === 0 ? 8 : m.level === 1 ? 5 : 2;
    const knots = [0, half, ...stripe(car).filter((u) => u > 0 && u < half)];
    // Keep the paint edges exact. Avoid generating a second almost identical
    // cut where a regular tessellation station falls next to one of them.
    for (const u of run(0, half, n)) {
      if (!knots.some((k) => Math.abs(k - u) < 0.006)) knots.push(u);
    }
    return knots.flatMap((x) => (x === 0 ? [x] : [x, -x])).sort((a, b) => a - b);
  };
  car.add(id, scoop ? "HoodScoop" : "HoodBulge", top(0, 0.5), ["body", "accent"], (m) => {
    const columns = cuts(m);
    const rows = m.level === 0 ? 10 : m.level === 1 ? 6 : 3;
    sheet(m, paint, up, top, columns, rows);
    if (!scoop) return;
    for (const side of [-1, 1]) {
      const u = side * half;
      const foot = (t: number) => deck(car, 1, u, mix(0.08, nose, t), -0.015);
      for (let i = 0; i < rows; i++) {
        const a = i / rows,
          b = (i + 1) / rows;
        m.face(paint(u), [side, 0, 0], foot(a), foot(b), top(u, b), top(u, a));
      }
    }
  });
  if (!scoop) return;
  // The fascia is an inset blind recess, not an optical tunnel through the
  // uncut bonnet. Return the moulded lip to the dark grille 18 mm behind it.
  const mouth = (s: number, h: number, inset = 0): V => {
    const u = s * half;
    // Preserve the outer height profile when narrowing the aperture.
    // Sampling height at the narrower width would lift its corners above the lip.
    const [x, y, z] = deck(car, 1, u * (inset > 0 ? 0.9 : 1), nose, mix(-0.015, offset(u, 1), h));
    return [x, y, z - inset];
  };
  car.add(id + ".grille", "ScoopGrille", mouth(0, 0.5), ["void", "carbon", "gunmetal"], (m) => {
    const front: V = [0, 0, 1];
    const columns = cuts(m).map((u) => u / half);
    const recessed = (u: number, h: number) => mouth(u, 0.25 + 0.6 * h, 0.018);
    for (const [i, a] of columns.entries()) {
      const b = columns[i + 1];
      if (b === undefined) break;
      m.face("void", front, recessed(a, 0), recessed(b, 0), recessed(b, 1), recessed(a, 1));
      for (const h of [0, 1]) {
        m.face("carbon", front, mouth(a, h), mouth(b, h), recessed(b, h), recessed(a, h));
      }
    }
    for (const s of [-1, 1]) {
      m.face("carbon", front, mouth(s, 0), mouth(s, 1), recessed(s, 1), recessed(s, 0));
    }
    if (m.level === 0) {
      // Cast vertical grille teeth terminate inside the upper and lower lip.
      for (let i = -5; i <= 5; i++) {
        const x = i * 0.153;
        m.face(
          "gunmetal",
          front,
          mouth(x - 0.01, 0.21, 0.013),
          mouth(x + 0.01, 0.21, 0.013),
          mouth(x + 0.01, 0.87, 0.013),
          mouth(x - 0.01, 0.87, 0.013),
        );
      }
    }
  });
}

/** @param car - Parent panel. @param sign - -1 for left, +1 for right.
 * @returns Nothing. The paired inserts follow the bonnet ridge and taper
 * towards the nose. Each transverse louvre has a separate stable owner. */
function extractor(car: Car, sign: number): void {
  const id = car.isLeft(sign) ? "bonnet.leftVent" : "bonnet.rightVent";
  // Set the inner edge outside the centre stripe. The outward skew of the
  // blades echoes the diagonal of a pressed return along the fender.
  const at = (s: number, t: number, h: number): V =>
    deck(
      car,
      1,
      sign * (0.34 + 0.075 * t + (0.225 - 0.074 * t) * s),
      0.19 + 0.42 * t + 0.055 * s,
      h,
    );
  car.add(id, "HoodVent", at(0.5, 0.5, 0.01), ["void", "carbon"], (m) => {
    const nx = m.level === 0 ? 5 : m.level === 1 ? 3 : 1;
    const ny = m.level === 0 ? 8 : m.level === 1 ? 4 : 2;
    // The dark liner sits just above the parent, inside a bevel that
    // extends down through it. This is a closed visual extractor insert.
    sheet(m, "void", up, (s, t) => at(s, t, 0.011), run(0, 1, nx), ny);
    for (const end of [0, 1]) {
      const extra = end ? 1 : -1;
      for (const vertical of [false, true]) {
        const n = vertical ? ny : nx;
        // Extend both axes at the outer edge, giving neighbouring bevels
        // a shared mitre. Each run projects about 10 mm beyond the liner.
        const rim = (a: number, d: number): V =>
          vertical
            ? at(end + extra * d * 0.054, a + (2 * a - 1) * d * 0.022, d ? -0.006 : 0.011)
            : at(a + (2 * a - 1) * d * 0.054, end + extra * d * 0.022, d ? -0.006 : 0.011);
        for (let i = 0; i < n; i++) {
          const a = i / n,
            b = (i + 1) / n;
          m.face("carbon", up, rim(a, 0), rim(b, 0), rim(b, 1), rim(a, 1));
        }
      }
    }
  });
  for (let i = 0; i < 4; i++) {
    // Each blade covers about half its pitch. The long painted rake and
    // steep carbon return leave a black slot visible between consecutive slats.
    const t = 0.103 + i * 0.224;
    const face = (u: number, v: number): V =>
      at(0.04 + 0.92 * u, t + v * 0.13, mix(0.01, 0.035, v));
    car.add(
      id + ".blade" + String(i + 1),
      "VentLouvre",
      face(0.5, 1),
      ["gunmetal", "carbon"],
      (m) => {
        const n = m.level === 0 ? 5 : m.level === 1 ? 3 : 1;
        const edge = (u: number) => at(0.04 + 0.92 * u, t + 0.14, 0.01);
        sheet(m, "gunmetal", up, face, run(0, 1, n), 1);
        if (m.level === 2) return;
        for (let j = 0; j < n; j++) {
          const a = j / n,
            b = (j + 1) / n;
          m.face("carbon", [0, 0, 1], face(a, 1), face(b, 1), edge(b), edge(a));
        }
        for (const u of [0, 1])
          m.face("carbon", [sign * (2 * u - 1), 0, 0], face(u, 0), face(u, 1), edge(u));
      },
    );
  }
}

/** @param car - Complete vehicle with a registered bonnet.
 * @returns Nothing. Only selected accessories acquire geometry and semantic IDs. */
export function tuning(car: Car): void {
  if (car.p.hoodDetail === "vents") {
    extractor(car, -1);
    extractor(car, 1);
  } else if (car.p.hoodDetail !== "plain") raisedBonnet(car);
  if (car.p.spoiler !== "none") rearAero(car);
}

/** Extrude a convex side profile through an X-aligned thickness.
 * @param m - Scoped geometry. @param paint - Composite or metal finish.
 * @param x - Centre plane in metres. @param half - Half thickness in metres.
 * @param ring - Counterclockwise (Z, Y) path in metres.
 * @returns Nothing. Triangulate the caps as fans, without centre vertices. */
function plate(m: Pen, paint: Paint, x: number, half: number, ring: readonly V[]): void {
  const first = ring[0];
  if (!first) return;
  const edge = ([, y, z]: V, sign: number): V => [x + sign * half, y, z];
  for (const [i, a] of ring.entries()) {
    const b: V = ring[i + 1] ?? first;
    // In Z,Y coordinates the right normal to a counterclockwise tangent
    // (dz,dy) is (dy,-dz). The two side plates have opposite X normals.
    m.face(paint, [0, a[2] - b[2], b[1] - a[1]], edge(a, 1), edge(b, 1), edge(b, -1), edge(a, -1));
    if (i > 0 && b !== first) {
      for (const side of [-1, 1])
        m.face(paint, [side, 0, 0], edge(first, side), edge(a, side), edge(b, side));
    }
  }
}

/** @param car - Resolved host and finish. @param top - Upper wing from
 * u=-1 to +1, t=0 leading to t=1 trailing edge. @param bottom - Underside.
 * @param finish - Painted road foil or exposed track composite.
 * @returns Nothing. Both skins share the same boundary samples with the
 * end closures. Far geometry keeps the rake and tip span with one chord. */
function foil(car: Car, top: Skin, bottom: Skin, finish: Paint): void {
  car.add("spoiler", "RearSpoiler", top(0, 0.5), [finish, "carbon"], (m) => {
    const nx = m.level === 0 ? 14 : m.level === 1 ? 8 : 4;
    const nt = m.level === 0 ? 4 : m.level === 1 ? 2 : 1;
    const across = run(-1, 1, nx);
    sheet(m, finish, up, top, across, nt);
    sheet(m, "carbon", [0, -1, 0], bottom, across, nt);
    for (const t of [0, 1]) {
      for (let i = 0; i < nx; i++) {
        const a = (2 * i) / nx - 1,
          b = (2 * (i + 1)) / nx - 1;
        m.face(finish, [0, 0, 1 - 2 * t], top(a, t), top(b, t), bottom(b, t), bottom(a, t));
      }
    }
    for (const side of [-1, 1]) {
      for (let i = 0; i < nt; i++) {
        const a = i / nt,
          b = (i + 1) / nt;
        m.face(
          "carbon",
          [side, 0, 0],
          top(side, a),
          top(side, b),
          bottom(side, b),
          bottom(side, a),
        );
      }
    }
  });
}

/** @returns True when the spoiler bolts to the fixed roof header rather than
 * the moving deck. A short rear shelf has less than one eighth of body length
 * for feet after accounting for the belt seam and bumper round-over. */
export function spoilerOnRoof({ d, p }: Car): boolean {
  return d.rearBase - d.tail < p.length / 8;
}

/** @param car - Host dimensions and optional aero treatment.
 * @returns Nothing. The shared glasshouse and deck evaluators locate the
 * feet even on a compound curve. Short hatches use the rigid roof header,
 * while a pickup has load rails outside the open centre of its bed. */
function rearAero(car: Car): void {
  const { d, p } = car;
  const roof = spoilerOnRoof(car);
  const pickup = p.body === "pickup";
  const glass = glasshouse(car);
  const lift = p.spoilerHeight / 100;
  if (p.spoiler === "lip") {
    // A roof visor cantilevers from the metal band behind any panorama.
    // A boot lip bears on the lid. For a pickup the tail cap starts at
    // t=0.90, so the lip stays entirely behind the opening into the bed.
    const skin = (u: number, t: number, upper: boolean): V => {
      const s = u * (1 - 0.075 * t);
      if (roof) {
        const [x, y, z] = glass(0.93 * s, 0.026, 1);
        return [x, y + t * (0.052 * lift - 0.011) + (upper ? 0.021 : -0.012), z - t * 0.155];
      }
      const rise = 0.014 + t * (0.025 + 0.042 * lift) * (1 - 0.43 * u * u);
      return deck(car, -1, 0.84 * s, mix(pickup ? 0.917 : 0.814, 0.982, t), upper ? rise : -0.016);
    };
    foil(
      car,
      (u, t) => skin(u, t, true),
      (u, t) => skin(u, t, false),
      "body",
    );
    return;
  }
  const track = p.spoiler === "track";
  // The raised foil clears the centre crown and slopes aft. Keep a
  // smaller chord on painted road wings and a wider one on track wings.
  const mount = roof ? 0.59 : pickup ? 0.815 : 0.46;
  const anchor = (u: number): V => (roof ? glass(u, 0.032, 1) : deck(car, -1, u, 0.758));
  const [footX, footY, footZ] = anchor(mount);
  const span = Math.max(
    footX + 0.068,
    (roof ? glass(1, 0, 1)[0] : d.half) * (track ? 0.946 : 0.832),
  );
  const y = Math.max(footY, anchor(0)[1]) + (track ? 0.134 + 0.167 * lift : 0.082 + 0.124 * lift);
  const z = roof ? footZ - 0.146 : Math.max(d.tail + 0.225, footZ - 0.078);
  const chord = track ? 0.253 : 0.176;
  const skin = (u: number, t: number, upper: boolean): V => {
    // Quadratic sweep and tip washout. A parabolic thickness distribution
    // fattens the middle while leaving a positive 11 mm edge at both ends.
    const bow = 0.029 * u * u + t * (track ? 0.054 : 0.032);
    const thickness = 0.011 + 0.023 * 4 * t * (1 - t);
    return [
      u * span,
      y + bow + (upper ? thickness / 2 : -thickness / 2),
      z - 0.052 * u * u + chord * (0.5 - t),
    ];
  };
  foil(
    car,
    (u, t) => skin(u, t, true),
    (u, t) => skin(u, t, false),
    track ? "carbon" : "body",
  );
  for (const sign of [-1, 1]) {
    const name = car.isLeft(sign) ? "spoiler.left" : "spoiler.right";
    const x = sign * footX;
    // Set both upper corners inside the foil even at the far linear
    // chord. Sink the 84 mm base into the sheet to absorb crown curvature.
    const root = (s: number): V => [x, footY - 0.023, footZ + s * 0.042];
    const tip = (t: number): V => {
      const [, h, l] = skin(x / span, t, false);
      return [x, h + 0.014, l];
    };
    car.add(name + "Bracket", "SpoilerBracket", [x, footY, footZ], ["gunmetal"], (m) => {
      plate(m, "gunmetal", x, 0.013, [root(-1), root(1), tip(0.27), tip(0.68)]);
    });
    if (!track) continue;
    // Swept, chamfered end fences project above and below the track foil.
    // The contrasting outer plates remain independently addressable.
    const centre = skin(sign, 0.5, true);
    const corner = (s: number, h: number): V => [centre[0], centre[1] + h, centre[2] + s * chord];
    car.add(name + "End", "WingEndplate", centre, ["accent"], (m) => {
      const corners = [
        corner(-0.59, -0.055),
        corner(0.31, -0.084),
        corner(0.57, -0.055),
        corner(0.53, 0.022),
        corner(-0.43, 0.075),
        corner(-0.59, 0.052),
      ];
      plate(m, "accent", centre[0], 0.008, corners);
    });
  }
}
