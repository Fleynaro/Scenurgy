import { sides, hand, move, mix, type V, type Ring, type Paint } from "./forms";
import type { Bike } from "./assembly";

/** @param t - Scoped construction plan. @returns Nothing. Loft the common
 * front cover from saddle nose to head bearing. Only local section shapes
 * vary: a rounded teardrop can sit above electric cells as easily as a V. */
function tank(t: Bike) {
  const { p, d } = t;
  if (p.tank === "none") return;
  const w = p.tankWidth / 2,
    z = d.tankBack,
    len = d.tankFront - z;
  const base = d.seat - 0.059,
    top = d.seat + p.tankRise;
  const flat = p.tank === "flat",
    classic = p.tank === "teardrop",
    sharp = p.tank === "faceted";
  // Fractions are of the available longitudinal bay. A late peak
  // lengthens the visible taper of the classic cover towards the saddle.
  const u = classic ? 0.68 : 0.52;
  const ring = (q: number, height: number, breadth: number, h: number): Ring => [
    z + q * len,
    base + height * (top - base),
    w * breadth,
    h * (top - base),
  ];
  const forms: Ring[] = [
    ring(0, 0.16, 0.33, 0.12),
    ring(0.105, flat ? 0.39 : 0.23, classic ? 0.51 : 0.72, flat ? 0.4 : 0.28),
    ring(0.32, flat ? 0.44 : 0.35, classic ? 0.765 : 0.94, flat ? 0.47 : 0.49),
    ring(u, 0.42, 1, 0.58),
    ring(0.81, 0.4, 0.95, 0.525),
    ring(0.95, 0.38, 0.65, 0.385),
    ring(1, 0.395, 0.37, 0.21),
  ];
  const centre: V = [0, base + (top - base) * 0.42, z + len * u];
  t.shell(
    "tank",
    p.engine === "electric" ? "BatteryCover" : "FuelTank",
    "body",
    centre,
    forms,
    classic ? 1 : flat ? 0.46 : 0.71,
    sharp,
  );
  t.proxy("tank", centre, [2 * w, (top - base) * 1.16, len]);
  if (p.cap && p.engine !== "electric") {
    const point: V = [0, top, z + len * u];
    t.rod("tank.cap", "FillerCap", "trim", move(point, 0, -0.014), move(point, 0, 0.013), 0.039);
    t.box("tank.cap.key", "Lock", "hub", move(point, 0, 0.014), [0.005, 0.003, 0.023], 0);
  }
  for (const s of sides) {
    const id = "tank." + hand(s);
    if (p.pad)
      t.shell(
        id + "Pad",
        "KneePad",
        "rubber",
        [s * w * 0.92, base + 0.046, z + len * 0.34],
        [
          [z + len * 0.14, base + 0.04, 0.012, 0.009, s * w * (classic ? 0.53 : 0.74)],
          [z + len * 0.27, base + 0.05, 0.018, 0.046, s * w * (classic ? 0.705 : 0.89)],
          [z + len * 0.39, base + 0.063, 0.019, 0.051, s * w * (classic ? 0.81 : 0.958)],
          [z + len * 0.49, base + 0.074, 0.012, 0.016, s * w * (classic ? 0.89 : 0.99)],
        ],
      );
    if (p.graphics !== "solid") {
      // Lay the coachline on the equator of each successive cross-section.
      // Shell offsets are radial, independent of nominal world scale.
      const livery = forms.map(
        ([station, y, b, h], i): Ring => [
          station,
          y + (p.graphics === "slash" ? (0.17 * h * (i - 3)) / 3 : 0),
          0.0065,
          (p.graphics === "split" ? 0.31 : p.graphics === "coachline" ? 0.044 : 0.117) * h,
          s * (b + 0.001),
        ],
      );
      t.shell(id + "Stripe", "TankInlay", "accent", move(centre, s * w), livery, 0.61, true, 1);
    }
  }
}

/** @param t - Machine assembly. @returns Nothing. The rear deck remains a
 * separate semantic surface even when its upholstery meets the main seat.
 * Seat ports follow the top of the actual centre former, not a tyre radius. */
function saddle(t: Bike) {
  const { d, p } = t,
    w = p.seatWidth / 2,
    z = d.rider,
    base = d.seat;
  const a = d.seatBack,
    b = d.seatFront,
    k = p.seatLength;
  // Only the back edge of the rider seat rises into the bucket.
  // A sprung pad uses a thinner section to expose its mounts. The
  // centre goes through the exact requested seating datum in every LOD.
  const low = p.saddle === "bucket" ? 0.064 : p.saddle === "sprung" ? 0.042 : 0.008;
  const thick = p.saddle === "sprung" ? 0.024 : p.saddle === "flat" ? 0.037 : 0.051;
  const centre: V = [0, base - thick, z];
  t.shell(
    "seat",
    "RiderSeat",
    "saddle",
    centre,
    [
      [a, base + low - 0.019, w * 0.81, 0.021],
      [a + k * 0.1, base + low - thick, w, thick],
      [z, base - thick, w * 0.94, thick],
      [b - k * 0.18, base - thick * 0.79, w * 0.73, thick * 0.91],
      [b, base - 0.024, w * 0.45, 0.019],
    ],
    0.61,
  );
  t.proxy("seat", centre, [w * 2, 2 * thick, k]);
  t.port("seat", "rider", [0, base, z]);
  for (let i = 0; i < p.quilting; i++) {
    const u = 0.12 + (0.66 * (i + 0.5)) / p.quilting;
    const height = base + low * Math.max(0, (0.5 - u) / 0.4) + Math.max(0, u - 0.5) * 0.35 * thick;
    const v: V = [0, height - 0.002, a + u * k];
    const half = w * (0.77 - 0.21 * u);
    t.tube(
      "seat.seam" + String(i),
      "SeatSeam",
      "saddle",
      [move(v, -half, -0.006), v, move(v, half, -0.006)],
      0.0038,
      0,
    );
  }
  for (const s of sides) {
    const id = "seat." + hand(s);
    if (p.saddle === "sprung")
      t.rod(
        id + "Mount",
        "SaddleMount",
        "trim",
        [s * w * 0.57, base - 0.125, a + k * 0.22],
        [s * w * 0.57, base - 0.026, a + k * 0.22],
        0.024,
      );
    t.rod(
      id + "Stitch",
      "Piping",
      "stitch",
      [s * w * 0.99, base + low - thick, a + k * 0.1],
      [s * w * 0.75, base - thick * 0.79, b - k * 0.18],
      0.0021,
      0,
    );
  }
  const end = d.tail,
    top = d.tailTop;
  const len = a - end,
    mid = (a + end) / 2;
  const pad = p.passenger,
    thin = p.tail === "tracker" || p.tail === "bobbed",
    h = thin ? 0.022 : 0.058;
  // A bobber intentionally drops the stock behind an unoccupied seat.
  // The frame rails and independent fender carry the rear lighting datum.
  // A fastback hump needs the otherwise unoccupied passenger space.
  // The narrower tracker is only a thin continuation of the saddle.
  // For each former below, length fractions run from the tail lamp
  // to the rear edge of the rider cushion, not towards the front axle.
  const cap = p.tail === "fastback" && !pad ? 0.099 : p.tail === "pod" ? 0.051 : 0;
  const tailAt: V = [0, top - h, mid];
  t.shell(
    "tail",
    "TailCowl",
    p.tail === "bobbed" ? "hub" : "panel",
    tailAt,
    [
      [end, top - h, p.tail === "raised" ? w * 0.43 : w * 0.85, h * 0.53],
      [end + 0.18 * len, top - h + cap * 0.4, w * 0.92, h + cap * 0.5],
      [mid, top - h + cap * 0.51, w * 0.96, h + cap * 0.53],
      [
        a - 0.225 * len,
        (top + base) / 2 - 0.057 + cap * 0.18,
        w * 0.95,
        Math.max(0.045, h + cap * 0.36),
      ],
      [a, base - 0.065, w * 0.91, h],
      [z, base - 0.092, w * 0.84, 0.053],
      [b - 0.022, base - 0.075, w * 0.48, 0.045],
    ],
    p.tail === "fastback" ? 0.91 : 0.55,
    p.tail === "raised" || p.tail === "tracker",
  );
  if (p.sideCovers !== "open")
    for (const s of sides) {
      const path = "tail." + hand(s) + "Valance",
        width = s * (w * 0.95 + 0.012);
      const swept = p.sideCovers === "swept",
        enclosed = p.sideCovers === "enclosed";
      const depth = enclosed ? Math.max(0.26, p.coverDepth) : p.coverDepth;
      const v: V = [width, base - 0.102, z];
      // Seat cheeks bridge the rail to the side of the drive bay, leaving
      // the centre of the rear tyre and the suspension tunnel unfilled.
      const start = Math.min(a - 0.044, enclosed ? end + 0.028 : a - 0.045);
      t.shell(
        path,
        "SideCover",
        swept ? "accent" : "panel",
        v,
        [
          [
            start,
            enclosed ? top - 0.081 : base - 0.062,
            0.017,
            enclosed ? 0.114 : 0.021,
            width * 0.84,
          ],
          [a, base - 0.068 - depth * 0.12, 0.023, depth * (enclosed ? 0.61 : 0.26), width],
          [z, base - 0.067 - depth * 0.42, 0.032, depth * 0.53, width],
          [b - 0.037, base - 0.055 - depth * 0.29, 0.026, depth * 0.34, width * 0.91],
          [b + 0.026, base - 0.073, 0.015, 0.026, width * 0.75],
        ],
        enclosed ? 0.81 : 0.49,
        swept,
      );
      if (p.graphics !== "solid") {
        const lo = move(v, s * 0.029, 0.018, -0.043),
          hi = move(v, s * 0.022, -0.025, 0.092);
        t.part(
          path + ".slash",
          "SideInlay",
          mix(lo, hi),
          [swept ? "black" : "accent"],
          (m) => {
            m.beam(swept ? "black" : "accent", lo, hi, 0.008, 0.017);
          },
          1,
        );
      }
    }
  if (pad) {
    const pos: V = [0, top + 0.018, mid];
    t.shell(
      "tail.pad",
      "PassengerSeat",
      "saddle",
      pos,
      [
        [end + 0.064 * len, top + 0.005, w * 0.71, 0.018],
        [end + 0.27 * len, top + 0.017, w * 0.92, 0.035],
        [mid, top + 0.018, w * 0.92, 0.035],
        [a - 0.13 * len, top - 0.008, w * 0.82, 0.042],
        [a, top - 0.032, w * 0.77, 0.033],
      ],
      0.59,
    );
    t.port("tail.pad", "passenger", move(pos, 0, 0.035));
    if (p.grabRail)
      for (const s of sides) {
        const x = s * (w + 0.029);
        t.tube(
          "tail." + hand(s) + "Grab",
          "GrabHandle",
          "trim",
          [
            [s * w * 0.8, top - h, end + 0.034],
            [x, top + 0.048, end + 0.062],
            [x, top + 0.04, a - 0.067],
            [s * w * 0.73, base - 0.054, a],
          ],
          0.013,
        );
      }
  }
  if (p.backrest) {
    const at: V = [0, (pad ? top : base) + 0.208, pad ? end : a];
    t.box("tail.back", "Backrest", "saddle", at, [2 * w, 0.195, 0.079], 2, true);
    for (const s of sides)
      t.rod(
        "tail.back." + hand(s),
        "BackrestStay",
        "trim",
        move(at, s * 0.75 * w, -0.278),
        move(at, s * 0.75 * w),
        0.011,
      );
  }
}

/** @param t - Owner. @returns Nothing. A pair of tapered shells leave
 * the wheel well open. Their outer skins carry independent vents and
 * tapered livery, rather than painting over an opaque box around the motor. */
function fairing(t: Bike) {
  const { p, d } = t;
  if (p.fairing === "open") return;
  const w = Math.max(p.fairingWidth / 2, d.front.leg + 0.046);
  const low = p.fairing === "full" || p.fairing === "canopy",
    apron = p.fairing === "apron";
  const rear = apron ? d.ahead - 0.22 : low ? d.back + 0.02 : d.crank - 0.14 * d.bay;
  const end = Math.max(d.nose, rear + 0.22),
    len = end - rear;
  const base = low || apron ? d.lower + 0.035 : d.upper - 0.072,
    top = Math.max(base + 0.28, d.lamp + 0.055);
  const h = top - base;
  t.group("cowl", "Fairing", [0, (base + top) / 2, rear + len * 0.57]);
  for (const s of sides) {
    const id = "cowl." + hand(s);
    const x = w * s,
      centre: V = [x, base + 0.55 * h, rear + len * 0.49];
    const nearZ = (q: number) => rear + len * q;
    // The table is a side elevation: q is fractional length, floor
    // and roof fractional heights. Convert each span into centre and
    // half-height, then push that 68 mm pressing out by a signed fraction
    // of the specified beam. The apron rises quickly to leave a footwell.
    const form = (q: number, floor: number, roof: number, width: number): Ring => [
      nearZ(q),
      base + ((floor + roof) * h) / 2,
      0.034,
      (h * (roof - floor)) / 2,
      width * x,
    ];
    const shells: Ring[] = apron
      ? [
          form(0, 0, 0.15, 0.87),
          form(0.18, 0.035, 0.61, 0.98),
          form(0.38, 0.09, 1, 1),
          form(0.79, 0.53, 0.96, 0.94),
          form(1, 0.84, 0.95, 0.62),
        ]
      : [
          form(0, 0.035, low ? 0.16 : 0.26, 0.77),
          form(0.24, 0, 0.49, 0.94),
          form(0.46, low ? 0.04 : 0.17, 0.85, 1),
          form(0.69, low ? 0.26 : 0.24, 1, 1),
          form(0.86, 0.63, 0.98, 0.94),
          form(1, 0.84, 0.939, 0.53),
        ];
    t.shell(id, "FairingPanel", "panel", centre, shells, 0.45, p.fairing !== "apron");
    if (p.graphics !== "solid") {
      const paint: Paint = p.graphics === "coachline" ? "trim" : "accent";
      const stripe = shells.map(
        ([z, y, b, depth, x = 0]): Ring => [
          z,
          y + depth * (p.graphics === "slash" ? 0.24 : 0),
          0.006,
          depth * (p.graphics === "split" ? 0.62 : p.graphics === "coachline" ? 0.053 : 0.23),
          x + s * b,
        ],
      );
      t.shell(id + ".inlay", "FairingInlay", paint, move(centre, s * 0.036), stripe, 0.55, true);
    }
    for (let i = 0; i < p.vents; i++) {
      // Centre each slit within its own fraction of the louvre opening.
      // When more are requested, shrink the blade before they overlap.
      const q = (i + 0.5) / p.vents;
      const a: V = [x + s * 0.042, base + h * (0.31 + q * 0.27), nearZ(apron ? 0.31 : 0.47)];
      const b = move(a, -s * 0.004, 0.035 * h, len * (apron ? 0.21 : 0.16));
      t.part(
        id + ".louvre" + String(i),
        "CoolingVent",
        mix(a, b),
        ["black"],
        (m) => {
          m.beam("black", a, b, 0.012, Math.min(0.021, (h * 0.19) / p.vents));
        },
        1,
      );
    }
    if (p.wings)
      t.shell(
        id + ".wing",
        "Winglet",
        "black",
        [x, top - 0.135, nearZ(0.77)],
        [
          [nearZ(0.62), top - 0.096, 0.042, 0.016, x],
          [nearZ(0.72), top - 0.115, 0.102, 0.012, x + s * 0.046],
          [nearZ(0.9), top - 0.148, 0.051, 0.007, x],
        ],
        0.75,
        true,
      );
  }
  if (!d.fair) return;
  const y = d.lamp + 0.04,
    z = d.nose,
    cover = p.fairing === "canopy";
  // The forward pressing joins the left and right cheeks over the
  // headlight. A longer upper shell turns this into a streamlined canopy.
  const z0 = Math.min(cover ? d.seatFront : d.neck - 0.125, z - 0.19);
  t.shell(
    "cowl.nose",
    "NoseCone",
    "panel",
    [0, y, z],
    [
      [
        z0,
        Math.max(d.seat + 0.068, y + (cover ? 0.059 : 0.009)),
        w * (cover ? 0.29 : 0.59),
        cover ? 0.023 : 0.076,
      ],
      [z0 + (z - z0) * 0.19, y + 0.067, w * 0.74, cover ? 0.069 : 0.088],
      [z0 + (z - z0) * 0.48, y + 0.074, w * 0.86, cover ? 0.095 : 0.091],
      [z - 0.055, y + 0.012, w * 0.935, 0.094],
      [z + 0.059, y - 0.011, w * 0.62, 0.051],
    ],
    0.65,
    cover || p.fairing === "full" ? "pressed" : false,
  );
  if (low)
    t.shell(
      "cowl.keel",
      "BellyPan",
      "body",
      [0, d.lower + 0.078, d.crank],
      [
        [d.back, d.lower + 0.041, w * 0.6, 0.023],
        [d.crank, d.lower + 0.064, w * 0.84, 0.071],
        [d.ahead, d.lower + 0.115, w * 0.66, 0.113],
      ],
      0.55,
      true,
    );
}

/** @param t - Vehicle. @returns Nothing. Tank and nose are optional;
 * a low step-through with no tank must retain a clear, independent seat. */
export function body(t: Bike) {
  tank(t);
  saddle(t);
  fairing(t);
}
