import type { Paint, Truck, V } from "@scenurgy/vehicles-pack/trucks/coachbuilder";
import { press, turns } from "./press";
import { sides, sweptWingLampPlane, type Plan } from "./plan";

/** @param t - Chassis and cab assembly. @param a - Resolved stamped mask.
 * Full-width masks carry lamps outside the central airflow opening. Other
 * patterns can wear either the early inset badge or broad late face. */
function radiator(t: Truck, a: Plan) {
  const { deck, p, mask, head } = a;
  const wide = p.lampMount === "mask",
    shield = p.grille === "shield",
    vertical = p.grille === "vertical",
    profiled = a.rolled;
  // Front crossmember ends at -0.11. Keep the grille perforations ahead
  // of it, and put the bonnet's rolled edge above this stationary pressing.
  const low = deck - (profiled ? 0.135 : 0.345),
    high = head - (profiled ? 0.019 : a.square ? 0.116 : 0.168),
    H = high - low;
  const half = wide ? p.width / 2 - 0.046 : mask;
  const center = (low + high) / 2,
    w = wide ? Math.min(mask, half - 0.38) : mask - 0.057;
  const faceZ = profiled ? -0.265 : -0.073;
  t.add("cab.mask", "RadiatorGrille", [0, center, faceZ - 0.091], ["accent"], (m) => {
    press(
      m,
      "accent",
      [0, center, faceZ - 0.091],
      [half * 2, H, 0.181],
      a.square ? 0.04 : wide ? 0.19 : 0.113,
      2,
      a.square ? 0.028 : 0.064,
    );
  });
  const h = H - (profiled ? 0.074 : 0.203);
  t.add("cab.mask.slats", "GrilleBlade", [0, center, -0.067], ["void", "gear"], (m) => {
    // Each drawn slot has a rounded end and an inset shadow. Separators
    // belong to painted sheet metal, not to a screen-sized black decal.
    const slot = (x: number, y: number, width: number, height: number) => {
      const r = Math.min(width, height) * 0.39;
      press(m, "gear", [x, y, faceZ], [width, height, 0.011], r);
      press(
        m,
        "void",
        [x, y + 0.003, faceZ + 0.006],
        [width - 0.009, height - 0.01, 0.009],
        r * 0.87,
      );
    };
    const y = high - (profiled ? 0.085 : 0.133);
    if (shield || vertical) {
      const count = shield ? 5 : 8;
      const pitch = (w - 0.016) / count;
      const span = shield ? h * (profiled ? 0.668 : 0.684) : h;
      for (const sign of [-1, 1])
        for (let i = 0; i < count; i++)
          slot(
            sign * (0.016 + (i + 0.5) * pitch),
            y - span / 2,
            pitch * (shield ? (profiled ? 0.61 : 0.67) : 0.61),
            span - 0.006,
          );
      if (shield)
        for (const sign of [-1, 1])
          for (const k of profiled ? [0.825] : [0.77, 0.92])
            slot(
              sign * w * 0.51,
              y - k * h,
              w * (profiled ? 0.78 : 0.95),
              h * (profiled ? 0.112 : 0.091),
            );
    } else {
      const ladder = p.grille === "ladder",
        broad = p.grille === "wide",
        pair = p.grille === "paired";
      const rows = ladder ? 11 : broad ? 7 : pair ? 5 : 3;
      for (let j = 0; j < rows; j++) {
        const pitch = h / rows;
        const n = pair && j < 3 ? 5 : 1;
        const span = (w - (j === 0 || j === rows - 1 ? 0.022 : 0)) / n;
        for (const sign of [-1, 1])
          for (let i = 0; i < n; i++) {
            const x = sign * (span * (i + 0.5));
            slot(
              x,
              y - pitch * (j + 0.5),
              span - (n > 1 ? 0.035 : 0.042),
              pitch * (ladder ? 0.66 : broad ? 0.67 : 0.728),
            );
          }
      }
    }
  });
  // Small raised Cyrillic logotype. Identity comes from the local family
  // stamp, never text pasted from the photographed number plates.
  if (profiled && shield) return;
  t.add(
    "cab.mask.badge",
    "Emblem",
    [0, high - 0.066, faceZ],
    ["chrome", "gear"],
    (m) => {
      const Y = high - 0.066;
      press(m, "gear", [0, Y, faceZ + 0.002], [0.258, 0.083, 0.026], 0.032);
      const lines = [
        [
          [-0.102, 0.03],
          [-0.061, 0.03],
          [-0.055, 0.008],
          [-0.084, 0],
          [-0.055, -0.008],
          [-0.061, -0.03],
          [-0.102, -0.03],
        ],
        [
          [-0.03, 0.03],
          [-0.03, -0.03],
          [0.019, 0.03],
          [0.019, -0.03],
        ],
        a.early && p.grille === "ladder"
          ? [
              [0.096, 0.03],
              [0.05, 0.03],
              [0.05, -0.03],
              [0.096, -0.03],
            ]
          : [
              [0.042, -0.03],
              [0.058, 0.03],
              [0.095, 0.03],
              [0.095, -0.03],
            ],
      ] as const;
      for (const line of lines) {
        let last: V | undefined;
        for (const [x, v] of line) {
          const node: V = [x, Y + v, faceZ + 0.02];
          if (last) m.rod("chrome", last, node, 0.005, 5);
          last = node;
        }
      }
    },
    1,
  );
}

/** @param t - Cab. @param a - Full drawing. @param seed - Stable plate seed.
 * The headlamp housing and gasket are passive; the reflector face alone
 * emits. An outboard guard attaches to the pod and survives at Mid. */
export function face(t: Truck, a: Plan, seed: number) {
  const { p, deck, mask } = a;
  radiator(t, a);
  const bumper = p.lampMount === "bumper",
    wing = p.lampMount === "wing";
  const low = deck - (a.swept ? 0.238 : 0.441);
  t.add("cab.bumper", "Bumper", [0, low, -0.053], ["gear", "frame"], (m) => {
    if (a.swept) {
      // Align the front bumper to the suspension plan origin.
      press(m, "gear", [0, low, -0.102], [p.width - 0.018, 0.222, 0.211], 0.064, 2, 0.057);
      press(m, "gear", [0, low + 0.119, -0.128], [p.width - 0.043, 0.045, 0.252], 0.123, 1, 0.021);
      if (!m.level)
        for (const { s } of sides)
          for (let i = 0; i < 11; i++)
            m.box(
              "frame",
              [s * (p.width * 0.485 - i * 0.03), low + 0.143, -0.128],
              [0.009, 0.008, 0.151],
            );
    } else
      press(m, "gear", [0, low, -0.07], [p.width - 0.036, bumper ? 0.269 : 0.19, 0.142], 0.034);
    for (const s of [-1, 1]) {
      m.box("frame", [s * 0.382, low + 0.112, -0.205], [0.102, 0.334, 0.142]);
      m.box("gear", [s * (p.width / 2 - 0.073), low, -0.178], [0.105, 0.174, 0.124]);
    }
  });
  if (p.plate)
    t.add(
      "cab.bumper.plate",
      "RegistrationPlate",
      [0, low, 0.012],
      ["black", "white"],
      (m) => {
        m.box("white", [0, low, 0.008], [0.463, 0.11, 0.014]);
        // A seeded seven-segment fleet number independent of glazing or lighting.
        const digits = [0x3f, 6, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 7, 0x7f, 0x6f];
        for (let j = 0; j < 6; j++) {
          const n = Math.floor(seed / 10 ** j) % 10;
          for (let bit = 0; bit < 7; bit++) {
            if (!((digits[n] ?? 0) & (1 << bit))) continue;
            const bar = bit % 3 === 0;
            const x = (2.5 - j) * 0.064 + (bar ? 0 : bit < 3 ? 0.019 : -0.019);
            const y =
              bit === 6
                ? 0
                : bit === 0
                  ? 0.035
                  : bit === 3
                    ? -0.035
                    : bit === 1 || bit === 5
                      ? 0.018
                      : -0.018;
            m.box(
              "black",
              [x, low + y, 0.017],
              bar ? [0.037, 0.007, 0.004] : [0.007, 0.035, 0.004],
            );
          }
        }
      },
      1,
    );
  for (const { s, name } of sides) {
    const id = "cab." + name + ".lamp";
    const x =
      s * (wing ? (p.width / 2 + mask) / 2 - (a.swept ? 0.112 : 0.044) : p.width / 2 - 0.243);
    const y = bumper
      ? low
      : wing && a.swept
        ? deck + 0.081
        : wing && p.wings === "separate"
          ? deck + 0.03
          : deck - 0.084 + (wing ? -0.016 : p.grille === "early" ? 0.217 : 0);
    // Cover plates the stock leading edge. Seat the pod lip on its outer
    // surface, not on the fender sweep station: the housing still extends in.
    const z = bumper
      ? 0.008
      : wing
        ? a.swept
          ? sweptWingLampPlane(a.front, p.radius + 0.084) + 0.003
          : p.wings === "separate"
            ? -a.front + p.radius + 0.045
            : -0.189
        : -0.056;
    const radius = bumper ? 0.101 : a.swept && wing ? 0.103 : 0.112;
    t.add(id, "Headlamp", [x, y, z], ["cab", "black", "chrome"], (m) => {
      const n = turns(m);
      m.rod("cab", [x, y, z - 0.22], [x, y, z], radius * 1.23, n, true, true);
      m.rod("black", [x, y, z - 0.008], [x, y, z + 0.009], radius * 1.11, n, true, true);
      m.rod("chrome", [x, y, z + 0.009], [x, y, z + 0.021], radius, n, true, true);
      if (wing && p.wings === "separate")
        m.beam("cab", [x, y, z - 0.13], [x, deck - 0.178, z - 0.224], 0.13, 0.125);
    });
    const lamp = (
      part: string,
      role: string,
      paint: Paint,
      X: number,
      Y: number,
      Z: number,
      R: number,
    ) => {
      t.add(part, role, [X, Y, Z], [paint], (m) => {
        m.rod(paint, [X, Y, Z], [X, Y, Z + 0.021], R, turns(m), true, true);
      });
    };
    lamp(id + ".lens", "Projector", "head", x, y, z + 0.021, radius * 0.876);
    const dy = bumper
      ? 0
      : wing
        ? a.swept
          ? -0.102
          : 0.004
        : p.grille === "early"
          ? -0.258
          : 0.231;
    const ix = bumper ? x + 0.15 * s : wing ? x + (a.swept ? 0.159 : 0.199) * s : x;
    t.add(id + ".base", "Casting", [ix, y + dy, z], ["black"], (m) => {
      m.rod("black", [ix, y + dy, z - 0.165], [ix, y + dy, z + 0.018], 0.065, turns(m));
    });
    lamp(id + ".signal", "DirectionIndicator", "amber", ix, y + dy, z + 0.018, 0.053);
    if (p.guards)
      t.add(
        id + ".cage",
        "GuardRail",
        [x, y, z + 0.059],
        ["gear"],
        (m) => {
          if (a.swept && wing) {
            const A = x - s * 0.217,
              B = x + s * 0.254,
              hi = y + 0.133,
              lo = y - 0.164;
            const pts: V[] = [
              [A, lo, z + 0.079],
              [A, hi - 0.008, z + 0.079],
              [x + s * 0.092, hi, z + 0.079],
              [x + s * 0.212, hi - 0.085, z + 0.079],
              [B, y - 0.043, z + 0.079],
              [B, lo, z + 0.079],
              [A, lo, z + 0.079],
            ];
            for (let i = 1; i < pts.length; i++) {
              const previous = pts[i - 1],
                current = pts[i];
              if (previous === undefined || current === undefined)
                throw Error("Missing bar station");
              m.rod("gear", previous, current, 0.009, 6);
            }
            // Mount the standoff to the stamping, outside the glass disk.
            for (const X of [A, B]) m.rod("gear", [X, lo, z - 0.02], [X, lo, z + 0.079], 0.009, 6);
            for (const H of [y + 0.025, y - 0.067])
              m.rod(
                "gear",
                [A, H, z + 0.079],
                [B - (H > y ? s * 0.042 : 0), H, z + 0.079],
                0.008,
                6,
              );
            for (const k of [-0.11, 0.088]) {
              const X = x + s * k;
              m.rod("gear", [X, lo, z + 0.079], [X, hi - 0.002, z + 0.079], 0.007, 6);
            }
            return;
          }
          for (let j = -2; j <= 2; j++) {
            const X = x + j * 0.056;
            m.rod("gear", [X, y - 0.136, z + 0.079], [X, y + 0.136, z + 0.079], 0.006, 6);
          }
          for (const row of [-1, 1]) {
            const Y = y + row * 0.135;
            m.rod("gear", [x - 0.133, Y, z + 0.079], [x + 0.133, Y, z + 0.079], 0.009, 6);
            for (const i of [-1, 1])
              m.rod(
                "gear",
                [x + i * 0.115, Y, z + 0.079],
                [x + i * 0.094, y + row * 0.087, z - 0.081],
                0.009,
                6,
              );
          }
        },
        1,
      );
    if (p.fogLights) lamp("cab." + name + ".fog", "FogLamp", "head", s * 0.616, low, 0.006, 0.067);
  }
}
