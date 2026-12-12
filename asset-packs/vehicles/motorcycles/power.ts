import { sides, hand, mix, move, polar, annulus, cuts, turn, type V } from "./forms";
import type { Bike } from "./assembly";
import { rad } from "./layout";

/** @param t - Vehicle plan. @returns Nothing. The centre of the gearbox
 * anchors cylinder banks, final drive and exhaust paths. Dimensions are
 * bounded by the reserved space, including the shorter scooter power bay. */
export function power(t: Bike) {
  const { p, d } = t,
    h = d.upper - d.lower,
    w = p.engineWidth;
  // These packaging ratios are styling choices. Limit the case to
  // 510 mm even when rake stretches the axle distance. A scooter uses
  // 42% of the bay to keep its front footwell; a conventional frame
  // can afford 72%. The remaining height houses the upper banks.
  const span = Math.min(d.bay * (d.step ? 0.42 : 0.72), 0.51);
  const at: V = [0, d.lower + h * 0.305, d.crank];
  const radius = Math.min(h * 0.27, span * 0.345);
  t.group("power", "PowerUnit", at);
  t.proxy("power", [0, d.lower + h / 2, d.crank], [w, h, span]);
  t.box("power.case", "Gearbox", "hub", at, [w * 0.9, 2 * radius, span], 2, true);
  for (const s of sides) {
    // A machined cover reaches 0.5% of the case width beyond its wall.
    // The shallow concentric cap and inspection plug sit on that plane.
    // Divide the outer flange into eight bolt positions, preserving IDs.
    const stem = "power." + hand(s),
      centre = move(at, s * w * 0.505);
    t.rod(stem, "CrankCover", "alloy", move(centre, -s * 0.052), centre, radius);
    t.rod(stem + ".cap", "InspectionCover", "trim", centre, move(centre, s * 0.014), radius * 0.64);
    t.rod(
      stem + ".plug",
      "InspectionPlug",
      "hub",
      move(centre, s * 0.014),
      move(centre, s * 0.021),
      radius * 0.195,
      1,
    );
    for (let i = 0; i < 8; i++) {
      const pos = polar(centre, 0, radius * 0.82, (i * turn) / 8);
      t.rod(stem + ".bolt" + String(i), "Stud", "trim", pos, move(pos, s * 0.006), 0.005, 0);
    }
  }
  if (p.engine === "electric") {
    // An unbroken cell tray and heat sink replace heads and exhausts.
    // Cosmetic ribs are individual optics but share one alloy draw.
    const pack = move(at, 0, h * 0.395);
    t.box("power.pack", "Battery", "alloy", pack, [w, h * 0.58, span], 2, true);
    for (const s of sides) {
      for (let i = 0; i < p.batteryRibs; i++) {
        // Distribute ribs at equal cell centres across the middle 76% of
        // the tray. Keep the end bevels clear regardless of rib count.
        const pos = move(pack, (s * w) / 2, 0, span * ((0.76 * (i + 0.5)) / p.batteryRibs - 0.38));
        t.box(
          "power.pack." + hand(s) + "Rib" + String(i),
          "CoolingRib",
          "hub",
          pos,
          [0.016, h * 0.44, 0.009],
          1,
        );
      }
      t.box(
        "power.pack." + hand(s) + "Bus",
        "BusBar",
        "accent",
        move(pack, (s * w) / 2, h * 0.235),
        [0.022, 0.013, span * 0.69],
      );
    }
  } else {
    // A flat twin and a V share a pair of banks, not their directions.
    // Spacing is centre-to-centre for inline layouts; a single uses
    // the same equation at index zero and therefore stays on axis.
    const count = p.engine === "single" ? 1 : p.engine === "parallel" ? p.cylinders : 2;
    const width = p.engine === "parallel" || p.engine === "single" ? (w * 0.79) / count : w * 0.59;
    const box = p.engine === "boxer",
      vee = p.engine === "vee";
    for (let i = 0; i < count; i++) {
      const s = 2 * i - 1;
      // A V pair diverges in the YZ plane. A flat twin uses opposing
      // outboard axes, and an inline family repeats along the crankshaft.
      const start = move(at, box ? s * w * 0.36 : vee ? 0 : (i - (count - 1) / 2) * width, h * 0.1);
      const dy = h * (box ? 0.13 : 0.51);
      const dz = vee
        ? s * Math.min(0.39 * span, dy * Math.tan(rad(p.bankAngle / 2)))
        : box
          ? 0
          : 0.065 * span;
      const end = move(start, box ? s * 0.198 : 0, dy, dz),
        bore = Math.min(width * 0.42, span * 0.27, 0.088);
      const id = "power.bank" + String(i);
      t.rod(id, "Cylinder", "hub", start, end, bore);
      t.rod(
        id + ".head",
        "CylinderHead",
        "alloy",
        mix(start, end, 0.85),
        mix(start, end, 1.1),
        bore * 1.14,
      );
      t.rod(
        id + ".lid",
        "CamCover",
        "trim",
        mix(start, end, 1.1),
        mix(start, end, 1.135),
        bore * 1.05,
        1,
      );
      for (let j = 0; j < p.cylinderFins; j++) {
        // Split the middle 63% of each barrel into equal fin pitches.
        // A fin uses 29/63 of its pitch, leaving visible dark gaps.
        // With zero fins this loop (and thus both divisions) never runs.
        const lo = 0.19 + (0.63 * j) / p.cylinderFins;
        t.rod(
          id + ".fin" + String(j),
          "CoolingFin",
          "rotor",
          mix(start, end, lo),
          mix(start, end, lo + 0.29 / p.cylinderFins),
          bore * 1.17,
          0,
        );
      }
      if (p.exhaust !== "none") {
        const port = move(end, 0, 0, bore * 0.5),
          z = d.crank + span * 0.54;
        // The equaliser terminates at a shared header. Distribute adjacent
        // pipes in X rather than collapsing an inline six to one stroke.
        const x = box ? end[0] : port[0];
        t.tube(
          id + ".header",
          "ExhaustHeader",
          "trim",
          [
            port,
            [x, end[1] - 0.02, z - 0.022],
            [x, at[1] + 0.032, z],
            [x, d.lower + 0.05, z - 0.055],
            [0, d.lower + 0.05, at[2]],
          ],
          Math.min(0.022, width * 0.28),
        );
      }
    }
    if (p.airFilter !== "none") {
      const filter = move(at, w * 0.46, h * 0.33);
      if (p.airFilter === "round") {
        t.rod("power.intake", "AirFilter", "alloy", move(filter, -0.07), filter, radius * 0.76);
        t.rod("power.intake.cap", "FilterCap", "trim", filter, move(filter, 0.013), radius * 0.66);
      } else
        t.box(
          "power.intake",
          "AirFilter",
          "black",
          filter,
          [0.122, h * 0.32, span * 0.48],
          2,
          true,
        );
    }
    exhaust(t, at);
  }
  if (p.radiator) {
    const core: V = [0, d.lower + h * 0.65, d.crank + span * 0.54];
    t.box("power.cooler", "Radiator", "hub", core, [w * 0.83, h * 0.53, 0.049]);
    for (let i = 0; i < 10; i++)
      t.box(
        "power.cooler.slat" + String(i),
        "RadiatorSlat",
        "alloy",
        move(core, 0, h * (i - 4.5) * 0.048, 0.026),
        [w * 0.8, 0.006, 0.007],
        1,
      );
  }
  drive(t, at);
}

/** @param t - Static vehicle. @param at - Gearbox origin. @returns Nothing.
 * Belts and chains span two equal-pitch circles. Their common external
 * tangents run parallel to the centres and stay outside the tyre. */
function drive(t: Bike, at: V) {
  const { d, p } = t,
    x = -d.rear.w - 0.033;
  const a = move(d.rear.at, x),
    b = move(at, x),
    r = d.rear.rim * 0.445;
  t.group("transmission", "Transmission", a);
  if (p.drive === "shaft") {
    t.rod("transmission.shaft", "DriveShaft", "hub", a, b, 0.035);
    t.rod("transmission.bevel", "FinalDrive", "alloy", move(a, -0.031), move(a, 0.038), r);
    return;
  }
  const chain = p.drive === "chain",
    paint = chain ? "alloy" : "rubber";
  // Rotate (dy,dz) by a quarter turn, normalise then scale by the
  // pitch radius: (r dz/L, −r dy/L) offsets both centres to the same
  // tangent line. Nonzero L follows from the axle-to-crank reservation.
  const dz = b[2] - a[2],
    dy = b[1] - a[1],
    k = r / Math.hypot(dy, dz);
  for (const [i, centre] of [a, b].entries()) {
    t.part(
      "transmission.gear" + String(i),
      chain ? "Sprocket" : "Pulley",
      centre,
      ["alloy"],
      (m) => {
        annulus(m, "alloy", centre, r * 0.47, r + 0.007, 0.009);
      },
    );
  }
  for (const s of sides) {
    const lo = move(a, 0, k * dz * s, -k * dy * s),
      hi = move(b, 0, k * dz * s, -k * dy * s);
    const path = "transmission." + hand(s);
    t.part(path, chain ? "ChainRun" : "DriveBelt", mix(lo, hi), [paint], (m) => {
      m.beam(paint, lo, hi, chain ? 0.018 : 0.032, 0.012);
    });
    if (chain)
      t.part(
        path + ".pins",
        "ChainPins",
        mix(lo, hi),
        ["trim"],
        (m) => {
          const n = Math.ceil(Math.hypot(dy, dz) / 0.019);
          for (let i = 0; i < n; i++) {
            const pos = mix(lo, hi, i / n);
            m.rod("trim", move(pos, -0.012), move(pos, 0.012), 0.004, 5);
          }
        },
        0,
      );
  }
}

/** @param t - Assembly. @param at - Crankcase. @returns Nothing.
 * A shared collector feeds one or two cans; the twin-stack variant
 * offsets a second outlet on the same side instead of mirroring it. */
function exhaust(t: Bike, at: V) {
  const { p, d } = t;
  if (p.exhaust === "none") return;
  const radius = p.canDiameter / 2000;
  for (const index of p.exhaust === "twin" || p.exhaust === "staggered" ? [0, 1] : [0]) {
    const s = index === 1 && p.exhaust === "twin" ? -1 : 1;
    const high = p.exhaust === "high",
      belly = p.exhaust === "belly";
    const x = s * (belly ? p.engineWidth / 2 + radius * 0.4 : d.pipe);
    // Belly pipes start 80 mm forward of the crank. A staggered pair
    // sets its upper outlet 100 mm aft and keeps 26 mm vertical clearance
    // between the two barrels, independent of their chosen diameter.
    const z = belly
      ? d.crank + 0.08
      : d.back + 0.047 - index * (p.exhaust === "staggered" ? 0.1 : 0);
    const y = high
      ? d.seat - 0.207
      : Math.max(d.lower + radius, d.rear.r * 0.61) +
        (p.exhaust === "staggered" ? index * (radius * 2 + 0.026) : 0);
    const a: V = [x, y, z],
      b: V = [x, y + p.canLength * (high ? 0.38 : belly ? 0.04 : 0.19), z - p.canLength];
    const stem = "power.can" + String(index);
    t.rod(stem, "Silencer", "alloy", a, b, radius);
    t.tube(
      stem + ".link",
      "Collector",
      "trim",
      [[0, d.lower + 0.05, at[2]], [x, d.lower + 0.055, at[2] + 0.066], a],
      radius * 0.43,
    );
    for (const [i, q] of [0.08, 0.88].entries())
      t.rod(
        stem + ".band" + String(i),
        "SilencerBand",
        "trim",
        mix(a, b, q),
        mix(a, b, q + 0.038),
        radius * 1.045,
        1,
      );
    t.rod(stem + ".tail", "Outlet", "trim", b, mix(a, b, 1.07), radius * 0.72);
    t.rod(
      stem + ".tail.bore",
      "OutletBore",
      "rubber",
      mix(a, b, 1.07),
      mix(a, b, 1.076),
      radius * 0.53,
    );
    if (p.heatShield)
      t.part(
        stem + ".guard",
        "HeatShield",
        mix(a, b),
        ["trim", "hub"],
        (m) => {
          const start = move(mix(a, b, 0.16), s * radius * 0.9),
            end = move(mix(a, b, 0.79), s * radius * 0.9);
          m.beam("trim", start, end, 0.012, radius * 1.09);
          if (!m.level)
            for (let i = 0; i < 5; i++) {
              const pos = move(mix(start, end, (i + 1) / 6), s * 0.007);
              m.rod("hub", pos, move(pos, s * 0.001), radius * 0.21, cuts(m, 12, 6, 4));
            }
        },
        1,
      );
  }
}
