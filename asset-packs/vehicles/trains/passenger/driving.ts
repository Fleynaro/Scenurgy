import type { Car, Paint, V } from "../mesh";
import { digits } from "../digits";
import { belt, detail, mix, profile, windowBand } from "./layout";
import type { Layout } from "./layout";
import { normal } from "./nose";
import type { Surface } from "./nose";

/** @param at - Continuous nose sheet. @param u - Angular coordinate.
 * @param h - Section coordinate. @param offset - Normal displacement, metres.
 * @returns A point following the curvature of the coachwork. This keeps
 * blades and lamp rims attached through the whole range of front rakes. */
function standOff(at: Surface, u: number, h: number, offset: number): V {
  const a = at(u, h),
    n = normal(at, u, h);
  return [a[0] + offset * n[0], a[1] + offset * n[1], a[2] + offset * n[2]];
}

/** @param t - Active vehicle. @param s - Body sections. @param at - Cab patch.
 * @param side - Signed side. The same four-ring pressing fits a projector,
 * a pair of sealed lamps or a swept light blade. The black bezel borders
 * the outer chrome ring and each lens has an independent semantic address. */
function lamps(t: Car, s: Layout, at: Surface, side: number) {
  const { p } = t;
  const style =
    p.unitLamps === "auto"
      ? s.urban
        ? "twin"
        : p.era === "classic"
          ? "round"
          : "blade"
      : p.unitLamps;
  const scale = mix(0.66, 1.11, p.unitLampSize / 100),
    blade = style === "blade",
    bar = style === "bar";
  const count = style === "twin" ? 2 : 1;
  for (let i = 0; i < count; i++) {
    // H=2 is the fullest point of the lower nose. Long lenses follow the
    // crease upwards and outwards, while tram lights sit close to the tip.
    const u = count === 2 ? 0.303 + i * 0.134 : 0.396;
    const h = blade ? 2.28 : 1.98;
    const width = scale * (blade ? 0.142 : bar ? 0.169 : count === 2 ? 0.052 : 0.076);
    const height = scale * (blade ? 0.271 : bar ? 0.189 : count === 2 ? 0.348 : 0.437);
    const id = "coach.cab." + (side < 0 ? "left" : "right") + String(i);
    const pole = standOff(at, side * u, h, 0.023);
    // Ring radii are fractions of the local ellipse. The axial shift of
    // extended lights gives a pointed inner edge without a flat decal.
    const point = (angle: number, r: number, offset: number) => {
      const a = r * Math.cos(angle),
        b = r * Math.sin(angle);
      const v = h + height * b * (blade ? 1 + 0.31 * a : 1) + (blade ? 0.39 * a : 0);
      return standOff(at, side * (u + width * a), v, offset);
    };
    const out = normal(at, side * u, h);
    t.add(id, "CabLamp", pole, ["black", "chrome"], (m) => {
      const n = detail(m, 20, 12, 6);
      for (let j = 0; j < n; j++) {
        const a = (j * 2 * Math.PI) / n,
          b = ((j + 1) * 2 * Math.PI) / n;
        // At high taper an annular sector twists across the tip crease.
        // Each half therefore owns a separate face normal. Averaging them
        // can put a triangle on the wrong side of the shared normal plane.
        const edgeA = point(a, 1, 0.006),
          edgeB = point(b, 1, 0.006);
        const rimA = point(a, 0.9, 0.019),
          rimB = point(b, 0.9, 0.019);
        const lensA = point(a, 0.68, 0.029),
          lensB = point(b, 0.68, 0.029);
        m.face("chrome", out, edgeA, edgeB, rimB);
        m.face("chrome", out, edgeA, rimB, rimA);
        m.face("black", out, rimA, rimB, lensB);
        m.face("black", out, rimA, lensB, lensA);
      }
    });
    const paint: Paint = count === 2 && i === 1 ? "amber" : "head";
    t.add(id + ".lens", "LampLens", pole, [paint], (m) => {
      const n = detail(m, 20, 12, 6);
      const mid = standOff(at, side * u, h, 0.05);
      for (let j = 0; j < n; j++)
        m.face(
          paint,
          out,
          mid,
          point((j * 2 * Math.PI) / n, 0.68, 0.029),
          point(((j + 1) * 2 * Math.PI) / n, 0.68, 0.029),
        );
    });
  }
}

/** @param t - Current car. @param at - Windshield and mask surface.
 * @param width - Azimuth of the first pillar. Every parked blade fits a
 * disjoint span of the clear windshield. Its pivot sits on the lower seal. */
function wipers(t: Car, at: Surface, width: number) {
  const n = t.p.unitWipers;
  for (let i = 0; i < n; i++) {
    const id = "coach.cab.wiper" + String(i),
      span = (2 * width) / n;
    const u = -width + span * (i + 0.5);
    const base = at(u + 0.25 * span, 3.63);
    const blade = (f: number) =>
      standOff(at, u + (0.16 - 0.36 * f) * span, 4.068 + 0.493 * f, 0.029);
    t.add(
      id,
      "Wiper",
      base,
      ["gunmetal"],
      (m) => {
        const hinge = standOff(at, u + 0.25 * span, 3.63, 0.046);
        m.rod("gunmetal", base, hinge, 0.024, detail(m, 8, 4, 3));
        m.beam("gunmetal", hinge, blade(0.43), 0.019, 0.019);
      },
      1,
    );
    t.add(
      id + ".blade",
      "WiperBlade",
      blade(0.43),
      ["rubber"],
      (m) => {
        const k = detail(m, 8, 4, 2);
        for (let j = 0; j < k; j++)
          m.beam("rubber", blade(j / k), blade((j + 1) / k), 0.019, 0.017);
      },
      1,
    );
  }
}

/** @param t - Active car. @param s - Body envelopes.
 * @param at - Shared nose equation. @param side - Signed X wall.
 * Follow the cheek from the last side stripe to a narrow point above
 * the chin. Height is monotone from deck to sill, so twelve bisections
 * over the lower three section addresses keep the join within 1 mm. */
function stripe(t: Car, s: Layout, at: Surface, side: number) {
  const { p } = t;
  if (p.livery === "solid") return;
  const { bottom } = windowBand(t, s, s.base, s.two ? s.upper : s.eave);
  const { low, height } = belt(t, s, bottom, s.space.b);
  const out: V = [side, 0, 0.1];
  const point = (f: number, upper: boolean) => {
    const u = side * mix(0.565, 1, f);
    // Reduce the length as the band descends towards the lamps. A short
    // finite end leaves two well-conditioned triangles at every level.
    // Keep a full-width band below a tall city windshield. Clamping the
    // upper and lower curves separately could collapse the two endpoints.
    const thickness = mix(0.012, height, f);
    const y =
      Math.min(at(u, 2.98)[1] - thickness, mix(s.base + 0.168, low, Math.sin((f * Math.PI) / 2))) +
      (upper ? thickness : 0);
    let a = 0,
      b = 3;
    for (let j = 0; j < 12; j++) {
      const h = (a + b) * 0.5;
      if (at(u, h)[1] < y) a = h;
      else b = h;
    }
    return standOff(at, u, (a + b) * 0.5, 0.009);
  };
  t.add(
    "coach.cab." + (side < 0 ? "leftBand" : "rightBand"),
    "CabShell",
    point(0.49, false),
    ["accent"],
    (m) => {
      const n = detail(m, 22, 10, 5);
      let lo = point(0, false),
        hi = point(0, true);
      for (let i = 1; i <= n; i++) {
        const a = point(i / n, false),
          b = point(i / n, true);
        m.face("accent", out, lo, a, b);
        m.face("accent", out, lo, b, hi);
        lo = a;
        hi = b;
      }
    },
  );
}

/** @param t - Current vehicle. @param s - Body plan. @param at - Nose sheet.
 * @param width - Central pane half span. Assemble fittings on the exact
 * same parametric sheet as the nose. The dashboard and seat are measured
 * from the fixed saloon cut, so a long bonnet cannot stretch the controls. */
export function fittings(t: Car, s: Layout, at: Surface, width: number) {
  const { p } = t;
  for (const side of [-1, 1]) {
    lamps(t, s, at, side);
    stripe(t, s, at, side);
  }
  wipers(t, at, width);
  if (p.unitSeam) {
    // A closed service hatch with rounded corners. The bottom follows the
    // cut-under on the bonnet, and the hinge line stays below the mask.
    const hatch = (u: number) => {
      const x = Math.cos(u),
        y = Math.sin(u);
      const square = (f: number) => Math.sign(f) * Math.abs(f) ** 0.58;
      return standOff(at, 0.187 * square(x), 1.41 + 1.19 * square(y), 0.007);
    };
    t.add(
      "coach.cab.hatch",
      "NoseHatch",
      hatch(0),
      ["black"],
      (m) => {
        const n = detail(m, 40, 20, 8);
        for (let i = 0; i < n; i++)
          m.beam(
            "black",
            hatch((i * 2 * Math.PI) / n),
            hatch(((i + 1) * 2 * Math.PI) / n),
            0.013,
            0.014,
          );
      },
      1,
    );
  }
  const type = profile(t);
  if (p.unitDestination && (type === "flat" || type === "slanted" || type === "round")) {
    // A level indicator sits clear of the brow even when the windshield
    // grows to its upper limit. The vertical face is read from +Z.
    const peak = at(0, 5.1),
      z = peak[2] + 0.032,
      y = peak[1] + 0.062;
    t.box("coach.cab.sign", "RouteDisplay", "black", [0, y, z], [0.63, 0.146, 0.075], 1);
    digits(t, "coach.cab.sign.number", [0, y, z + 0.04], 0, p.route, 3, 0.11, "amber");
  }
  const id = "coach.cab",
    z = s.space.b,
    x = (p.unitOperator === "left" ? -1 : p.unitOperator === "right" ? 1 : 0) * s.half * 0.32;
  const y = s.base;
  if (p.unitBulkhead)
    t.box(
      id + ".partition",
      "CabPartition",
      "lining",
      [0, (s.base + s.eave) / 2, z + 0.025],
      [s.half * 2 - 0.04, s.eave - y, 0.05],
      1,
    );
  const seat: V = [x, y + 0.44, z + 0.414];
  t.add(
    id + ".driver",
    "OperatorSeat",
    seat,
    ["seat", "steel"],
    (m) => {
      m.box("seat", seat, [0.473, 0.108, 0.458]);
      m.box("seat", [x, y + 0.853, z + 0.211], [0.457, 0.753, 0.081]);
      m.rod("steel", [x, y, z + 0.414], [x, y + 0.412, z + 0.414], 0.066, detail(m, 10, 5, 3));
    },
    1,
  );
  t.port(id + ".driver", "seat", [x, y + 0.494, z + 0.414]);
  if (p.unitConsole === "none") return;
  const desk = id + ".desk";
  t.add(
    desk,
    "ControlDesk",
    [x, y + 0.83, z + 0.976],
    ["dash", "black"],
    (m) => {
      m.box("dash", [x, y + 0.835, z + 0.976], [1.19, 0.145, 0.452]);
      m.box("black", [x, y + 0.411, z + 1.04], [0.854, 0.79, 0.205]);
    },
    1,
  );
  for (let i = 0; i < 3; i++) {
    // The screen faces the driving seat. Separate ranges keep each dial
    // recognisable even though every instrument shares two materials.
    const u = x + 0.345 * (i - 1),
      v = y + 0.996,
      w = z + 0.951;
    t.add(
      desk + ".meter" + String(i),
      "Instrument",
      [u, v, w],
      ["black", "blue"],
      (m) => {
        if (p.unitConsole === "digital") {
          m.box("black", [u, v, w], [0.32, 0.191, 0.042]);
          m.box("blue", [u, v, w - 0.023], [0.285, 0.147, 0.006]);
        } else {
          m.rod("black", [u, v, w - 0.031], [u, v, w + 0.02], 0.103, 14);
          m.beam(
            "blue",
            [u, v, w - 0.037],
            [u + 0.058 * (i - 1), v + 0.069, w - 0.037],
            0.01,
            0.009,
          );
        }
      },
      0,
    );
  }
}
