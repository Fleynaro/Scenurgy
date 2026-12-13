import { model, type DroidFinish } from "../model";
import { astromechRecipes } from "./recipes";
import { refinements } from "./refinements";
import { cutHead } from "./head";
import { cutRear, cutCarriage } from "./body";
import { rad, axle, armour, rod, swivel } from "../geometry";
import {
  arc,
  block,
  curve,
  mapProfile,
  medallion,
  turned,
  type Profile,
  type Station,
} from "../../shared/profiles";
import type { Finish, Role } from "../identity";
import type { Detail } from "../../shared/stock";

/** Scale the 1.09 m reference by its actual silhouette: a cylindrical service
 * body, a separately posed cap, two shoulder carriages and an optional centre
 * foot. Lengths below are nominal metres before outer Scale multipliers. */
export const astromech = model(
  "astromech",
  "R-series astromech · R2–R9",
  "Blend the cap, bearing, optics, circuits, access hatches and stance on one R-series chassis.",
  1.09,
  {
    radius: [0.219, 0.19, 0.241, 0.001, "Barrel radius (m)"],
    dome: [0.278, 0.245, 0.315, 0.001, "Head height (m)"],
    headTurn: [0, -160, 160, 1, "Dome yaw (degrees)"],
    petals: [6, 4, 10, 1, "Crown panels"],
    petalWidth: [0.91, 0.56, 0.96, 0.01, "Painted crown fraction"],
    eye: [0.033, 0.024, 0.043, 0.001, "Radar lens radius (m)"],
    eyeYaw: [-3, -13, 9, 1, "Main optic offset (degrees)"],
    projection: [0.027, 0.012, 0.049, 0.001, "Projection lens depth (m)"],
    ring: [0.015, 0.008, 0.024, 0.001, "Equatorial trim width (m)"],
    doors: [10, 7, 14, 1, "Side and rear hatches"],
    slots: [6, 3, 9, 1, "Front indicators"],
    slats: [4, 2, 7, 1, "Slats per grille"],
    offset: [0.048, 0.035, 0.068, 0.001, "Shoulder centre beyond body (m)"],
    arm: [0.046, 0.039, 0.052, 0.001, "Carriage half-width (m)"],
    foot: [0.324, 0.27, 0.396, 0.002, "Shoe length (m)"],
    spread: [0.015, 0, 0.046, 0.001, "Outward ankle offset (m)"],
    thirdFoot: [false, "Centre foot"],
    leads: [true, "Exposed ankle leads"],
    rearOptic: [true, "Rear dome optic"],
  },
  {
    hull: 0xe8e9e5,
    metal: 0xb5bec5,
    accent: 0x114d9c,
    dark: 0x3d4850,
    optic: 0x101622,
    signal: 0xff3226,
    light: 0x85cafa,
    copper: 0x8e5236,
  },
  [
    ...astromechRecipes,
    [
      "Copper surveyor",
      "Wide chassis on three feet, amber crown and a turned dome.",
      {
        capPaint: 0xaa542c,
        enamel: 0xaa542c,
        accent: 0xaa542c,
        hull: 0xe2ded0,
        headTurn: 34,
        radius: 0.237,
        petals: 8,
        petalWidth: 0.8,
        dome: 0.253,
        thirdFoot: true,
        foot: 0.366,
        slots: 4,
        wear: 0.42,
        polish: 0.21,
      },
    ],
    [
      "Night service",
      "Dark enamel, narrow barrel and luminous side panels.",
      {
        capPaint: 0x299b96,
        shellPaint: 0x788f99,
        accent: 0x299b96,
        hull: 0x364956,
        metal: 0x788f99,
        signal: 0xb9fff3,
        headTurn: -28,
        radius: 0.199,
        petals: 5,
        dome: 0.303,
        leads: false,
        slots: 8,
        spread: 0.03,
        doors: 13,
        slats: 6,
        polish: 0.74,
      },
    ],
  ],
  (d, p, e) => {
    const r = p.radius,
      join = 1.09 - p.dome,
      turn = rad(p.headTurn);
    const drum = (a: number, b: number, radius: number) =>
      turned(
        [
          [a, radius, radius],
          [b, radius, radius],
        ],
        64,
      );
    // The broad white barrel and its shallow conical apron stay continuous
    // under the separately raised panels. No floor support is inferred here.
    d.add("body", "shell", "hull", drum(0.28, join, r), {
      solid: true,
      ...(e ? { sideNormal: ([x, , z]) => [x, 0, z] } : {}),
    });
    d.add(
      "skirt",
      "shell",
      "metal",
      turned(
        [
          [0.221, 0.76 * r, 0.76 * r],
          [0.275, r, r],
          [0.29, r * 0.979, r * 0.979],
        ],
        48,
      ),
      { solid: true },
    );
    d.add("bottom", "trim", "dark", drum(0.213, 0.226, 0.759 * r));
    const belt = (
      name: string,
      role: Role,
      color: DroidFinish,
      angle: number,
      span: number,
      low: number,
      high: number,
      lift: number,
      last: Detail = 2,
    ) => {
      const t = Math.PI / 2 - angle;
      const outer = r + lift;
      d.add(
        "body." + name,
        role,
        color,
        arc(
          "plan",
          [0, 0],
          [outer, outer],
          [t - span / 2, t + span / 2],
          (r - 0.006) / outer,
          low,
          high,
          span > 0.48 ? 16 : 8,
        ),
        { last, ...(e ? { sideNormal: ([x, , z]) => [x, 0, z] } : {}) },
      );
    };
    // Unroll the rear arc left by the two front access doors. Keeping the
    // seams as thin-backed *real* parts makes oblique picks resolve correctly.
    // Reserve a second island opposite the front for the removable aft
    // service bays. Distribute the remaining doors evenly on both flanks.
    if (e) cutRear(d, e, belt, r, join);
    const gap = 2 * Math.PI - (e ? 4.24 : 2.12);
    for (let i = 0; i < p.doors; i++) {
      const split = Math.ceil(p.doors / 2);
      const width = e ? (gap * 0.5) / (i < split ? split : p.doors - split) : gap / p.doors;
      const angle = e
        ? (i < split ? 1 : -1) *
          (1.06 +
            (gap * 0.5 * ((i < split ? i : i - split) + 0.5)) /
              (i < split ? split : p.doors - split))
        : 1.06 + (gap * (i + 0.5)) / p.doors;
      const name = "hatch" + String(i);
      belt(name + ".seam", "insulator", "dark", angle, width * 0.94, 0.413, join - 0.028, 0.002, 1);
      belt(name, "hatch", "hull", angle, width * 0.884, 0.417, join - 0.032, 0.004, 1);
      belt(
        name + ".low",
        "hatch",
        i % 3 === 2 ? "metal" : "hull",
        angle,
        width * 0.88,
        0.298,
        0.389,
        0.004,
        1,
      );
      belt(
        name + ".latch",
        "socket",
        "metal",
        angle,
        width * 0.34,
        join - 0.091,
        join - 0.07,
        0.006,
        0,
      );
    }
    for (const s of [-1, 1]) {
      const n = s < 0 ? "left" : "right";
      belt(n + ".edge", "insulator", "dark", s * 0.845, 0.312, 0.411, join - 0.037, 0.0026, 1);
      belt(
        n + ".door",
        "hatch",
        e?.sideInlay ? "enamel" : "hull",
        s * 0.845,
        0.284,
        0.415,
        join - 0.041,
        0.0043,
      );
      belt(n + ".bottom", "hatch", "metal", s * 0.676, 0.366, 0.3, 0.396, 0.004);
      for (let i = 0; i < 4; i++)
        belt(
          n + ".slot" + String(i),
          "vent",
          "accent",
          s * (0.555 + i * 0.077),
          0.044,
          0.32,
          0.381,
          0.006,
          1,
        );
    }
    // Two opposing asymmetric paddles. A common angular width keeps their
    // silhouette stable as the cylindrical shell becomes broader or narrower.
    if (e && !e.paddles) {
      belt("panel.frame", "trim", "metal", 0, 1.05, join - 0.147, join - 0.034, 0.004);
      belt(
        "panel.inset",
        "grille",
        e.panelSlats ? "dark" : "enamel",
        0,
        0.98,
        join - 0.141,
        join - 0.04,
        0.005,
      );
      for (let i = 0; i < e.panelSlats; i++) {
        const h = 0.092 / e.panelSlats,
          y = join - 0.137 + h * i;
        belt("panel.slat" + String(i), "rib", "metal", 0, 0.94, y, y + h * 0.38, 0.008, 1);
      }
    } else {
      belt("brow", "stripe", "accent", 0, 1.31, join - 0.029, join - 0.007, 0.006);
      for (const s of [-1, 1]) {
        const y = join - (s < 0 ? 0.066 : 0.128),
          n = s < 0 ? "upper" : "lower";
        belt(n + ".recess", "insulator", "dark", 0, 1.269, y - 0.026, y + 0.026, 0.002, 1);
        belt(n + ".plate", "hatch", "hull", 0, 1.245, y - 0.024, y + 0.024, 0.004, 1);
        belt(
          n + ".tab",
          "stripe",
          e ? "enamel" : "accent",
          -0.189 * s,
          0.795,
          y - 0.017,
          y + 0.017,
          0.009,
        );
        belt(
          n + ".thin",
          "stripe",
          e ? "enamel" : "accent",
          0.388 * s,
          0.393,
          y - 0.011,
          y + 0.011,
          0.008,
        );
      }
    }
    // The vent block and readout ladders occupy the gap left under the
    // paddles, never a fixed screen-space position or floating decal.
    const lower = 0.426,
      upper = join - 0.176,
      span = upper - lower;
    belt("ventPlate", "grille", "accent", 0, 0.44, lower, upper, 0.006);
    belt("access", "insulator", "dark", 0.461, 0.392, lower, upper, 0.002, 1);
    belt("access.face", "hatch", "hull", 0.461, 0.363, lower + 0.004, upper - 0.004, 0.004, 1);
    for (let i = 0; i < p.slots; i++) {
      const y = lower + span * (0.05 + (0.72 * i) / p.slots);
      belt(
        "meter" + String(i),
        "display",
        "accent",
        -0.564,
        0.136,
        y,
        y + (0.3 * span) / p.slots,
        0.005,
        1,
      );
    }
    for (let j = 0; j < 2; j++) {
      const y = lower + (span * (j + 0.5)) / 2,
        h = span * 0.205,
        n = "vent" + String(j);
      d.add(n + ".rim", "trim", "metal", medallion(0, y, 0.183 * r, h, r - 0.002, r + 0.012));
      d.add(
        n + ".inside",
        "vent",
        "dark",
        medallion(0, y, 0.15 * r, h * 0.846, r + 0.01, r + 0.014),
      );
      for (let i = 0; i < p.slats; i++) {
        const q = 1.28 * ((i + 0.5) / p.slats - 0.5);
        d.add(
          n + ".slat" + String(i),
          "rib",
          "metal",
          block(
            0,
            y + q * h,
            r + 0.017,
            r * 0.287 * Math.sqrt(1 - q * q),
            (h * 0.55) / p.slats,
            0.009,
          ),
          { last: 1 },
        );
      }
    }
    belt("socket.trim", "trim", "accent", 0, 0.376, 0.295, 0.38, 0.006);
    d.add("socket", "socket", "dark", medallion(0, 0.337, 0.035, 0.035, r + 0.002, r + 0.012));
    d.add(
      "socket.hub",
      "socket",
      "metal",
      medallion(0, 0.337, 0.014, 0.014, r + 0.011, r + 0.014),
      { last: 1 },
    );
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      d.add(
        "socket.pin" + String(i),
        "socket",
        "accent",
        medallion(
          0.024 * Math.sin(a),
          0.337 + 0.024 * Math.cos(a),
          0.005,
          0.005,
          r + 0.011,
          r + 0.016,
        ),
        { last: 0 },
      );
    }

    // Recessed service hatch beside the status ladder. The hatch and
    // lower trim follow the circular wall rather than tangent rectangles.
    belt(
      "service.gasket",
      "insulator",
      "dark",
      -0.341,
      0.162,
      lower + 0.011,
      lower + 0.699 * span,
      0.0028,
      1,
    );
    belt(
      "service",
      "hatch",
      "hull",
      -0.341,
      0.136,
      lower + 0.015,
      lower + 0.699 * span - 0.004,
      0.004,
      1,
    );
    for (const s of [-1, 1]) {
      const n = s < 0 ? "left" : "right";
      belt(n + ".ledge", "insulator", "metal", s * 0.361, 0.661, 0.394, 0.419, 0.003, 1);
      belt(n + ".rail", "trim", "hull", s * 0.361, 0.635, 0.397, 0.416, 0.0045, 1);
      // The two ribbed carriers beneath the apron stop above the deck.
      const x = s * r * 0.59;
      d.add(
        n + ".carrier",
        "support",
        "metal",
        turned(
          [
            [0.165, 0.034, 0.044, x, 0],
            [0.235, 0.045, 0.05, x, 0],
          ],
          16,
        ),
      );
      for (let i = 0; i < 4; i++) {
        const y = 0.17 + i * 0.013;
        d.add(
          n + ".carrier.rib" + String(i),
          "rib",
          "dark",
          turned(
            [
              [y, 0.04 + i * 0.002, 0.05, x, 0],
              [y + 0.006, 0.04 + i * 0.002, 0.05, x, 0],
            ],
            16,
          ),
          { last: 1 },
        );
      }
    }
    if (e) cutHead(d, p, e);
    else {
      // Sealed workshop-era plates must reproduce their old profile and
      // ordering. New controls never enter this retained cap path.
      // A low collar and an ellipsoidal cap. Stop the curved surface shy of
      // the pole and close it with a tiny disk rather than a ring of zero area.
      const equator = join + 0.051,
        cap = p.dome - 0.051;
      const globe: Station[] = curve(10, (t) => {
        const e = 1.505 * t,
          rr = Math.cos(e) * r;
        return [equator + Math.sin(e) * cap, rr, rr];
      });
      const head = (
        name: string,
        role: Role,
        tint: Finish,
        profile: Profile,
        last: Detail = 2,
        solid = false,
      ) => {
        d.add("head." + name, role, tint, swivel(profile, turn), { last, solid });
      };
      head("collar", "trim", "metal", drum(join, equator + 0.002, r), 2, true);
      head("bearing", "insulator", "dark", drum(join - 0.004, join + 0.004, r + 0.001));
      head(
        "ring",
        "stripe",
        "accent",
        drum(join + 0.031 - p.ring / 2, join + 0.031 + p.ring / 2, r + 0.002),
      );
      head("cap", "dome", "metal", turned(globe, 64), 2, true);
      head("crown", "hatch", "accent", drum(1.0875, 1.09, r * 0.097));
      // Each petal follows both angular coordinates of the dome. Convex thin
      // latitude strips stay within a few mm of the silver skin even at far LOD.
      function patch(
        name: string,
        centre: number,
        width: number,
        low: number,
        high: number,
        lift: number,
        last: Detail = 2,
      ) {
        const rows = curve(12, (t) => {
          const a = centre + (t - 0.5) * width;
          const at = (e: number, delta: number): [number, number, number] => [
            (r + delta) * Math.cos(e) * Math.sin(a),
            equator + (cap + delta) * Math.sin(e),
            (r + delta) * Math.cos(e) * Math.cos(a),
          ];
          return [at(low, -0.006), at(low, lift), at(high, lift), at(high, -0.006)];
        });
        head(name, "stripe", "accent", { rows, bend: true }, last);
      }
      for (let i = 0; i < p.petals; i++) {
        const pitch = (2 * Math.PI) / p.petals,
          angle = (i + 0.5) * pitch;
        for (let j = 0; j < 3; j++)
          patch(
            "petal" + String(i) + ".strip" + String(j),
            angle,
            pitch * p.petalWidth,
            0.858 + 0.178 * j,
            1.036 + 0.178 * j,
            0.0028,
          );
      }
      // Reserve the front centre for the large black eye and small instruments.
      for (let i = 0; i < 11; i++) {
        const pitch = (2 * Math.PI - 1.35) / 11;
        patch("band" + String(i), 0.675 + (i + 0.5) * pitch, 0.902 * pitch, 0.009, 0.282, 0.004);
      }
      // Lens frames use the *normal* of an ellipse. The unscaled radial vector
      // would tilt the eye incorrectly on a flatter replacement dome.
      const atLens = (yaw: number, e: number) => (q: Profile) => {
        const tilt = Math.atan2(r * Math.sin(e), cap * Math.cos(e));
        const s = Math.sin(tilt),
          c = Math.cos(tilt);
        return swivel(
          mapProfile(q, ([u, v, h]) => [
            u,
            equator + cap * Math.sin(e) + v * c + h * s,
            r * Math.cos(e) - v * s + h * c,
          ]),
          yaw,
        );
      };
      const eye = atLens(rad(p.eyeYaw), 0.548);
      head(
        "eyebrow",
        "sensor",
        "accent",
        eye(block(0, 0, -0.007, p.eye * 3.42, p.eye * 2.81, 0.03, 0.21)),
      );
      head(
        "eye.trim",
        "trim",
        "dark",
        eye(medallion(0, 0, p.eye * 1.13, p.eye * 1.13, 0.006, 0.018)),
      );
      head("eye", "lens", "optic", eye(medallion(0, 0, p.eye, p.eye, 0.016, 0.029)));
      head(
        "eye.glint",
        "lens",
        "metal",
        eye(medallion(-p.eye * 0.42, p.eye * 0.42, p.eye * 0.109, p.eye * 0.109, 0.028, 0.03)),
        0,
      );
      const status = atLens(0.059, 0.148);
      head("light.base", "display", "accent", status(block(0, 0, -0.003, 0.092, 0.061, 0.019)));
      head("light", "lamp", "signal", status(medallion(0, 0, 0.018, 0.018, 0.005, 0.012)));
      for (let i = 0; i < 2; i++) {
        const face = atLens(-0.351, 0.088 + 0.134 * i);
        head(
          "readout" + String(i),
          "display",
          "accent",
          face(block(0, 0, -0.003, 0.057, 0.029, 0.021)),
          1,
        );
        head(
          "readout" + String(i) + ".led",
          "lamp",
          "light",
          face(block(0, 0, 0.008, 0.04, 0.016, 0.004)),
          1,
        );
      }
      for (const back of [false, true]) {
        if (back && !p.rearOptic) continue;
        const project = atLens(back ? Math.PI + 0.09 : 0.456, back ? 0.376 : 0.179),
          n = back ? "back" : "projector";
        head(
          n + ".socket",
          "socket",
          "dark",
          project(medallion(0, 0, 0.034, 0.034, -0.009, 0.006)),
        );
        head(
          n + ".rim",
          "trim",
          "metal",
          project(medallion(0, 0, 0.026, 0.026, 0.003, p.projection)),
        );
        head(
          n + ".lens",
          "lens",
          "optic",
          project(medallion(0, 0, 0.017, 0.017, p.projection - 0.003, p.projection + 0.003)),
        );
      }
    }
    // Arched shoulders carry independent side yokes. Each sole has its own
    // verified load point. The optional forward shoe changes physical support,
    // not just the visible shell. The ground never moves with the head.
    for (const s of [-1, 1]) {
      const n = s < 0 ? "left" : "right",
        x = s * (r + p.offset),
        bx = x + p.spread * s,
        w = p.arm,
        y = join - 0.078;
      if (e) cutCarriage(d, e, s, n, x, bx, y, w);
      d.add(n + ".hub", "joint", "metal", axle([s * r, y, 0], 0.072, p.offset * 2.1, 24), {
        solid: true,
      });
      d.add(n + ".shoulder", "shoulder", "hull", axle([x, y, 0], 0.078, 2 * w, 32), {
        solid: true,
      });
      d.add(n + ".cap", "joint", "metal", axle([x + s * w, y, 0], 0.049, 0.018, 24));
      d.add(n + ".cap.ring", "trim", "accent", axle([x + s * (w + 0.009), y, 0], 0.034, 0.009), {
        last: 1,
      });
      d.add(
        n + ".arm",
        "arm",
        "hull",
        armour([
          [0.235, w * 0.927, 0.057, bx, 0],
          [0.309, w, 0.063, bx, 0],
          [y - 0.134, w, 0.062, x, 0],
          [y, w, 0.077, x, 0],
        ]),
        { solid: true },
      );
      d.add(
        n + ".spine",
        "stripe",
        "accent",
        armour([
          [0.324, w * 0.404, 0.01, bx + s * w * 0.382, 0.059],
          [y - 0.162, w * 0.404, 0.01, x + s * w * 0.382, 0.058],
        ]),
      );
      d.add(
        n + ".socket",
        "socket",
        "metal",
        block(x, y - 0.144, 0.058, 1.42 * w, 0.027, 0.028, 0.18),
        { last: 1 },
      );
      d.add(n + ".joint", "ankle", "metal", axle([bx, 0.21, 0], 0.046, w * 1.7), { solid: true });
      d.add(n + ".ankle", "ankle", "hull", block(bx, 0.169, 0, w * 1.14, 0.118, 0.075, 0.2), {
        solid: true,
      });
      const z = p.foot * 0.074;
      d.add(
        n + ".sole",
        "foot",
        "hull",
        armour([
          [0, 0.086, p.foot * 0.5, bx, z],
          [0.047, 0.081, p.foot * 0.47, bx, z],
          [0.124, 0.054, p.foot * 0.29, bx, z],
          [0.151, 0.049, p.foot * 0.216, bx, z],
        ]),
        { solid: true, foot: [bx, z, p.thirdFoot ? 12 : 16] },
      );
      d.add(n + ".toe", "pad", "metal", block(bx, 0.02, z + p.foot * 0.49, 0.102, 0.017, 0.018), {
        last: 1,
      });
      d.add(
        n + ".heel",
        "pad",
        "hull",
        block(bx - 0.055 * s, 0.112, z, 0.044, 0.104, 0.233, 0.31),
        { last: 1 },
      );
      const count = e?.leadLoops ?? 2,
        gauge = e?.leadRadius ?? 0.006;
      for (let i = 0; i < Math.max(2, count); i++) {
        // Both ends of each lead sit inside a socket even on the short
        // shoe; otherwise changing foot length would leave dangling tips.
        const leadX = bx + s * (i - 0.5) * 0.029;
        const front = z + p.foot * 0.357;
        if (i < 2) {
          d.add(
            n + ".piston.cap" + String(i),
            "socket",
            "hull",
            block(leadX, 0.2, 0.052, 0.027, 0.047, 0.054, 0.23),
            { last: 1 },
          );
          d.add(
            n + ".piston.tip" + String(i),
            "socket",
            "metal",
            block(leadX, 0.082, front, 0.026, 0.034, 0.038, 0.21),
            { last: 1 },
          );
          d.add(
            n + ".piston" + String(i),
            "support",
            "metal",
            rod([leadX, 0.081, front], [leadX, 0.202, 0.065], 0.012, 0.009),
            { last: 1 },
          );
        }
        if (p.leads && i < count) {
          const cableX = i === 2 ? bx : leadX;
          const z0 = front + 0.012 * i;
          const a: [number, number, number] = [cableX, 0.09, z0],
            b: [number, number, number] = [bx + s * 0.084, 0.096, z0 - 0.018],
            c: [number, number, number] = [bx + s * 0.039, 0.139, 0.022];
          d.add(n + ".lead" + String(i) + ".front", "wire", "copper", rod(a, b, gauge), {
            last: 0,
          });
          d.add(n + ".lead" + String(i) + ".return", "wire", "copper", rod(b, c, gauge), {
            last: 0,
          });
        }
      }
    }
    if (p.thirdFoot) {
      d.add(
        "centre.post",
        "support",
        "metal",
        armour([
          [0.096, 0.038, 0.063, 0, 0.196],
          [0.24, 0.049, 0.058, 0, 0.081],
        ]),
        { solid: true },
      );
      d.add(
        "centre.sole",
        "foot",
        "hull",
        armour([
          [0, 0.064, 0.116, 0, 0.198],
          [0.052, 0.061, 0.108, 0, 0.198],
          [0.118, 0.04, 0.069, 0, 0.165],
        ]),
        { solid: true, foot: [0, 0.198, 8] },
      );
    }
  },
  refinements,
);
