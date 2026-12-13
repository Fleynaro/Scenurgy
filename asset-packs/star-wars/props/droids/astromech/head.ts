import type { Vec3 } from "@scenurgy/contracts";
import {
  block,
  curve,
  mapProfile,
  medallion,
  slab,
  turned,
  type Profile,
  type Station,
} from "../../shared/profiles";
import type { Detail } from "../../shared/stock";
import { rad, rod, swivel } from "../geometry";
import type { Role } from "../identity";
import type { DroidFinish, DroidStock } from "../model";
import type { Refinement } from "./refinements";

/** Existing controls shared by historical and refined heads. */
interface Cap {
  readonly radius: number;
  readonly dome: number;
  readonly headTurn: number;
  readonly ring: number;
  readonly petals: number;
  readonly petalWidth: number;
  readonly projection: number;
  readonly eye: number;
  readonly eyeYaw: number;
  readonly rearOptic: boolean;
}
const tau = 2 * Math.PI;

/**
 * @param d - Owned construction; +Z forward, +Y vertical.
 * @param p - Original dimensions in metres before chassis scaling.
 * @param e - Independent machining operations, not a series identifier.
 *
 * The bearing can recede or incorporate a flared rim. The same continuous
 * meridian drives paint, instrument normals, ring seats and the canopy.
 * Even a conical shell with a nearly cylindrical top accepts the same edits.
 */
export function cutHead(d: DroidStock, p: Cap, e: Refinement) {
  const r = p.radius,
    join = 1.09 - p.dome,
    base = join + e.collarRise;
  // Reserve a 4 mm plate plus any aerial *inside* nominal height. That
  // leaves at least 111 mm for instruments even for the smallest cap.
  const top = 1.09 - e.aerial,
    h = top - 0.004 - base,
    turn = rad(p.headTurn);
  const add = (
    id: string,
    role: Role,
    paint: DroidFinish,
    shape: Profile,
    last: Detail = 2,
    solid = false,
    smooth = false,
  ) => {
    d.add("head." + id, role, paint, swivel(shape, turn), {
      last,
      solid,
      ...(smooth ? { sideNormal: meridianNormal } : {}),
      ...(paint === "canopy" ? { transmittance: e.transmission } : {}),
    });
  };
  const disk = (y: number, z: number, a: number, b = a, n = 48) =>
    turned(
      [
        [y, a, a],
        [z, b, b],
      ],
      n,
    );
  // A linear generator gives a clean frustum; the second generator is an
  // ellipse truncated at the requested flat lid radius. They meet exactly
  // at both ends for any blend. Use the analytic derivative for lens tilt.
  const radius = (t: number) =>
    r *
    (e.capFlat +
      (1 - e.capFlat) *
        ((1 - e.roundness) * (1 - t) + e.roundness * Math.sqrt(Math.max(0, 1 - t * t))));
  // At the lid the elliptical tangent tends to horizontal. A finite
  // one-millionth denominator approximates its vertical normal without
  // 0/0 on a pure cone or a pole sampled after a nonuniform stretch.
  const gradient = (t: number) =>
    (r *
      (1 - e.capFlat) *
      (1 - e.roundness + (e.roundness * t) / Math.sqrt(Math.max(1e-12, 1 - t * t)))) /
    h;
  const meridianNormal = ([x, y, z]: Vec3): Vec3 => {
    const d = Math.hypot(x, z);
    return [x / d, gradient((y - base) / h), z / d];
  };
  const at = (a: number, t: number) => (q: Profile) => {
    const slope = gradient(t);
    const c = 1 / Math.hypot(1, slope),
      s = slope * c;
    return swivel(
      mapProfile(q, ([x, y, z]) => [x, base + h * t + c * y + s * z, radius(t) - s * y + c * z]),
      a,
    );
  };

  // Barrel ring and neck are one supporting stack. A narrow neck exposes
  // the recessed bearing; a separate cone lip can overhang the sockets.
  const neck = r * (1 - e.neckPinch),
    lo = join + 0.009;
  add("bearing", "insulator", "dark", disk(join - 0.003, join + 0.005, r + 0.001));
  add("collar", "trim", "metal", disk(join + 0.003, lo, r), 2, true);
  add("neck", "joint", e.neckPinch > 0 ? "dark" : "metal", disk(lo, base, neck), 2, true);
  const ring = Math.min(p.ring, e.collarRise * 0.44);
  add("ring", "stripe", "capPaint", disk(lo - 0.001, lo + ring, neck + 0.002));
  if (e.separation > 0) {
    const drop = Math.min(e.separation + 0.003, (base - lo) * 0.6);
    add("skirt", "trim", "shellPaint", disk(base - drop, base - 0.0025, r + 0.003, r * 0.93));
  }
  for (let i = 0; i < e.collarRivets; i++) {
    const a = (tau * (i + 0.5)) / e.collarRivets,
      b = Math.min(0.011, (base - lo) * 0.19);
    const receiver = e.separation > 0 ? r + 0.002 : neck;
    const fastener = (scale: number, z: number) =>
      swivel(
        medallion(
          0,
          base - (base - lo) * (e.separation > 0 ? 0.26 : 0.37),
          b * scale,
          b * scale,
          neck - 0.004,
          z,
        ),
        a,
      );
    add("bearing" + String(i) + ".socket", "socket", "metal", fastener(1, receiver + 0.006), 1);
    add("bearing" + String(i) + ".pin", "socket", "dark", fastener(0.61, receiver + 0.008), 0);
  }

  // When the head is glazed, the visible interior is a real array of
  // standing circuit cards around an opaque core. No bitmap, emissive
  // environment or opaque duplicate shell hides the view through it.
  const shell: DroidFinish = e.transmission > 0 ? "canopy" : "shellPaint";
  const shellRows = curve<Station>(14, (u) => {
    const t = Math.sin((u * Math.PI) / 2),
      rr = radius(t);
    return [base + t * h, rr, rr];
  });
  add("cap", "dome", shell, turned(shellRows, 64), 2, true, true);
  if (e.transmission > 0 && e.circuits > 0) {
    const core = radius(0.76) * 0.54;
    add("logic.core", "support", "dark", disk(base, base + h * 0.8, core, core * 0.8, 24));
    for (let i = 0; i < e.circuits; i++) {
      const a = (tau * i) / e.circuits,
        t = 0.48 + 0.09 * (i % 4),
        y = base + t * h,
        z = radius(t) * 0.79,
        w = Math.min(0.045, (0.72 * tau * z) / e.circuits);
      add(
        "logic" + String(i),
        "display",
        "dark",
        swivel(block(0, (base + y) / 2, z, w, t * h, 0.016), a),
        1,
      );
      for (let j = 0; j < 3; j++) {
        const id = "logic" + String(i) + ".chip" + String(j);
        add(
          id,
          "socket",
          j === 1 ? "copper" : "metal",
          swivel(
            block(0, base + t * h * (0.24 + j * 0.29), z + 0.009, w * 0.77, t * h * 0.14, 0.007),
            a,
          ),
          0,
        );
      }
      add(
        "logic" + String(i) + ".bus",
        "wire",
        "copper",
        swivel(rod([0, base + 0.008, core * 0.8], [0, base + t * h * 0.3, z], 0.005, 0.005, 8), a),
        1,
      );
    }
  }
  const lid = radius(1);
  add(
    "crown",
    "hatch",
    "crownPaint",
    disk(
      top - 0.005,
      e.capFlat > 0.42 && e.petalLength > 0 ? top - 0.001 : top,
      lid * 1.008,
      lid * 0.99,
    ),
  );
  if (e.aerial > 0) {
    add(
      "aerial.base",
      "socket",
      "metal",
      disk(top - 0.002, top + e.aerial * 0.22, 0.009, 0.006, 16),
    );
    add("aerial", "antenna", "dark", disk(top, 1.09, 0.003, 0.0016, 12));
  }

  // Angular skins are actual narrow solids. Their outer rails track the
  // same meridian as the shell. Split long strips vertically to keep the
  // chord out of the skin (otherwise paint vanishes on a round dome).
  const band = (
    id: string,
    role: Role,
    paint: DroidFinish,
    a: number,
    width: number,
    t0: number,
    t1: number,
    lift: number,
    last: Detail = 2,
    steps = 1,
  ) => {
    const n = Math.max(4, 4 * Math.ceil(width / 0.42));
    for (let j = 0; j < steps; j++) {
      const v0 = t0 + (t1 - t0) * (j / steps),
        v1 = t0 + (t1 - t0) * ((j + 1) / steps);
      const rows = curve(n, (s) => {
        const q = a + width * (s - 0.5);
        const point = (t: number, u: number): Vec3 => [
          (radius(t) + u) * Math.sin(q),
          base + t * h,
          (radius(t) + u) * Math.cos(q),
        ];
        return [point(v0, -0.004), point(v0, lift), point(v1, lift), point(v1, -0.004)];
      });
      add(
        steps === 1 ? id : id + ".s" + String(j),
        role,
        paint,
        { rows, bend: true },
        last,
        false,
        true,
      );
    }
  };
  const sector = (
    id: string,
    n: number,
    paint: DroidFinish,
    width: number,
    start: number,
    end: number,
    steps: number,
    offset = 0,
  ) => {
    if (end <= start) return;
    for (let i = 0; i < n; i++) {
      const pitch = tau / n;
      band(
        id + String(i),
        "stripe",
        paint,
        (i + 0.5) * pitch + offset,
        pitch * width,
        start,
        end,
        0.004,
        2,
        steps,
      );
    }
  };
  sector("stripe", e.stripes, "capPaint", e.stripeWidth, 0.02, 0.94, 4);
  if (e.topBand > 0) sector("rim", 4, "capPaint", 0.998, 1 - e.topBand, 1, 4);
  for (let i = 0; i < e.grooves; i++) {
    const t = 0.39 + (0.4 * (i + 0.5)) / e.grooves;
    add(
      "groove" + String(i),
      "insulator",
      "dark",
      disk(base + t * h, base + t * h + 0.003, radius(t) + 0.003, radius(t + 0.003 / h) + 0.003),
      1,
    );
  }
  if (e.petalLength > 0) {
    // Polar interpolation gives shorter steps where curvature is steep.
    // The cap's paint ends at the outer lid; half of a broad flat lid
    // also gets radial wedges to remain legible when viewed from above.
    const pitch = tau / p.petals,
      low = Math.acos(1 - e.petalLength);
    for (let i = 0; i < p.petals; i++) {
      const a = (i + 0.5) * pitch;
      for (let j = 0; j < 4; j++) {
        const t0 = Math.cos(low * (1 - j / 4)),
          t1 = Math.cos(low * (1 - (j + 1) / 4));
        band(
          "petal" + String(i) + ".strip" + String(j),
          "stripe",
          "capPaint",
          a,
          pitch * p.petalWidth,
          t0,
          t1,
          0.0045,
        );
      }
      if (e.capFlat > 0.42) {
        const rows = curve(8, (t) => {
          const q = a + (t - 0.5) * pitch * p.petalWidth;
          const edge = (s: number, y: number): Vec3 => [
            lid * s * Math.sin(q),
            y,
            lid * s * Math.cos(q),
          ];
          return [edge(0.2, top - 0.005), edge(0.99, top - 0.005), edge(0.99, top), edge(0.2, top)];
        });
        add("lid" + String(i), "stripe", "capPaint", { rows, bend: true });
      }
    }
  }
  // The front instrument island is deliberately left blank. The lower
  // painted belt and rear readouts share its latitude, not its optical IDs.
  if (e.bandHeight > 0) {
    if (!e.projector)
      band("face", "stripe", "capPaint", 0, 1.29, 0.006, e.bandHeight + 0.006, 0.0035, 2, 2);
    const pitch = (tau - 1.32) / e.bands;
    for (let i = 0; i < e.bands; i++)
      band(
        "band" + String(i),
        "stripe",
        "capPaint",
        0.66 + (i + 0.5) * pitch,
        pitch * e.bandWidth,
        0.006,
        e.bandHeight + 0.006,
        0.004,
        2,
        2,
      );
  }
  for (let i = 0; i < e.tallSlots; i++) {
    const a = e.tallSlots === 1 ? Math.PI : 1.24 + (i * (tau - 2.48)) / (e.tallSlots - 1);
    band("slot" + String(i), "hatch", "capPaint", a, 0.21, 0.09, 0.91, 0.006, 1, 4);
    band("slot" + String(i) + ".inset", "vent", "dark", a, 0.152, 0.13, 0.87, 0.008, 1, 4);
    for (let j = 0; j < 3; j++)
      band(
        "slot" + String(i) + ".rib" + String(j),
        "rib",
        "metal",
        a,
        0.15,
        0.29 + 0.2 * j,
        0.31 + 0.2 * j,
        0.009,
        0,
      );
  }

  // The broadest housing must not rise above the target height on a
  // very short cap. A tilted lens spends part of the vertical allowance
  // on protrusion rather than width.
  if (e.radar) {
    const eye = at(rad(p.eyeYaw), e.eyeLevel),
      s = Math.min(p.eye, (h * (1 - e.eyeLevel)) / 1.85);
    const mask = e.paleMask ? "shellPaint" : "capPaint";
    if (e.triangle) {
      const tri = (b: number, z: number) =>
        eye(
          slab(
            [
              [-1.68 * b, 0.9 * b],
              [0, -1.37 * b],
              [1.68 * b, 0.9 * b],
            ],
            -0.012,
            z,
          ),
        );
      add("eyebrow", "sensor", mask, tri(s, 0.013));
      add("eye.trim", "trim", "dark", tri(s * 0.8, 0.015));
      add("eye", "lens", "signal", tri(s * 0.63, 0.017));
    } else {
      add("eyebrow", "sensor", mask, eye(block(0, 0, -0.006, 3.36 * s, 2.7 * s, 0.034, 0.22)));
      add("eye.trim", "trim", "dark", eye(medallion(0, 0, 1.16 * s, 1.16 * s, 0.009, 0.019)));
      add("eye", "lens", "optic", eye(medallion(0, 0, s, s, 0.015, Math.min(0.029, s * 1.2))));
    }
  }
  for (let i = 0; i < e.sensorCount; i++) {
    const a = (i - (e.sensorCount - 1) * 0.5) * 0.244,
      lens = at(a, e.radar ? 0.776 : 0.576);
    const s = Math.min(0.012, radius(e.radar ? 0.776 : 0.576) * 0.083);
    add(
      "sensor" + String(i) + ".rim",
      "sensor",
      "metal",
      lens(medallion(0, 0, s * 1.35, s * 1.35, -0.007, 0.01)),
      1,
    );
    add("sensor" + String(i), "lens", "optic", lens(medallion(0, 0, s, s, 0.009, 0.015)), 1);
  }
  const lamp = (id: string, a: number, paint: DroidFinish) => {
    const mount = at(a, 0.158);
    add(id + ".base", "display", "capPaint", mount(block(0, 0, -0.003, 0.083, 0.056, 0.021)));
    add(id, "lamp", paint, mount(medallion(0, 0, 0.019, 0.019, 0.007, 0.014)));
  };
  if (e.status) lamp("light", 0.046, "signal");
  if (e.crownOptic) {
    // This upward-facing lens is independent of both horizontal
    // projectors. Leave enough headroom for its rim on the shortest cap.
    const q = at(Math.PI - 0.28, 0.825);
    add("up.rim", "socket", "metal", q(medallion(0, 0, 0.016, 0.016, -0.005, 0.01)), 1);
    add("up.lens", "lens", "light", q(medallion(0, 0, 0.012, 0.012, 0.008, 0.015)), 1);
  }
  if (e.aftSignal) {
    lamp("aft", Math.PI - 0.264, "beacon");
    const led = at(Math.PI + 0.72, 0.165);
    add("aft.display", "display", "capPaint", led(block(0, 0, 0, 0.107, 0.046, 0.02)), 1);
    add("aft.readout", "lamp", "light", led(block(0, 0, 0.011, 0.086, 0.019, 0.005)), 1);
    for (let i = 0; i < 2; i++) {
      const port = at(Math.PI - 0.15 - i * 0.128, 0.408);
      add(
        "aft.port" + String(i),
        "sensor",
        "optic",
        port(medallion(0, 0, 0.01, 0.01, -0.004, 0.011)),
        1,
      );
    }
  }
  for (let i = 0; i < e.readouts; i++) {
    const face = at(-0.34 - 0.26 * Math.floor(i / 2), 0.084 + (i % 2) * 0.15);
    add(
      "readout" + String(i),
      "display",
      "capPaint",
      face(block(0, 0, -0.002, 0.052, 0.028, 0.021)),
      1,
    );
    add(
      "readout" + String(i) + ".led",
      "lamp",
      "light",
      face(block(0, 0, 0.01, 0.038, 0.014, 0.005)),
      1,
    );
  }
  for (const back of [false, true]) {
    if (back ? !p.rearOptic : !e.projector) continue;
    const project = at(back ? Math.PI + 0.189 : 0.467, back ? 0.24 : 0.175),
      n = back ? "back" : "projector";
    add(n + ".socket", "socket", "dark", project(medallion(0, 0, 0.034, 0.034, -0.008, 0.008)));
    add(n + ".rim", "trim", "metal", project(medallion(0, 0, 0.027, 0.027, 0.006, p.projection)));
    add(
      n + ".lens",
      "lens",
      back ? "light" : "optic",
      project(medallion(0, 0, 0.017, 0.017, p.projection - 0.003, p.projection + 0.003)),
    );
  }
}
