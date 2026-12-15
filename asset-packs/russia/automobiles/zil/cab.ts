import type { Truck, V } from "@scenurgy/vehicles-pack/trucks/coachbuilder";
import { type Plan, sides } from "./plan";
import { press, turns } from "./press";

/** Ascending glass contour. Upper seal recedes by the cab rake. In the
 * panoramic option the wrap grows rapidly near the outer gaskets, allowing
 * a near-flat central view. No opaque backing is installed in the aperture.
 * @param t - Shared hierarchy. @param a - Structural landmarks. */
function glazing(t: Truck, a: Plan) {
  const { p, cowl, half, belt, top, roof, rear, early } = a;
  const wrap = p.screen === "panoramic" ? 0.128 : p.screen === "split" ? 0.065 : 0;
  const H = top - belt,
    W = half - 0.054;
  const rake = early ? 0.094 : a.square ? 0.093 : 0.126;
  const at = (q: number, h: number): V => [
    q * (W - h * 0.032),
    belt + h * H,
    cowl + 0.06 + wrap * (1 - (p.screen === "split" ? Math.abs(q) : q ** 6)) - h * rake,
  ];
  const start = at(0, 0);
  t.add("cab.screen", "Windshield", start, ["glass"], (m) => {
    const N = p.screen === "panoramic" ? turns(m) : 2;
    for (let i = 0; i < N; i++) {
      const l = (i * 2) / N - 1,
        r = ((i + 1) * 2) / N - 1;
      m.face("glass", [0, 0, 1], at(l, 0), at(r, 0), at(r, 1), at(l, 1));
    }
  });
  t.add("cab.screen.trim", "WindshieldFrame", start, ["rubber", "cab"], (m) => {
    const N = p.screen === "panoramic" ? turns(m) : 2;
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
        [D[0], roof - 0.05, cowl + 0.023],
        [C[0], roof - 0.05, cowl + 0.023],
      );
    }
    if (p.screen === "split") m.beam("cab", at(0, 0), at(0, 1), 0.051, 0.048);
    for (const { s } of sides) {
      const A = at(s, 0),
        B = at(s, 1);
      m.rod("rubber", A, B, 0.02, m.level ? 5 : 10);
      m.face("cab", [s, 0, 1], A, B, [s * half, top, cowl - 0.084], [s * half, belt, cowl - 0.084]);
      m.beam("cab", A, B, 0.063, 0.05);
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
  const W2 = early ? 0.372 : 0.498;
  t.box(
    "cab.rear",
    "CabPanel",
    "cab",
    [0, (belt + a.floor) / 2, rear],
    [2 * half, belt - a.floor, 0.064],
  );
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
      m.box("cab", [s * (half - 0.036), top + 0.037, (cowl + rear) / 2], [0.072, 0.082, span]);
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
      t.box(id + ".glass", "SideWindow", "glass", [x, g, z - 0.108], [0.014, H, span - 0.328]);
      t.box(id + ".divider", "WindowSeal", "black", [x, g, start - 0.275], [0.031, H, 0.018]);
      t.box(id + ".vent", "QuarterLight", "glass", [x, g, start - 0.163], [0.014, H, 0.214]);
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
    const X = s * (half + 0.314),
      Z = cowl + 0.246,
      y = belt + 0.271;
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
          const w = p.mirror === "wide" ? 0.25 : 0.182;
          press(m, "black", [X, y, Z], [w, 0.322, 0.054], 0.044);
          press(m, "mirror", [X, y, Z - 0.03], [w - 0.022, 0.296, 0.009], 0.039);
        }
      },
      1,
    );
    for (const k of [-1, 1])
      t.add(
        root + (k < 0 ? ".lower" : ".upper"),
        "MirrorArm",
        [X, y, Z],
        ["black"],
        (m) => {
          m.rod(
            "black",
            [s * (half - 0.012), y + 0.19 * k, cowl - 0.035],
            [X, y + 0.056 * k, Z],
            0.014,
          );
        },
        1,
      );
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
        [(i - 1) * 0.185, roof + 0.034, cowl - 0.094],
        [0.078, 0.082, 0.081],
        1,
      );
  glazing(t, a);
  doors(t, a);
}
