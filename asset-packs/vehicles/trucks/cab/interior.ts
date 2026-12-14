import type { Truck, V } from "../mesh";
import type { Drawing } from "./profile";
import { detail, move } from "./profile";
import { press } from "./stamping";

/** @param t - Cab assembly. @param a - Resolved shell.
 * @returns Nothing. Allocate rows and a rear mattress from the usable
 * length. Limit height by roof clearance, not the exterior truck class.
 * These are static furnishings and make no occupant reachability claim. */
export function interior(t: Truck, a: Drawing): void {
  const { p, d } = t,
    front = -d.hood;
  const side = p.driveSide === "left" ? -1 : p.driveSide === "right" ? 1 : 0;
  const half = a.half - a.inset - 0.083;
  const driver = half * side * 0.54;
  const berth = p.sleeper ? a.room * a.sideLength : 0;
  const rows = p.doors === "four" ? 2 : 1;
  const bay = (a.length - berth - 0.088) / rows;
  // The top of the seat is near mid-window when viewed from outside.
  // At high rake move the head restraint aft of the slanted front glass.
  const seatDepth = Math.min(0.54, 0.42 * bay);
  const setback = Math.min(
    bay - seatDepth / 2 - 0.05,
    Math.max(Math.min(1.17, bay * 0.68), 0.76 * a.rake + 0.23),
  );
  const z = front - setback;
  const cushion = Math.min(0.58, (a.belt - a.base) * 0.62);
  const seatHeight = Math.min(0.73, (a.H - cushion) * 0.63);
  const w = Math.min(0.61, half * 0.78);
  if (p.seatLayout === "bench")
    seat(t, "cab.bench", [0, a.base, z], half * 1.87, seatDepth, cushion, seatHeight);
  else {
    seat(t, "cab.driver", [driver, a.base, z], w, seatDepth, cushion, seatHeight);
    if (p.seatLayout === "pair") {
      const passenger = side ? -driver : half * 0.694;
      // A centre-drive pair needs two narrower pads to keep its second
      // occupant out of the instrument binnacle and the centre seat.
      seat(
        t,
        "cab.passenger",
        [passenger, a.base, z],
        side ? w : Math.min(w, half * 0.5),
        seatDepth,
        cushion,
        seatHeight,
      );
    }
  }
  if (rows === 2)
    seat(
      t,
      "cab.crew",
      [0, a.base, front - bay - Math.min(bay * 0.62, 1.17)],
      half * 1.8,
      seatDepth,
      cushion,
      seatHeight,
    );
  if (p.sleeper) {
    const centre: V = [0, a.base + 0.182, -d.cabLength + berth / 2 + 0.041];
    t.box("cab.berth", "Berth", "dash", centre, [half * 1.96, 0.364, berth], 1);
    t.add(
      "cab.berth.pad",
      "Mattress",
      move(centre, 0, 0.243, 0),
      ["seat"],
      (m) => {
        press(m, "seat", move(centre, 0, 0.243, 0), [half * 1.94, 0.126, berth * 0.98], 1);
      },
      1,
    );
    const pillow = move(centre, half * 0.6, 0.339, 0);
    t.add(
      "cab.berth.pillow",
      "Pillow",
      pillow,
      ["canvas"],
      (m) => {
        press(m, "canvas", pillow, [half * 0.54, 0.097, berth * 0.73], 1, 0.66);
      },
      0,
    );
  }
  // An independent foot mat masks the frame immediately below the pedals.
  // Its footprint stays within the straight section of the floor, avoiding
  // the rounded corners when the screen is heavily bowed.
  t.box(
    "cab.floor.mat",
    "CabMat",
    "rubber",
    [0, a.base + 0.012, front - bay * 0.5 - a.bow],
    [2 * Math.min(a.half - a.radius, half), 0.022, bay * 0.903],
    0,
  );
  const wheel = dashboard(t, a, driver, front, setback, half);
  if (p.gearLever) {
    // The stick follows the inboard side of the driver's hand. A central
    // steering post leaves the left side available for this control.
    const pos: V = [driver - (side || 1) * Math.min(0.325, half * 0.61), a.base, wheel[2]];
    t.add(
      "cab.shift",
      "GearLever",
      pos,
      ["rubber", "steel"],
      (m) => {
        m.rod("rubber", pos, move(pos, 0, 0.126, 0), 0.075, 10);
        m.rod("steel", move(pos, 0, 0.096, 0), move(pos, 0, cushion + 0.084, -0.079), 0.015, 8);
        press(m, "rubber", move(pos, 0, cushion + 0.098, -0.079), [0.068, 0.087, 0.061], 2, 0.78);
      },
      0,
    );
  }
  for (let i = 0; i < 2; i++) {
    const point: V = [driver + (i - 0.5) * 0.114, a.base + 0.082, front - 0.261];
    t.add(
      "cab.pedal" + String(i),
      "Pedal",
      point,
      ["rubber", "steel"],
      (m) => {
        m.beam("steel", point, move(point, 0, 0.22, 0.09), 0.019, 0.022);
        m.box("rubber", point, [0.076, 0.1, 0.031]);
      },
      0,
    );
  }
}

/** @param t - Assembly. @param id - Row or seat identity.
 * @param floor - Base datum. @param width - Full cushion width.
 * @param depth - Cushion run. @param height - Seat centre height above deck.
 * @param back - Backrest rise. @returns Nothing. The pedestal, pads and
 * restraint system have distinct owners so a glass hit can be followed
 * by a particular seat or belt, independently of the shared cloth batch. */
function seat(
  t: Truck,
  id: string,
  floor: V,
  width: number,
  depth: number,
  height: number,
  back: number,
): void {
  const { p } = t,
    q = move(floor, 0, height, 0),
    rear = move(q, 0, back * 0.5, -depth * 0.435);
  const base = move(floor, 0, height / 2, 0);
  t.box(id, "Seat", "dash", base, [width * 0.72, height, depth * 0.79], 1);
  t.add(
    id + ".pad",
    "SeatCushion",
    q,
    ["seat", "dash"],
    (m) => {
      press(m, "seat", q, [width, 0.126, depth], 1, 0.48);
      if (m.level === 0)
        for (const s of [-1, 1])
          press(
            m,
            "dash",
            move(q, s * width * 0.396, 0.043, 0),
            [width * 0.17, 0.092, depth * 0.89],
            1,
            0.72,
          );
    },
    1,
  );
  t.add(id + ".back", "SeatBack", rear, ["seat", "dash"], (m) => {
    if (m.level === 2) m.box("seat", rear, [width, back, 0.113]);
    else press(m, "seat", rear, [width, back, 0.129], 2, 0.47);
    if (m.level === 0)
      for (const s of [-1, 1])
        press(
          m,
          "dash",
          move(rear, s * width * 0.397, 0, 0.051),
          [width * 0.177, back * 0.885, 0.106],
          2,
          0.67,
        );
  });
  if (p.headrests) {
    const centre = move(rear, 0, back / 2 + 0.127, 0),
      span = Math.min(0.314, width * 0.7);
    t.add(
      id + ".head",
      "Headrest",
      centre,
      ["seat", "steel"],
      (m) => {
        for (const s of [-1, 1])
          m.rod(
            "steel",
            move(centre, s * span * 0.287, -0.159, 0),
            move(centre, s * span * 0.287, 0, 0),
            0.008,
            6,
          );
        press(m, "seat", centre, [span, 0.184, 0.132], 2, 0.67);
      },
      1,
    );
  }
  if (p.armrests)
    for (const s of [-1, 1]) {
      const pad = move(q, s * width * 0.444, back * 0.352, 0);
      t.add(
        id + (s < 0 ? ".armL" : ".armR"),
        "Armrest",
        pad,
        ["dash"],
        (m) => {
          press(m, "dash", pad, [Math.min(0.071, width * 0.2), 0.065, depth * 0.86], 1);
        },
        0,
      );
    }
  if (p.seatBelts) {
    const sign = floor[0] > 0 ? 1 : -1;
    const end = move(q, -sign * width * 0.32, 0.105, -depth * 0.199);
    t.add(
      id + ".belt",
      "SeatBelt",
      rear,
      ["strap"],
      (m) => {
        m.beam("strap", move(rear, sign * width * 0.27, back * 0.46, 0.112), end, 0.054, 0.017);
      },
      0,
    );
    t.box(id + ".belt.buckle", "SeatBuckle", "red", end, [0.067, 0.074, 0.052], 0);
  }
}

/** @param t - Assembly. @param a - Envelope. @param x - Wheel centre.
 * @param front - Firewall station. @param setback - Distance to driver.
 * @param half - Available interior half-width.
 * @returns Steering hub. Rotary dials use independent needles, while the
 * digital treatment replaces them with one display. Rear-facing labels
 * remain opaque even though the windshield in front of them transmits. */
function dashboard(
  t: Truck,
  a: Drawing,
  x: number,
  front: number,
  setback: number,
  half: number,
): V {
  const { p } = t,
    id = "cab.dash";
  // Keep the full dashboard behind the curved scuttle. Subtracting the
  // bow first prevents its corners poking through the painted firewall.
  const depth = Math.min(0.28, 0.29 * setback);
  const c: V = [0, a.belt - 0.136, front - a.bow - 0.029 - depth / 2];
  t.add(id, "Dashboard", c, ["dash", "gear"], (m) => {
    if (m.level === 2) m.box("dash", c, [half * 1.96, 0.216, depth]);
    else {
      press(m, "dash", c, [half * 1.96, 0.216, depth], 1, 0.51);
      m.box("gear", move(c, 0, -0.01, -depth / 2), [half * 1.76, 0.02, 0.014]);
    }
  });
  const cluster = move(c, x, 0.083, -depth / 2 + 0.017);
  const width = Math.min(0.413, half * 0.841);
  t.add(
    id + ".cluster",
    "InstrumentPanel",
    cluster,
    ["black"],
    (m) => {
      press(m, "black", cluster, [width, 0.17, 0.136], 2, 0.55);
    },
    1,
  );
  if (p.dashboard === "analogue") {
    for (let i = 0; i < 3; i++) {
      const pt = move(cluster, (i - 1) * width * 0.287, 0, -0.07),
        r = width * 0.119;
      t.add(
        id + ".cluster.gauge" + String(i),
        "Gauge",
        pt,
        ["chrome", "void", "white", "red"],
        (m) => {
          m.rod("chrome", pt, move(pt, 0, 0, -0.011), r, 14);
          m.rod("void", pt, move(pt, 0, 0, -0.016), r * 0.903, 14);
          for (let j = 0; j < 7; j++) {
            const q = (Math.PI * j) / 6;
            m.box(
              "white",
              move(pt, r * 0.72 * Math.cos(q), r * 0.72 * Math.sin(q), -0.016),
              [0.004, 0.004, 0.004],
            );
          }
          m.rod(
            "red",
            move(pt, 0, 0, -0.018),
            move(pt, (i - 1) * r * 0.48, r * 0.487, -0.018),
            0.002,
            4,
          );
        },
        0,
      );
    }
  } else if (p.dashboard === "digital") {
    const display = move(cluster, 0, 0, -0.071);
    t.add(
      id + ".cluster.screen",
      "Display",
      display,
      ["mirror", "blue"],
      (m) => {
        m.box("mirror", display, [width * 0.88, 0.103, 0.009]);
        for (let i = 0; i < 7; i++)
          m.box("blue", move(display, width * (i - 3) * 0.098, -0.012, -0.006), [
            0.009,
            0.012 + 0.006 * i,
            0.003,
          ]);
      },
      0,
    );
  }
  for (const s of [-1, 1]) {
    const pt = move(c, half * 0.838 * s, -0.029, -depth / 2);
    t.add(
      id + (s < 0 ? ".ventL" : ".ventR"),
      "AirVent",
      pt,
      ["void", "gear"],
      (m) => {
        m.box("void", pt, [0.11, 0.077, 0.019]);
        for (const j of [-1, 0, 1])
          m.box("gear", move(pt, 0, j * 0.021, -0.01), [0.104, 0.007, 0.007]);
      },
      0,
    );
  }
  const centre = move(c, x === 0 ? half * 0.62 : 0, -0.016, -depth / 2);
  const span = Math.min(0.28, half * 0.38);
  t.add(
    id + ".radio",
    "CentreConsole",
    centre,
    ["black", "gear", "mirror"],
    (m) => {
      press(m, "black", centre, [span, 0.156, 0.052], 2);
      m.box("mirror", move(centre, 0, 0.026, -0.029), [span * 0.88, 0.069, 0.011]);
      for (let i = 0; i < 5; i++)
        m.box("gear", move(centre, (i - 2) * span * 0.177, -0.04, -0.031), [
          span * 0.132,
          0.023,
          0.017,
        ]);
    },
    0,
  );
  // Scaling a quarry hauler should not require scaling its operator. Keep
  // the actual column and rim (not just virtual hand targets) within reach.
  const depthToHub = Math.max(Math.min(0.627, setback * 0.636), setback - 0.13 - 0.39 / t.p.scale);
  const hub: V = [x, a.belt - 0.028, front - depthToHub];
  const radius = cabWheelRadius(half, setback, t.p.scale);
  t.add(
    id + ".column",
    "SteeringColumn",
    hub,
    ["black"],
    (m) => {
      m.rod("black", move(cluster, 0, -0.085, 0.068), hub, radius * 0.24, 12);
    },
    1,
  );
  // The wheel plane is inclined about X. Its in-plane basis vectors
  // (1,0,0) and (0,0.8,0.6) are orthonormal, keeping the tyre circular.
  const circle = (q: number): V =>
    move(hub, radius * Math.cos(q), radius * 0.8 * Math.sin(q), radius * 0.6 * Math.sin(q));
  t.add(
    id + ".wheel",
    "SteeringWheel",
    hub,
    ["rubber", "black"],
    (m) => {
      const n = detail(m, 28, 12, 6);
      for (let i = 0; i < n; i++)
        m.rod(
          "rubber",
          circle((i * 2 * Math.PI) / n),
          circle(((i + 1) * 2 * Math.PI) / n),
          0.016,
          detail(m, 7, 4, 3),
          false,
        );
      m.rod("black", move(hub, 0, -0.017, 0.026), move(hub, 0, 0.017, -0.026), radius * 0.32, 10);
    },
    1,
  );
  for (let i = 0; i < 3; i++)
    t.add(
      id + ".wheel.spoke" + String(i),
      "SteeringSpoke",
      hub,
      ["gear"],
      (m) => {
        m.beam("gear", hub, circle(-Math.PI / 2 + (2 * Math.PI * i) / 3), 0.035, 0.023);
      },
      1,
    );
  const anchor = a.end(1)(0, 0.98),
    mirror = move(anchor, 0, -0.119, -0.162);
  t.add(
    "cab.screen.mirror",
    "RearViewMirror",
    mirror,
    ["black", "mirror"],
    (m) => {
      m.rod("black", anchor, mirror, 0.012, 6);
      press(m, "black", mirror, [0.229, 0.085, 0.043], 2, 0.65);
      m.box("mirror", move(mirror, 0, 0, -0.022), [0.203, 0.064, 0.006]);
    },
    1,
  );
  return hub;
}

/** @param half - Trimmed cab half width. @param setback - Seat to scuttle.
 * @param scale - Vehicle scale. @returns Model-space wheel radius, capped
 * at a human-sized 225 mm regardless of mining truck scale. */
export function cabWheelRadius(half: number, setback: number, scale: number): number {
  return Math.min(0.211, half * 0.369, setback * 0.206, 0.225 / scale);
}
