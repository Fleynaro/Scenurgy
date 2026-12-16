import type { Pen, Truck, V } from "@scenurgy/vehicles-pack/trucks/coachbuilder";
import { type Plan, sides } from "./plan";
import { press, turns } from "./press";

/** Fixed painted A-post between the front door and windscreen.
 * The lower edge is shared by the two visible A-post triangles. */
function fixedPost(a: Plan, side: number, glassLower: V) {
  const z = a.cowl - (a.sloping ? 0.38 : 0.084);
  const upper: V = [side * (a.sloping ? a.sideX(a.top) : a.half), a.top, z];
  const lower: V = [side * a.half, a.belt, z];
  return { glassLower, upper, lower };
}

function mirrorPad(a: Plan, side: number, k: number): V {
  const curved = a.p.screen === "panoramic" || a.p.screen === "panoramic-seam";
  const wrap = curved ? 0.128 : a.p.screen === "split" ? 0.065 : 0;
  const outside: V = a.sloping
    ? [side * (a.half - 0.096), a.belt + 0.016, a.cowl - 0.04 - 0.85 * wrap]
    : [side * (a.half - 0.054), a.belt, a.cowl + 0.06];
  const { glassLower, upper, lower } = fixedPost(a, side, outside);
  // Strictly interior to the existing A, upper, lower painted triangle:
  // neither the glass plane nor the hinged leaf is used as the support.
  const g = 0.18,
    u = k < 0 ? 0.18 : 0.6,
    l = 1 - g - u;
  return [
    g * glassLower[0] + u * upper[0] + l * lower[0],
    g * glassLower[1] + u * upper[1] + l * lower[1],
    g * glassLower[2] + u * upper[2] + l * lower[2],
  ];
}

/** Ascending glass contour. Upper seal recedes by the cab rake. In the
 * panoramic option the wrap grows rapidly near the outer gaskets, allowing
 * a near-flat central view. No opaque backing is installed in the aperture.
 * @param t - Shared hierarchy. @param a - Structural landmarks. */
function glazing(t: Truck, a: Plan) {
  const { p, cowl, half, belt, top, roof, rear, early } = a;
  const curved = p.screen === "panoramic" || p.screen === "panoramic-seam";
  const seamed = p.screen === "split" || p.screen === "panoramic-seam";
  const wrap = curved ? 0.128 : p.screen === "split" ? 0.065 : 0;
  const H = top - belt,
    W = half - (a.sloping ? 0.096 : 0.054);
  const rake = early ? 0.094 : a.square ? 0.093 : 0.126;
  const at = (q: number, h: number): V =>
    a.sloping
      ? [
          q * (W - h * 0.042),
          belt + 0.097 + h * (H - 0.106) - (h ? 0.021 : 0.081) * q * q,
          cowl - 0.04 - h * 0.342 - wrap * (0.22 * q * q + 0.63 * q ** 4),
        ]
      : [
          q * (W - h * 0.032),
          belt + h * H,
          cowl + 0.06 + wrap * (1 - (p.screen === "split" ? Math.abs(q) : q ** 6)) - h * rake,
        ];
  const start = at(0, 0);
  t.add("cab.screen", "Windshield", start, ["glass"], (m) => {
    const N = curved ? turns(m) : 2;
    for (let i = 0; i < N; i++) {
      const l = (i * 2) / N - 1,
        r = ((i + 1) * 2) / N - 1;
      m.face("glass", [0, 0, 1], at(l, 0), at(r, 0), at(r, 1), at(l, 1));
    }
  });
  t.add("cab.screen.trim", "WindshieldFrame", start, ["rubber", "cab"], (m) => {
    const N = curved ? turns(m) : 2;
    for (let i = 0; i < N; i++) {
      const l = (i * 2) / N - 1,
        r = ((i + 1) * 2) / N - 1;
      const A = at(l, 0),
        B = at(r, 0),
        C = at(l, 1),
        D = at(r, 1);
      m.rod("rubber", A, B, 0.021, m.level ? 5 : 10);
      m.rod("rubber", C, D, 0.021, m.level ? 5 : 10);
      // Body pressings close the offset from curved seals to straight roof
      // and scuttle. They do not extend through the actual view.
      m.face(
        "cab",
        [0, 0, 1],
        A,
        B,
        [B[0], belt - 0.072, cowl + 0.005],
        [A[0], belt - 0.072, cowl + 0.005],
      );
      m.face(
        "cab",
        [0, 0, 1],
        C,
        D,
        [D[0], roof - 0.05, a.sloping ? cowl - 0.288 : cowl + 0.023],
        [C[0], roof - 0.05, a.sloping ? cowl - 0.288 : cowl + 0.023],
      );
    }
    if (seamed)
      m.beam(
        a.sloping ? "rubber" : "cab",
        at(0, 0),
        at(0, 1),
        a.sloping ? 0.025 : 0.051,
        a.sloping ? 0.02 : 0.048,
      );
    for (const { s } of sides) {
      const A = at(s, 0),
        B = at(s, 1);
      m.rod("rubber", A, B, 0.02, m.level ? 5 : 10);
      const { upper, lower } = fixedPost(a, s, A);
      if (a.sloping) {
        // The tapered A-post closes only the curved glass edge.
        // A wrapped windscreen makes these four corners non-coplanar.
        m.face("cab", [s, 0, 1], A, B, upper);
        m.face("cab", [s, 0, 1], A, upper, lower);
      } else {
        m.face("cab", [s, 0, 1], A, B, upper, lower);
      }
      m.beam("cab", A, B, a.sloping ? 0.043 : 0.063, 0.05);
    }
  });
  for (let i = 0; i < p.wipers; i++) {
    const q = ((i + 0.5) * 2) / p.wipers - 1;
    const [x, y, z] = at(q, 0);
    t.add(
      "cab.screen.wiper" + String(i),
      "Wiper",
      [x, y, z + 0.029],
      ["black", "rubber"],
      (m) => {
        const L = Math.min(0.48, (W * 1.62) / p.wipers);
        const end: V = [x - 0.137, y + 0.085, z + 0.048];
        m.rod("black", [x, y, z - 0.021], [x, y, z + 0.037], 0.019);
        m.rod("black", [x, y, z + 0.037], end, 0.009, 6);
        m.beam(
          "rubber",
          [x - L * 0.66, y + 0.109, z + 0.048],
          [x + L * 0.34, y + 0.055, z + 0.048],
          0.015,
          0.017,
        );
      },
      1,
    );
  }
  const W2 = a.sloping ? 0.56 : early ? 0.372 : 0.498;
  t.box(
    "cab.rear",
    "CabPanel",
    "cab",
    [0, (belt + a.floor) / 2, rear],
    [2 * half, belt - a.floor, 0.064],
  );
  if (a.sloping) {
    const mid = (top + belt) * 0.5;
    t.add("cab.rear.glass", "RearWindow", [0, mid, rear], ["glass", "rubber"], (m) => {
      const z = rear - 0.028,
        w = W2 - 0.011,
        h = 0.153;
      for (const k of [-1, 1]) {
        m.beam("rubber", [-w, mid + k * h, z], [w, mid + k * h, z], 0.019, 0.018);
        m.beam("rubber", [k * w, mid - h, z], [k * w, mid + h, z], 0.019, 0.018);
      }
      press(m, "glass", [0, mid, rear - 0.023], [2 * W2 - 0.04, 0.292, 0.016], 0.064);
    });
    for (const k of [-1, 1])
      t.box(
        "cab.rear.frame" + String(k < 0 ? 0 : 1),
        "CabPanel",
        "cab",
        [0, mid + k * (H + 0.321) * 0.25, rear],
        [2 * W2, (H - 0.321) / 2, 0.049],
      );
  } else
    t.box("cab.rear.glass", "RearWindow", "glass", [0, (top + belt) / 2, rear], [W2 * 2, H, 0.016]);
  for (const { s, name } of sides)
    t.box(
      "cab.rear." + name,
      "CabCorner",
      "cab",
      [(s * (half + W2)) / 2, (belt + top) / 2, rear],
      [half - W2, H, 0.065],
    );
  t.box(
    "cab.rear.header",
    "CabPanel",
    "cab",
    [0, (top + roof) / 2 - 0.012, rear],
    [half * 2, roof - top - 0.02, 0.065],
  );
}

/** A single sloped leaf owns both side window panels. */
function slopingDoorFrame(m: Pen, a: Plan, s: number, start: number, span: number) {
  const hi = a.top,
    lo = a.belt,
    r = start - span;
  const at = (y: number, z: number): V => [s * (a.sideX(y) - 0.021), y, z];
  for (const z of [start - 0.028, start - 0.235, r + 0.028]) {
    m.beam("cab", at(lo, z), at(hi, z), 0.036, 0.053);
    m.beam("rubber", at(lo + 0.012, z - 0.014), at(hi - 0.014, z - 0.014), 0.012, 0.029);
  }
  for (const y of [lo + 0.012, hi - 0.015])
    m.beam("cab", at(y, r + 0.018), at(y, start - 0.018), 0.046, 0.036);
}
function sideGlass(m: Pen, a: Plan, s: number, Z: number, span: number) {
  const y0 = a.belt + 0.027,
    y1 = a.top - 0.029;
  const at = (y: number, z: number): V => [s * (a.sideX(y) - 0.014), y, z];
  const r = 0.039;
  const points: V[] = [
    at(y0 + r, Z),
    at(y0, Z - r),
    at(y0, Z - span + r),
    at(y0 + r, Z - span),
    at(y1 - r, Z - span),
    at(y1, Z - span + r),
    at(y1, Z - r),
    at(y1 - r, Z),
  ];
  const center = at((y0 + y1) / 2, Z - span * 0.5);
  for (const [i, left] of points.entries()) {
    const right = points[(i + 1) % points.length];
    if (right === undefined) throw Error("Missing side glass corner");
    m.face("glass", [s, 0, 0], center, left, right);
  }
}
function slopingRoof(m: Pen, a: Plan) {
  const { roof, half, rear, cowl } = a;
  // The center lip overhangs the sloped glass; corners recede smoothly.
  const loops = [0, 0.24, 0.61, 0.87, 1],
    n = m.level === 2 ? 8 : turns(m);
  const at = (u: number, q: number): V => {
    const X = Math.sin(q),
      Z = Math.cos(q);
    const x = (half - 0.072 - 0.104 * u) * Math.sign(X) * Math.abs(X) ** 0.39;
    const f = cowl - 0.22 - 0.121 * Math.abs(X) ** 4 - 0.098 * u,
      r = rear - 0.031 + 0.112 * u;
    return [
      x,
      roof - 0.12 + 0.12 * Math.sin((u * Math.PI) / 2),
      (f + r) * 0.5 + (f - r) * 0.5 * Math.sign(Z) * Math.abs(Z) ** 0.4,
    ];
  };
  for (let i = 0; i < n; i++) {
    const q = (2 * Math.PI * i) / n,
      v = (2 * Math.PI * (i + 1)) / n;
    const normal = (u: number): V => [
      Math.sin((q + v) / 2) * (1 - u),
      u + 0.13,
      Math.cos((q + v) / 2) * (1 - u),
    ];
    for (let j = 1; j < loops.length; j++) {
      const x = loops[j - 1],
        y = loops[j];
      if (x === undefined || y === undefined) throw Error("Missing roof station");
      m.face("cab", normal(y), at(x, q), at(x, v), at(y, v), at(y, q));
    }
    m.face("cab", [0, 1, 0], [0, roof, (cowl + rear) / 2], at(1, q), at(1, v));
    m.face("cab", [0, -1, 0], [0, roof - 0.12, (cowl + rear) / 2], at(0, q), at(0, v));
  }
}
/** Door panels include their own clear vent, wing frame, pulls, crank,
 * trim and hinges. All hardware below a leaf travels together.
 * @param t - Assembly. @param a - Cabin envelope. */
function doors(t: Truck, a: Plan) {
  const { p, cowl, floor, half, belt, top, rear, deck } = a;
  for (const { s, name } of sides) {
    const parent = "cab." + name;
    t.add(parent, "CabPanel", [s * half, deck, cowl], ["cab", "rubber"], (m) => {
      const span = cowl - rear;
      m.box("cab", [s * (half - 0.036), floor + 0.054, cowl - span / 2], [0.074, 0.125, span]);
      let last = cowl;
      for (const door of a.doorways) {
        if (a.sloping) {
          const z0 = last,
            z1 = door.start,
            h = floor + 0.105;
          for (const inset of [0, 0.058]) {
            const X = s * (half - inset);
            m.face(
              "cab",
              [inset ? -s : s, 0, 0],
              [X, h, z0],
              [X, h, z1],
              [X, belt, z1],
              [X - 0.094 * s, belt + 0.047, z0],
            );
          }
        } else
          m.box(
            "cab",
            [s * (half - 0.036), (floor + top) / 2, (last + door.start) / 2],
            [0.072, top - floor, last - door.start],
          );
        last = door.start - door.span;
      }
      m.box(
        "cab",
        [s * (half - 0.036), (floor + top) / 2, (last + rear) / 2],
        [0.072, top - floor, last - rear],
      );
      m.box(
        "cab",
        [s * (a.sideX(top) - 0.036), top + 0.037, (cowl + rear - (a.sloping ? 0.348 : 0)) / 2],
        [0.072, 0.082, span - (a.sloping ? 0.348 : 0)],
      );
      m.box("rubber", [s * half, deck + 0.06, (cowl + rear) / 2], [0.008, 0.015, span]);
    });
    for (const { start, span, key } of a.doorways) {
      const id = parent + "." + key;
      const z = start - span / 2,
        x = s * (half - 0.021),
        Y = floor + 0.12,
        h = belt - Y;
      t.add(id, "Door", [s * half, belt, start], ["cab", "rubber"], (m) => {
        press(m, "cab", [x, (Y + belt) / 2, z], [0.057, h - 0.012, span - 0.011], 0.038, 0);
        if (a.sloping) {
          slopingDoorFrame(m, a, s, start, span);
          return;
        }
        for (const k of [-1, 1]) {
          const Z = z + k * (span / 2 - 0.029);
          m.box("cab", [x, (belt + top) / 2, Z], [0.056, top - belt, 0.051]);
          m.box(
            "rubber",
            [x + s * 0.012, (belt + top) / 2, Z - k * 0.029],
            [0.035, top - belt, 0.014],
          );
        }
        m.box("cab", [x, top - 0.016, z], [0.054, 0.032, span - 0.011]);
        m.box("rubber", [x, belt + 0.006, z], [0.061, 0.021, span - 0.015]);
      });
      const H = top - belt - 0.031,
        g = (top + belt - 0.031) / 2;
      if (a.sloping) {
        const vent = 0.235;
        t.add(id + ".glass", "SideWindow", [x, g, z], ["glass"], (m) => {
          sideGlass(m, a, s, start - vent - 0.019, span - vent - 0.065);
        });
        t.add(id + ".vent", "QuarterLight", [x, g, z], ["glass"], (m) => {
          sideGlass(m, a, s, start - 0.052, vent - 0.067);
        });
      } else {
        t.box(id + ".glass", "SideWindow", "glass", [x, g, z - 0.108], [0.014, H, span - 0.328]);
        t.box(id + ".divider", "WindowSeal", "black", [x, g, start - 0.275], [0.031, H, 0.018]);
        t.box(id + ".vent", "QuarterLight", "glass", [x, g, start - 0.163], [0.014, H, 0.214]);
      }
      if (p.stripe)
        t.box(
          id + ".stripe",
          "Pinstripe",
          "white",
          [s * (half + 0.009), belt - 0.198, z],
          [0.008, 0.173, span - 0.017],
        );
      const lever = z - span * 0.341;
      t.add(
        id + ".pull",
        "DoorHandle",
        [x, belt - 0.132, lever],
        ["chrome", "black"],
        (m) => {
          press(
            m,
            "black",
            [s * (half + 0.018), belt - 0.132, lever],
            [0.019, 0.054, 0.185],
            0.024,
            0,
          );
          m.rod(
            "chrome",
            [s * (half + 0.039), belt - 0.132, lever - 0.081],
            [s * (half + 0.039), belt - 0.132, lever + 0.082],
            0.014,
          );
          m.box("chrome", [s * (half + 0.023), belt - 0.132, lever + 0.07], [0.049, 0.032, 0.036]);
        },
        1,
      );
      t.add(
        id + ".card",
        "DoorCard",
        [x - s * 0.062, belt - 0.302, z],
        ["seat", "chrome", "black", "rubber"],
        (m) => {
          const X = x - s * 0.053;
          press(m, "seat", [X, belt - 0.306, z], [0.052, 0.503, span - 0.126], 0.052, 0);
          m.box("black", [X - s * 0.052, belt - 0.252, z], [0.086, 0.059, 0.311]);
          if (!m.level) {
            for (let i = 0; i < 5; i++)
              m.box(
                "rubber",
                [X - s * 0.027, belt - 0.348 - i * 0.026, z],
                [0.004, 0.006, span - 0.241],
              );
            m.rod(
              "chrome",
              [X - s * 0.031, belt - 0.172, z + 0.233],
              [X - s * 0.05, belt - 0.213, z + 0.325],
              0.009,
            );
            m.rod(
              "black",
              [X - s * 0.05, belt - 0.213, z + 0.325],
              [X - s * 0.083, belt - 0.213, z + 0.325],
              0.017,
            );
            m.rod(
              "chrome",
              [X - s * 0.029, belt - 0.156, z - 0.052],
              [X - s * 0.056, belt - 0.133, z + 0.061],
              0.009,
            );
          }
        },
        1,
      );
      for (const k of [0, 1])
        t.box(
          id + ".hinge" + String(k),
          "DoorHinge",
          "gear",
          [s * (half + 0.01), Y + 0.097 + k * 0.379, start - 0.019],
          [0.035, 0.081, 0.049],
          1,
        );
    }
    // Two-point stay on the fixed A-post. The forward reach clears the door
    // sector even with the long crew-cab mirrors.
    const X = s * (half + (a.sloping ? 0.292 : 0.314)),
      Z = cowl + (a.sloping ? -0.013 : 0.246),
      y = belt + (a.sloping ? 0.199 : 0.271);
    const root = parent + ".mirror";
    t.add(
      root,
      "WingMirror",
      [X, y, Z],
      ["black", "mirror"],
      (m) => {
        if (p.mirror === "round") {
          m.rod("black", [X, y, Z + 0.031], [X, y, Z - 0.025], 0.122, turns(m));
          m.rod("mirror", [X, y, Z - 0.023], [X, y, Z - 0.032], 0.109, turns(m));
        } else {
          const w = p.mirror === "wide" ? 0.25 : a.sloping ? 0.134 : 0.182;
          const h = a.sloping ? 0.265 : 0.322;
          press(m, "black", [X, y, Z], [w, h, 0.054], 0.044);
          press(m, "mirror", [X, y, Z - 0.03], [w - 0.022, h - 0.026, 0.009], 0.039);
        }
      },
      2,
    );
    for (const k of [-1, 1]) {
      const id = root + (k < 0 ? ".lower" : ".upper");
      const pad = mirrorPad(a, s, k);
      // A short structural shoe straddles the fixed A-post surface.
      // Its centre is the same authored anchor used by the arm.
      t.box(id + ".shoe", "MirrorArm", "gear", pad, [0.064, 0.056, 0.058]);
      t.add(
        id,
        "MirrorArm",
        [X, y, Z],
        ["black"],
        (m) => {
          m.rod("black", [pad[0] + 0.016 * s, pad[1], pad[2]], [X, y + 0.056 * k, Z], 0.014);
        },
        2,
      );
    }
  }
}

/** @param t - Truck. @param a - Roof, floor and perimeter datums. */
export function cab(t: Truck, a: Plan) {
  const { roof, deck, cowl, floor, half, p, rear, belt } = a;
  const middle = (cowl + rear) / 2,
    span = cowl - rear;
  t.add("cab", "Cab", [0, deck, middle], [], () => {}, -1);
  t.box("cab.floor", "CabFloor", "gear", [0, floor - 0.023, middle], [2 * half, 0.046, span]);
  t.box(
    "cab.firewall",
    "CabPanel",
    "cab",
    [0, (floor + belt) / 2 - 0.031, cowl],
    [half * 2, belt - floor - 0.052, 0.056],
  );
  t.add("cab.roof", "RoofPanel", [0, roof, middle], ["cab", "gear"], (m) => {
    if (a.sloping) {
      slopingRoof(m, a);
      return;
    }
    const R = a.square ? 0.066 : 0.155;
    press(m, "cab", [0, roof - 0.103, middle], [2 * half + 0.06, 0.035, span + 0.116], R, 1, 0.014);
    press(
      m,
      "cab",
      [0, roof - 0.033, middle],
      [2 * half + 0.037, 0.127, span + 0.093],
      R,
      1,
      a.square ? 0.047 : 0.117,
    );
    if (!m.level)
      for (const x of [-1, 1])
        m.box("gear", [x * (half + 0.022), roof - 0.079, middle], [0.015, 0.019, span - 0.191]);
  });
  if (p.visor)
    t.box(
      "cab.visor",
      "SunVisor",
      "gear",
      [0, roof - 0.102, cowl + 0.159],
      [2 * half - 0.073, 0.038, 0.312],
      1,
    );
  for (let i = 0; i < p.beacons; i++) {
    const x = (i - (p.beacons - 1) / 2) * 1.266;
    t.add("cab.beacon" + String(i), "Beacon", [x, roof, cowl - 0.404], ["black", "blue"], (m) => {
      m.rod(
        "black",
        [x, roof - 0.026, cowl - 0.404],
        [x, roof + 0.036, cowl - 0.404],
        0.117,
        turns(m),
      );
      m.rod(
        "blue",
        [x, roof + 0.035, cowl - 0.404],
        [x, roof + 0.211, cowl - 0.404],
        0.096,
        turns(m),
        true,
        true,
      );
    });
  }
  if (p.clearanceLights)
    for (const i of [0, 1, 2])
      t.box(
        "cab.marker" + String(i),
        "RoofMarker",
        "amber",
        [
          (i - 1) * (a.sloping ? 0.226 : 0.185),
          roof + (a.sloping ? -0.018 : 0.034),
          cowl - (a.sloping ? 0.402 : 0.094),
        ],
        [0.078, 0.082, 0.081],
        1,
      );
  glazing(t, a);
  doors(t, a);
}
