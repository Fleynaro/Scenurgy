import type { Car, Paint, V } from "../mesh";
import { digits } from "../digits";
import { cab, lamps } from "./cab";
import { bands, bar, glazing, serial, sideName, signs, turn } from "./metal";

/** @param t - Mutable car. @param id - Intake address. @param side - Signed X.
 * @param x - Outside skin X. @param y - Intake centre. @param z - Station.
 * @param width - Span along Z. @param h - Intake height.
 * Each blade is an inclined fin. One lit facet with a dark gap conveys a
 * screen without spending a whole box on a few centimetres of sheet metal. */
function vent(
  t: Car,
  id: string,
  side: number,
  x: number,
  y: number,
  z: number,
  width: number,
  h: number,
) {
  const { p } = t;
  t.add(id, "RadiatorGrille", [x, y, z], ["gear", "void", "steel"], (m) => {
    const a = x + side * 0.019;
    m.face(
      "void",
      [side, 0, 0],
      [a, y - h / 2, z - width / 2],
      [a, y + h / 2, z - width / 2],
      [a, y + h / 2, z + width / 2],
      [a, y - h / 2, z + width / 2],
    );
    if (m.level === 2) return;
    for (const s of signs) {
      m.box("gear", [a, y, z + s * width * 0.49], [0.049, h, 0.021]);
      m.box("steel", [a, y + s * h * 0.49, z], [0.043, 0.021, width]);
    }
  });
  const vertical = p.locoVentStyle === "vertical";
  for (let i = 0; i < p.locoSlats; i++) {
    const delta = (i + 0.5) / p.locoSlats - 0.5;
    const at: V = [
      x + side * 0.041,
      y + (vertical ? 0 : delta * h),
      z + (vertical ? delta * width : 0),
    ];
    t.add(
      id + ".blade" + serial(i),
      "VentLouvre",
      at,
      ["gear"],
      (m) => {
        const point = (u: number, v: number): V => [
          at[0] + v * side * 0.012,
          at[1] + (vertical ? u * 0.455 : (v * 0.27) / p.locoSlats) * h,
          at[2] + (vertical ? (v * 0.27) / p.locoSlats : u * 0.461) * width,
        ];
        m.face("gear", [side, 0, 0], point(-1, -1), point(1, -1), point(1, 1), point(-1, 1));
      },
      i % 2 ? 0 : 1,
    );
  }
  if (p.locoVentStyle === "mesh")
    for (let i = 0; i < 5; i++)
      t.box(
        id + ".wire" + serial(i),
        "VentLouvre",
        "frame",
        [x + side * 0.057, y, z + (i - 2) * width * 0.16],
        [0.015, h, 0.012],
        0,
      );
}

/** @param t - Mutable car. @param id - Fan address. @param y - Roof.
 * @param z - Axial centre. @param r - Shroud radius.
 * The recessed impeller disk is opaque. Curved blades turn under the guard. */
function fan(t: Car, id: string, y: number, z: number, r: number) {
  const at: V = [0, y, z];
  t.add(id, "Fan", at, ["gear", "steel", "void"], (m) => {
    if (m.level === 2) {
      turn(m, at, "y", 8, [0, r], ["gear", 0.09, r], ["void", 0.09, 0]);
      return;
    }
    turn(
      m,
      at,
      "y",
      m.level ? 12 : 28,
      [0, r],
      ["gear", 0.101, r],
      ["steel", 0.126, r * 0.94],
      ["gear", 0.126, r * 0.85],
      ["void", 0.041, r * 0.85],
      ["void", 0.041, 0],
    );
    m.rod("gear", [0, y + 0.042, z], [0, y + 0.115, z], r * 0.19, m.level ? 8 : 12);
  });
  for (let j = 0; j < 8; j++) {
    const a = (j * Math.PI) / 4;
    /** @param u - Fraction of shroud radius. @param b - Blade sweep in radians.
     * @returns Position on a gently pitched blade below the static grille. */
    const pos = (u: number, b: number): V => [
      r * u * Math.cos(a + b),
      y + 0.066 + b * 0.039,
      z + r * u * Math.sin(a + b),
    ];
    t.add(
      id + ".blade" + serial(j),
      "FanBlade",
      pos(0.5, 0),
      ["steel"],
      (m) => {
        m.face(
          "steel",
          [0, 1, 0],
          pos(0.17, -0.29),
          pos(0.81, 0.05),
          pos(0.792, 0.367),
          pos(0.17, 0.3),
        );
      },
      0,
    );
  }
  for (let j = -2; j <= 2; j++) {
    const u = j * 0.293,
      half = r * Math.sqrt(0.9 ** 2 - u * u);
    bar(
      t,
      id + ".guard" + serial(j + 2),
      "FanGuard",
      "frame",
      [-half, y + 0.13, z + u * r],
      [half, y + 0.13, z + u * r],
      0.014,
      j % 2 ? 0 : 1,
    );
  }
}

/** @param t - Mutable car. @param id - Hood or main box.
 * @param y - Top. @param lo - First available Z. @param hi - Last available Z.
 * @param width - Roof half width. @param end - Radiator end.
 * Stacks occupy a separate interval, even on a short wheelbase. */
function exhaust(
  t: Car,
  id: string,
  y: number,
  lo: number,
  hi: number,
  width: number,
  end: number,
) {
  const { p } = t;
  const len = hi - lo,
    run = len * (p.locoFans ? 0.36 : 0.9);
  const start = end > 0 ? lo : hi;
  for (let i = 0; i < p.locoStacks; i++) {
    const z = start + (end * (i + 0.5) * run) / p.locoStacks;
    const r = Math.min(0.186, (0.335 * run) / p.locoStacks),
      rise = 0.156 + p.locoStackHeight * 0.0038;
    t.add(
      id + ".stack" + serial(i),
      "ExhaustStack",
      [0, y, z],
      ["gear", "gunmetal", "void"],
      (m) => {
        const at: V = [0, y, z];
        m.box("gear", [0, y + 0.048, z], [r * 3, 0.098, r * 2.58]);
        turn(
          m,
          at,
          "y",
          m.level === 0 ? 16 : m.level === 1 ? 9 : 6,
          [0.09, r],
          ["gunmetal", rise, r],
          ["gear", rise, r * 0.77],
          ["void", rise - 0.063, 0],
        );
      },
    );
  }
  for (let i = 0; i < p.locoFans; i++) {
    const pitch = (len - run) / p.locoFans,
      r = Math.min(width * 0.78, 0.83, pitch * 0.437) * (0.49 + p.locoFanSize * 0.0051);
    fan(t, id + ".fan" + serial(i), y, start + end * (run + (i + 0.5) * pitch), r);
  }
}

/** @param t - Mutable car. @param id - Assembly address. @param lo - Rear Z.
 * @param hi - Front Z. @param w - Half width. @param h - Height above deck.
 * @param end - Zero for a through body, otherwise exposed end of hood.
 * @param large - The prime mover is in the longer hood.
 * A chamber is partitioned in height into plinth, stripe, cooling windows
 * and roof. Each real aperture replaces its wall cell, including portholes. */
function room(
  t: Car,
  id: string,
  lo: number,
  hi: number,
  w: number,
  h: number,
  end: number,
  large = true,
) {
  const { d, p } = t,
    deck = d.deck,
    top = deck + h,
    length = hi - lo,
    centre = (hi + lo) / 2;
  const taper = end ? 0.112 : 0.035 + p.locoCrown * 0.00155;
  const eave = deck + h * (end ? 0.913 : 0.871 - p.locoCrown * 0.00079);
  const lip = eave + 0.56 * (top - eave);
  const y = deck + (eave - deck) * 0.738;
  const roomH = (eave - deck) * 0.476;
  const panes = end ? 0 : p.locoWindows,
    vents = p.locoVentStyle === "sealed" || !large ? 0 : p.locoVentCount;
  const cells = Math.max(1, panes + vents),
    pitch = length / cells;
  const first = Math.floor(vents / 2);
  const { lower, base: plinth, layers, upper } = bands(t, h);
  const primary = p.livery === "twoTone" && !end ? "secondary" : "body";

  const at: V = [0, deck + h / 2, centre];
  t.add(
    id,
    end ? "Hood" : "MachineRoom",
    at,
    [primary, lower, "accent", "roof", "frame", "body"],
    (m) => {
      for (const s of signs) {
        const x = w * s;
        function sheet(
          paint: Paint,
          bottom: number,
          above: number,
          left: number,
          right: number,
          q = x,
          r = x,
        ) {
          m.face(
            paint,
            [s, 0, 0],
            [q, bottom, left],
            [q, bottom, right],
            [r, above, right],
            [r, above, left],
          );
        }
        if (p.livery === "swoop") {
          // Drop both boundaries towards mid-car without narrowing the
          // stripe or moving its end seams against the cab.
          for (const end of signs) {
            const tip = centre + end * length * 0.5,
              breakZ = centre + end * length * 0.263;
            const v = deck + (plinth - deck) * 0.71;
            const lift = (z: number) => (z === deck || z === y - roomH / 2 ? z : z + v - plinth);
            for (const [finish, low, high] of [
              [lower, deck, plinth],
              ...layers,
              [primary, upper, y - roomH / 2],
            ] as const) {
              m.face(
                finish,
                [s, 0, 0],
                [x, low, tip],
                [x, high, tip],
                [x, lift(high), breakZ],
                [x, lift(low), breakZ],
              );
              sheet(finish, lift(low), lift(high), centre, breakZ);
            }
          }
        } else {
          sheet(lower, deck, plinth, lo, hi);
          for (const [finish, low, high] of layers) sheet(finish, low, high, lo, hi);
          sheet(primary, upper, y - roomH / 2, lo, hi);
        }
        sheet(primary, y + roomH / 2, eave, lo, hi);
        for (let i = 0; i < cells; i++) {
          if (i >= first && i < first + panes) continue;
          sheet(primary, y - roomH / 2, y + roomH / 2, lo + i * pitch, lo + (i + 1) * pitch);
        }
        sheet("roof", eave, lip, lo, hi, x, s * (w - 0.32 * taper));
        sheet("roof", lip, top, lo, hi, s * (w - 0.32 * taper), s * (w - taper));
      }
      const flat = w - taper;
      m.face(
        "roof",
        [0, 1, 0],
        [-flat, top, lo],
        [flat, top, lo],
        [flat, top, hi],
        [-flat, top, hi],
      );
      if (end) {
        const z = end > 0 ? hi : lo;
        for (const [finish, low, high] of [
          [lower, deck, plinth],
          ...layers,
          ["body", upper, eave],
        ] as const)
          m.face(finish, [0, 0, end], [-w, low, z], [w, low, z], [w, high, z], [-w, high, z]);
        m.face("roof", [0, 0, end], [-w, eave, z], [w, eave, z], [flat, top, z], [-flat, top, z]);
      }
    },
  );
  t.proxy(id, at, [w * 2, h, length]);
  t.port(id, "mount", [0, deck, centre]);
  for (const s of signs) {
    const side = id + sideName(s),
      x = w * s;
    for (let i = 0; i < panes; i++) {
      const z = lo + (first + i + 0.5) * pitch;
      const round = p.locoWindowShape === "round",
        width = Math.min(0.83, pitch * 0.81);
      const height = Math.min(roomH * 0.81, round ? width : 0.85),
        span = round ? height : width;
      const key = side + "Light" + serial(i);
      // Matching spandrels preserve the chosen square or circular aperture
      // even when its allotted cell stretches across the entire machine room.
      t.add(key, "CabPanel", [x, y, z], [primary], (m) => {
        for (const j of signs) {
          const a = z + (j * pitch) / 2,
            b = z + (j * span) / 2,
            l = y - roomH / 2,
            u = y + roomH / 2;
          m.face(primary, [s, 0, 0], [x, l, a], [x, l, b], [x, u, b], [x, u, a]);
          const q = y + (j * roomH) / 2,
            r = y + (j * height) / 2;
          m.face(
            primary,
            [s, 0, 0],
            [x, q, z - span / 2],
            [x, q, z + span / 2],
            [x, r, z + span / 2],
            [x, r, z - span / 2],
          );
        }
      });
      glazing(
        t,
        key + ".frame",
        "EngineWindow",
        (u, v, k) => [x + s * k, y + v, z + u],
        [s, 0, 0],
        span,
        height,
        primary,
        round,
      );
    }
    for (let i = 0; i < vents; i++) {
      const index = i < first ? i : i + panes;
      vent(
        t,
        side + "Intake" + serial(i),
        s,
        x,
        y,
        lo + (index + 0.5) * pitch,
        pitch * 0.896,
        roomH * (0.39 + p.locoVentDepth * 0.0053),
      );
    }
    if (!large) continue;
    const ribs = p.locoRibs;
    for (let j = 0; j < ribs; j++) {
      const v = deck + (plinth - deck) * (0.18 + (0.66 * (j + 0.5)) / ribs);
      t.box(
        side + "Rib" + serial(j),
        "Flute",
        lower,
        [x + s * 0.012, v, centre],
        [0.027, Math.min(0.037, ((plinth - deck) * 0.451) / ribs), length * 0.94],
        j % 2 ? 0 : 1,
      );
    }
    if (p.locoHatches) {
      for (const e of signs) {
        const z = centre + e * length * 0.393;
        const key = side + (e === 1 ? "Front" : "Rear") + "Hatch";
        const h = (plinth - deck) * 0.78,
          l = Math.min(1.3, length * 0.159);
        t.box(key, "ServiceHatch", "frame", [x + s * 0.033, deck + 0.61 * h, z], [0.022, h, l], 1);
        t.box(
          key + ".panel",
          "CabPanel",
          lower,
          [x + s * 0.047, deck + 0.61 * h, z],
          [0.019, h * 0.921, l * 0.954],
          1,
        );
        t.box(
          key + ".latch",
          "Latch",
          "steel",
          [x + s * 0.061, deck + 0.63 * h, z + 0.352 * l],
          [0.041, 0.14, 0.041],
          0,
        );
      }
    }
    if (p.numbering) {
      const size = Math.min(0.19, (plinth - deck) * 0.44);
      const pos: V = [x + s * 0.026, deck + 0.51 * (plinth - deck), centre];
      t.box(side + "Plate", "ServiceHatch", "frame", pos, [0.059, size * 1.38, size * 4.34], 1);
      digits(
        t,
        side + "Plate.text",
        [pos[0] + s * 0.032, pos[1], pos[2]],
        s,
        p.serial,
        4,
        size,
        "white",
      );
    }
  }
  if (end) {
    const z = end === 1 ? hi : lo;
    lamps(t, id, z, deck + h * 0.66, w, end);
    if (p.numbering && end > 0)
      digits(
        t,
        id + ".number",
        [0, (upper + deck + h * 0.528) / 2, z + 0.012],
        0,
        p.serial,
        4,
        Math.min(0.18, h * 0.136),
        "white",
      );
    if (large && p.hoodRadiator) {
      // The upper radiator bulge stands clear of the walking surface.
      const z0 = z - end * length * 0.16;
      t.box(
        id + ".radiator",
        "RadiatorGrille",
        "gear",
        [0, top - 0.15, z0],
        [2.31 * w, 0.277, length * 0.308],
      );
      for (const side of signs)
        for (let i = 0; i < 3; i++)
          t.box(
            id + sideName(side) + "Trim" + serial(i),
            "VentLouvre",
            "steel",
            [side * w * 1.16, top - 0.233 + 0.081 * i, z0],
            [0.027, 0.024, length * 0.3],
            1,
          );
    }
  }
  if (large && d.kind !== "electric") exhaust(t, id, top, lo + 0.08, hi - 0.08, w, end || -1);
}

/** @param t - Mutable car. @param id - Address. @param lo - Rear station.
 * @param hi - Front station. Place a stanchion at each end of the walkway
 * and distribute an integer number of equal spans between them. */
function walkway(t: Car, id: string, lo: number, hi: number) {
  const { d, p } = t,
    n = Math.ceil((hi - lo) / 1.57);
  for (const s of signs) {
    const x = s * (d.width * 0.5 - 0.076),
      key = id + sideName(s) + "Rail";
    const y = d.deck + 0.96;
    t.box(key, "GuardRail", "gear", [x, d.deck + 0.047, (lo + hi) / 2], [0.109, 0.094, hi - lo], 1);
    for (let i = 0; i <= n; i++) {
      const z = lo + ((hi - lo) * i) / n;
      bar(
        t,
        key + ".post" + serial(i),
        "GuardPost",
        "gear",
        [x, d.deck + 0.09, z],
        [x, y, z],
        0.026,
        1,
      );
    }
    for (let i = 0; i < p.hoodRailBars; i++) {
      const level = y - (0.82 * i) / p.hoodRailBars;
      bar(
        t,
        key + ".bar" + serial(i),
        "GuardRail",
        "accent",
        [x, level, lo],
        [x, level, hi],
        0.027,
        1,
      );
    }
  }
}

/** @param t - Mutable electric or diesel-powered car.
 * A full-width body has two opposed driving ends. A hood unit divides the
 * remaining run between a high engine hood and a low visibility nose. */
export function machinery(t: Car) {
  const { p, d } = t,
    half = d.length / 2;
  const length = 2.17 + Math.min(1.56, d.length * 0.097) * p.locoCabLength * 0.01;
  if (d.kind === "electric" || d.kind === "diesel") {
    cab(t, "frontCab", half - 0.128, 1, length);
    cab(t, "rearCab", -half + 0.128, -1, length);
    room(t, "body", -half + 0.128 + length, half - 0.128 - length, d.width / 2, d.height, 0);
    return;
  }
  const american = d.kind === "american";
  const sign = american ? 1 : -1;
  const lo = -half + 0.614,
    hi = half - 0.614;
  const run = hi - lo - length;
  const nose = run * (0.128 + 0.00211 * p.hoodPosition);
  const front = american ? hi - nose : lo + nose + length;
  const hoodW = d.width * (0.233 + 0.00116 * p.hoodWidth),
    hoodH = d.height * (american ? 0.901 : 0.788);
  const noseW = american ? Math.min(0.423 * d.width, hoodW * 1.33) : hoodW;
  const noseH = d.height * (0.247 + 0.00187 * p.hoodHeight);
  cab(t, "cab", front, 1, length);
  room(t, "hood", american ? lo : front, american ? front - length : hi, hoodW, hoodH, -sign);
  room(t, "nose", american ? front : lo, american ? hi : front - length, noseW, noseH, sign, false);
  if (p.hoodWalkway) {
    walkway(
      t,
      "hood",
      american ? lo - 0.255 : front + 0.08,
      american ? front - length - 0.08 : hi + 0.255,
    );
    walkway(
      t,
      "nose",
      american ? front + 0.08 : lo - 0.255,
      american ? hi + 0.255 : front - length - 0.08,
    );
  }
}
