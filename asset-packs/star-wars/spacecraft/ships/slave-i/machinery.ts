import { station } from "./surfaces";
import type { Vec3 } from "@scenurgy/contracts";
import { type Drawing, sides, hand, add, sub, mul, lerp, up, across, front } from "./surfaces";

/** @param d - Shared hull drawing. The rear view has three luminous
 * surfaces: a broad, round-ended aperture and two separate round drives.
 * All three recess into the keel so the landed hull sits on hardware,
 * never on a glowing panel or a cosmetic ground shadow. */
export function machinery(d: Drawing) {
  const { p } = d;
  const disc = (
    name: string,
    parent: string,
    y: number,
    z: number,
    r: number,
    coat: "dark" | "metal" | "sand",
  ) => {
    d.put(name, "drum", parent, [0, y, z], coat, (s) => {
      s.tube([0, y, z], [0, 0.43, z], r, r, s.n(48, 28, 14));
    });
  };
  disc("distributor", "body", 0.29, -6.27, 2.14, "sand");
  disc("distributor.inner", "distributor", 0.245, -6.27, 1.33, "dark");
  disc("distributor.bell", "distributor", 0.19, -6.27, 1.19, "metal");
  d.box(
    "distributor.brace",
    "brace",
    "distributor",
    [0, 0.165, -6.27],
    [4.33, 0.17, 0.36],
    "dark",
    1,
  );
  disc("distributor.plug", "distributor", 0.061, -6.27, 0.33, "sand");
  for (const [id, y, r, coat] of [
    ["bar", 0.29, 0.63, "dark"],
    ["bar.rim", 0.207, 0.51, "metal"],
    ["bar.core", 0.142, 0.413, "drive"],
  ] as const) {
    d.put(
      id,
      id === "bar.core" ? "drive" : "jet",
      id === "bar" ? "body" : "bar",
      [0, y, -3.48],
      coat,
      (s) => {
        // A capsule rather than an elongated ellipse: the long sides remain
        // straight while each end maintains the same machined lip thickness.
        s.box([0, (y + 0.42) / 2, -3.48], [4.26, 0.42 - y, r * 2]);
        for (const side of sides) {
          const v: Vec3 = [side * 2.13, y, -3.48];
          s.ring(
            v,
            across,
            front,
            r,
            0,
            s.n(16, 9, 6),
            side < 0 ? Math.PI / 2 : -Math.PI / 2,
            Math.PI,
          );
        }
      },
    );
  }
  d.box("belt", "brace", "body", [0, 0.31, -2.09], [6.53, 0.33, 1.3], "sand");
  d.box("keel", "panel", "body", [0, 0.24, 2.85], [1.13, 0.31, 2.96], "dark");
  for (const side of sides) {
    const key = hand(side),
      x = side * 1.78,
      jet = key + ".jet";
    for (const [part, y, r, coat] of [
      ["", 0.22, 1.38, "dark"],
      [".bezel", 0.142, 1.19, "metal"],
      [".lip", 0.106, 1.065, "shadow"],
      [".core", 0.08, 1, "drive"],
      [".plug", 0.047, 0.17, "sand"],
    ] as const) {
      const radius = p.nozzle * r,
        c: Vec3 = [x, y, 0];
      d.put(jet + part, part === ".core" ? "drive" : "jet", part ? jet : "body", c, coat, (s) => {
        s.tube(c, [x, 0.44, 0], radius, radius * 1.05, s.n(36, 20, 12));
      });
    }
    for (const z of [-4.5, 3.35]) {
      const owner = key + (z > 0 ? ".fore" : ".aft");
      d.box(
        owner,
        "foot",
        "body",
        [side * 3.16, 0.206, z],
        [0.69, 0.412, 1.94],
        "shadow",
        2,
        0,
        true,
      );
      d.box(
        owner + ".shoe",
        "flange",
        owner,
        [side * 3.16, 0.271, z],
        [0.83, 0.2, 2.17],
        "metal",
        1,
      );
    }
    if (p.panels) {
      for (let i = 0; i < 4; i++) {
        const z = 1.78 + i * 1.42,
          xx = side * (2.13 - 0.25 * i),
          name = key + ".pump" + String(i);
        d.box(name, "panel", "body", [xx, 0.3, z], [1.14, 0.36, 1.21], i % 2 ? "metal" : "dark", 1);
        for (let j = 0; j < 5; j++)
          d.box(
            name + ".fin" + String(j),
            "vent",
            name,
            [xx - 0.32 + j * 0.16, 0.096, z],
            [0.074, 0.07, 0.7],
            "shadow",
            0,
          );
      }
      for (let i = 0; i < 3; i++) {
        const name = key + ".line" + String(i),
          xx = side * (0.68 + i * 0.18);
        d.rod(name, "pipe", "keel", [xx, 0.144, 1.3], [xx, 0.144, 6.86], 0.065, "metal", 1);
        d.box(name + ".sleeve", "flange", name, [xx, 0.15, 3.56], [0.17, 0.19, 0.15], "gold", 0);
      }
      for (let i = 0; i < 3; i++) {
        const xx = side * (0.71 + i * 0.94),
          name = key + ".unit" + String(i);
        d.box(name, "panel", "belt", [xx, 0.114, -2.09], [0.77, 0.12, 0.92], "dark", 1);
        d.box(name + ".lid", "panel", name, [xx, 0.058, -2.09], [0.61, 0.059, 0.73], "metal", 1);
      }
    }
    bearing(d, side);
  }
}

/** @param d - Drawing. @param side - Sign of the outboard axis.
 * Partial shells leave a visible hollow for the moving wing. Concentric
 * rings and radial blades share the same angular stations. The root bearing
 * never intrudes on the roughly four-metre-wide pressure compartment. */
function bearing(d: Drawing, side: number) {
  const { p } = d,
    key = hand(side) + ".bearing";
  const at = (x: number, r = 0, a = 0): Vec3 => [
    side * x,
    3.88 + r * Math.cos(a),
    -2.25 + r * Math.sin(a),
  ];
  const centre = at(3.4),
    r = p.shoulder;
  // Wheel-pant cross-section measured as axial distance and radial scale.
  // Roll the outer edge into the dark hub rather than closing the opening.
  const rings = [
    [1.92, 0.91],
    [2.45, 1],
    [3.14, 0.966],
    [3.69, 0.83],
    [3.76, 0.79],
    [3.67, 0.745],
    [2.58, 0.719],
  ] as const;
  d.put(key, "hub", "body", centre, "sand", (s) => {
    const n = s.n(40, 24, 12);
    for (let j = 0; j < rings.length - 1; j++) {
      const [x, u] = station(rings, j),
        [z, v] = station(rings, j + 1);
      for (let i = 0; i < n; i++) {
        const a = (i / n - 0.5) * 4.51,
          b = ((i + 1) / n - 0.5) * 4.51;
        const norm = (t: number): Vec3 => [
          side * (u - v) * r,
          (z - x) * Math.cos(t),
          (z - x) * Math.sin(t),
        ];
        const f = at(x, r * u, a),
          g = at(x, r * u, b);
        s.sheet(norm(a), f, g, at(z, r * v, b), at(z, r * v, a), (q) =>
          norm(q === f || Math.abs(q[2] - at(z, r * v, a)[2]) < 0.00001 ? a : b),
        );
      }
    }
  });
  d.put(key + ".hub", "hinge", key, at(2.78), "shadow", (s) => {
    s.tube(at(2.43), at(2.72), r * 0.79, r * 0.78, s.n(36, 22, 10));
  });
  d.rod(key + ".shaft", "hinge", key, at(2.69), at(4.04), 0.61, "dark", 2, 0.53);
  d.rod(key + ".bearing", "rim", key, at(3.76), at(4.12), 0.64, "metal", 1);
  for (let i = 0; i < p.ribs; i++) {
    const theta = -2.25 + (4.5 * i) / (p.ribs - 1);
    d.rod(
      key + ".rib" + String(i),
      "rib",
      key,
      at(2.8, r * 0.43, theta),
      at(3.54, r * 0.747, theta),
      0.077,
      "metal",
      1,
      0.12,
    );
  }
  const root = at(3.75),
    end: Vec3 = [side * (p.span / 2 - 0.39), p.gear ? p.wingDrop : 3.88, -2.25];
  const rail = (t: number) => add(root, mul(sub(end, root), t));
  // Seen edge-on when landed, the outboard foil presents its broad
  // face in flight. Retain the full reference chord along -Z in the hull;
  // rolling it a second time would collapse the wing into a line head-on.
  const span = p.span / 2,
    inner = span - 4.03;
  const atFoil = (t: number, h: number, z = 0): Vec3 =>
    add(end, [side * (lerp(inner, span, t) - span + 0.39), z, (-h * p.wingChord) / 100]);
  const arm = key + ".arm";
  d.rod(arm, "arm", key, root, end, 0.285, "sand", 2, 0.22);
  for (let i = 0; i < 6; i++)
    d.rod(
      arm + ".ring" + String(i),
      "flange",
      arm,
      rail(0.096 + i * 0.12),
      rail(0.113 + i * 0.12),
      0.352,
      i % 2 ? "dark" : "metal",
      1,
    );
  const wing = key + ".wing";
  const w = up;
  // A clipped outer tip and an open triangle beneath the spar are both
  // structural, retained even on far. Coordinates in chord lengths in metres.
  const band = (
    id: string,
    x: number,
    y: number,
    a: number,
    b: number,
    c: number,
    e: number,
    coat: "sand" | "metal" | "dark" | "gold",
  ) => {
    d.put(
      id,
      "sail",
      id === wing ? key : wing,
      atFoil((x + y) / 2, (a + b + c + e) * 0.25),
      coat,
      (s) => {
        const pts = (z: number) =>
          [atFoil(x, a, z), atFoil(y, b, z), atFoil(y, c, z), atFoil(x, e, z)] as const;
        for (const sign of sides) s.sheet(mul(w, sign), ...pts(sign * 0.096));
        const v = pts(0),
          out = mul(front, -1);
        for (let i = 0; i < 4; i++) {
          const start = station(v, i),
            finish = station(v, (i + 1) % 4);
          // End walls use the same transverse thickness as the skins.
          s.sheet(
            i % 2 === 0 ? mul(out, i ? -1 : 1) : [i === 1 ? side : -side, 0, 0],
            add(start, mul(w, -0.096)),
            add(start, mul(w, 0.096)),
            add(finish, mul(w, 0.096)),
            add(finish, mul(w, -0.096)),
          );
        }
      },
    );
  };
  band(wing, 0, 1, 0.32, 0.27, -0.37, -0.37, "dark");
  band(wing + ".vane", 0.032, 0.995, 1.34, 1.57, 0.22, 0.22, "sand");
  band(wing + ".return", 0, 0.68, -1.28, -0.39, -1.74, -2.61, "sand");
  band(wing + ".tip", 0.68, 0.995, -0.36, -0.28, -0.79, -1.76, "sand");
  band(wing + ".tab", 0.04, 0.21, -2.28, -2.05, -2.46, -2.62, "gold");
  d.rod(
    wing + ".strut",
    "strut",
    wing,
    atFoil(0.028, -0.29),
    atFoil(0.045, -1.49),
    0.108,
    "metal",
    2,
  );
  d.rod(
    wing + ".stay",
    "strut",
    wing,
    atFoil(0.105, -0.28),
    atFoil(0.58, -0.85),
    0.057,
    "metal",
    1,
  );
  for (let i = 0; i < p.louvers; i++) {
    const t = (i + 1) / (p.louvers + 1);
    d.rod(
      wing + ".rib" + String(i),
      "rib",
      wing,
      atFoil(0.03, 0.3 + t, 0.114),
      atFoil(0.998, 0.3 + 1.2 * t, 0.114),
      0.046,
      "metal",
      1,
    );
  }
  d.rod(wing + ".hub", "hub", wing, atFoil(0.92, 0, 0), atFoil(1, 0, 0), 0.327, "metal", 2);
  for (const t of [0.09, 0.9]) {
    const name = wing + (t < 0.5 ? ".inner" : ".outer");
    d.rod(
      name,
      "rim",
      wing,
      atFoil(t, 0.17, 0.1),
      atFoil(t, 1.35 + t * 0.2, 0.1),
      0.091,
      "metal",
      1,
    );
    d.rod(
      name + ".actuator",
      "strut",
      wing,
      atFoil(t, -0.11, 0.14),
      atFoil(t, -1.04, 0.14),
      0.065,
      "dark",
      1,
    );
  }
  d.rod(
    wing + ".lip",
    "rim",
    wing,
    atFoil(0.036, 1.31, 0.13),
    atFoil(0.99, 1.54, 0.13),
    0.093,
    "metal",
    1,
  );
  d.rod(
    wing + ".tube",
    "pipe",
    wing,
    atFoil(0.021, -0.17, 0.09),
    atFoil(0.961, -0.17, 0.09),
    0.076,
    "metal",
    1,
  );
  d.solid(wing, atFoil(0.5, 0), [4.02, 0.51, 0.47]);
}
