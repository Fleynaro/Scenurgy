import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { radians, up } from "../../shared/sheet-metal";
import { panelFrame } from "../../shared/instrument-face";
import {
  type Drawing,
  sides,
  hand,
  mid,
  floor,
  sill,
  throat,
  across,
  mul,
  front,
} from "./surfaces";

/** @param d - One hull in ship space. The fully stowed stair IS the
 * closing floor hatch. Opening it exposes the stairwell all the way to the
 * landing. Side decks give cockpit access even with the stair completely down. */
export function boarding(d: Drawing) {
  const { f, p } = d,
    w = p.treadWidth / 2,
    z = (sill + throat) / 2;
  for (const k of sides) {
    const id = hand(k) + ".catwalk";
    d.box(
      id,
      "floor",
      "neck",
      [(k * (1.82 + w)) / 2, floor - 0.09, z],
      [1.82 - w, 0.18, throat - sill],
      "dark",
      2,
      0,
      true,
    );
    d.box(
      id + ".edge",
      "rim",
      id,
      [k * (w + 0.03), floor + 0.01, z],
      [0.06, 0.03, throat - sill],
      "gold",
      1,
    );
    if (p.rails)
      for (let j = 0; j < 5; j++)
        d.box(
          id + ".guide" + String(j),
          "light",
          id,
          [k * 1.745, 2.82, 0.64 + j * 0.89],
          [0.075, 0.036, 0.59],
          "ice",
          0,
        );
  }
  if (p.ramp === 0) {
    d.box(
      "apron",
      "hatch",
      "neck",
      [0, floor - 0.09, z],
      [2 * w, 0.18, throat - sill],
      "grey",
      2,
      0,
      true,
    );
    d.box(
      "apron.panel",
      "panel",
      "apron",
      [0, floor - 0.19, z],
      [2 * w - 0.18, 0.025, throat - sill - 0.19],
      "ivory",
      1,
    );
    return;
  }
  // A smooth collision proxy avoids snagging a walking capsule on every riser.
  const at = f.ramp,
    a = at(0, 0),
    b = at(0, 1);
  const under = (x: number, t: number): Vec3 => [x, Math.max(0, at(x, t)[1] - 0.156), at(x, t)[2]];
  const dz = f.run / p.treads,
    h = f.drop / p.treads;
  d.put("apron", "ramp", "neck", mid(a, b), "grey", (s) => {
    const low = (x: number) => under(x, 0),
      end = (x: number) => under(x, 1);
    s.sheet([0, -1, 0], low(-w), low(w), end(w), end(-w));
    if (s.level === 2) s.sheet([0, 1, 0], at(-w, 0), at(w, 0), at(w, 1), at(-w, 1));
    for (const k of sides) {
      const x = w * k;
      s.sheet(mul(across, k), at(x, 0), at(x, 1), low(x));
      if (p.ramp < 100) s.sheet(mul(across, k), low(x), at(x, 1), end(x));
    }
    if (p.ramp < 100) s.sheet(front, at(-w, 1), at(w, 1), end(w), end(-w));
  });
  // End the thin contact 14 cm before the tip to keep it off the apron.
  const cut = 0.063,
    inset = 0.14;
  d.solid(
    "apron",
    at(0, (1 - inset / f.length) * 0.5, -cut / 2),
    [2 * w, cut, f.length - inset],
    f.angle,
  );
  for (let i = 0; i < p.treads; i++) {
    const x = w,
      y = floor - i * h,
      lo = sill + i * dz,
      hi = lo + dz,
      id = "tread" + String(i);
    d.put(
      id,
      "step",
      "apron",
      [0, y, lo + dz / 2],
      i % 2 ? "dark" : "primer",
      (s) => {
        s.sheet([0, 1, 0], [-x, y, lo], [x, y, lo], [x, y, hi], [-x, y, hi]);
        s.sheet(front, [-x, y, hi], [x, y, hi], [x, y - h, hi], [-x, y - h, hi]);
        for (const k of sides)
          s.sheet(mul(across, k), [x * k, y, lo], [x * k, y, hi], [x * k, y - h, hi]);
      },
      1,
    );
    d.box(
      id + ".lip",
      "trim",
      id,
      [0, y + 0.007, hi - 0.037],
      [2 * x, 0.014, 0.046],
      i === 0 || i === p.treads - 1 ? "gold" : "metal",
      0,
    );
    if (p.rails && i % 2 === 0)
      for (const k of sides)
        d.box(
          id + hand(k),
          "light",
          id,
          [k * (w - 0.11), y + 0.01, lo + dz * 0.43],
          [0.052, 0.022, 0.14],
          "ice",
          0,
        );
  }
}
/** @param d - Assembly. @param side - Direction towards the cabin wall.
 * @param i - Index from neck. @param z - Row station. Face passengers inboard.
 * Keep each pedestal, cushion, restraint and grab arm individually addressable. */
function bench(d: Drawing, side: number, i: number, z: number) {
  const id = hand(side) + ".passenger" + String(i),
    x = d.p.spacing / 2;
  const pt = (depth: number, height: number, shift = 0): Vec3 => [
    side * (x + depth),
    floor + height,
    z + shift,
  ];
  d.box(id, "seat", "salon", pt(0.29, 0.42), [0.58, 0.155, 0.648], "seat", 1, 0, true);
  d.box(id + ".base", "pedestal", id, pt(0.36, 0.18), [0.38, 0.36, 0.52], "dark", 1, 0, true);
  d.box(id + ".back", "back", id, pt(0.57, 0.82), [0.15, 0.85, 0.641], "seat", 1, 0, true);
  d.box(id + ".head", "head", id, pt(0.55, 1.294), [0.22, 0.24, 0.46], "seat", 0);
  d.box(id + ".arm", "rest", id, pt(0.32, 0.64, 0.31), [0.52, 0.086, 0.085], "metal", 0);
  for (let j = 0; j < 4; j++)
    d.box(
      id + ".roll" + String(j),
      "trim",
      id,
      pt(0.482, 0.59 + j * 0.17),
      [0.055, 0.139, 0.541],
      "seat",
      0,
    );
  d.box(id + ".belt", "buckle", id, pt(0.14, 0.522, -0.195), [0.142, 0.058, 0.082], "gold", 0);
  d.rod(id + ".post", "rail", id, pt(0.32, 0.662, 0.313), pt(0.32, 1.969, 0.313), 0.03, "metal", 0);
  d.rod(id + ".grip", "rail", id, pt(0.32, 1.969, 0.313), pt(0.76, 2.49, 0.313), 0.042, "metal", 0);
}
/** @param d - Hollow passenger bay and aisle from the supplied floor plan.
 * Lateral cargo lids are closed covers, not entrances to an invented deck. */
export function saloon(d: Drawing) {
  const { p } = d;
  d.box("salon", "floor", "keel", [0, 2.604, -4.82], [7.37, 0.008, 8.29], "sand", 1);
  d.box(
    "service",
    "hatchCover",
    "salon",
    [0, 2.615, -1.23],
    [1.44, 0.018, 1.03],
    "dark",
    1,
    0,
    true,
  );
  d.box("service.lid", "panel", "service", [0, 2.627, -1.23], [1.28, 0.013, 0.88], "primer", 0);
  d.box("service.pull", "pull", "service", [0, 2.638, -1.45], [0.33, 0.013, 0.072], "gold", 0);
  for (const k of sides) {
    const id = hand(k);
    // Service lights sit just below their panel; no lighting on the paint itself.
    d.box(
      id + ".cove",
      "bezel",
      "salon",
      [k * 0.91, 5.071, -4.48],
      [0.233, 0.092, 7.89],
      "shadow",
      1,
    );
    d.box(
      id + ".spine",
      "trim",
      "salon",
      [k * 0.57, 5.077, -4.48],
      [0.054, 0.075, 7.89],
      "dark",
      1,
    );
    d.box(
      id + ".neckCove",
      "bezel",
      "neck",
      [k * 0.92, 5.082, 2.19],
      [0.215, 0.066, 5.18],
      "shadow",
      1,
    );
    d.rod(
      id + ".neckRail",
      "rail",
      "neck",
      [k * 1.654, 3.52, 0.32],
      [k * 1.654, 3.52, 4.735],
      0.041,
      "metal",
      1,
    );
    for (let i = 0; i < 4; i++) {
      const z = 0.468 + i * 1.367;
      d.box(
        id + ".mount" + String(i),
        "flange",
        "neck",
        [k * 1.712, 3.512, z],
        [0.136, 0.109, 0.118],
        "primer",
        0,
      );
      d.box(
        id + ".join" + String(i),
        "seam",
        "neck",
        [k * 1.765, 3.885, z],
        [0.035, 2.28, 0.054],
        "grey",
        0,
      );
      d.box(
        id + ".line" + String(i),
        "light",
        "neck",
        [k * 0.92, 5.037, z - 0.18],
        [0.132, 0.026, 1.204],
        "ice",
        1,
      );
    }
    // Numbers 9 and 10 flank the entry, leaving a two-way passage at the sill.
    const c = id + ".emergency";
    d.box(c, "locker", "salon", [k * 1.668, 3.65, -0.24], [0.234, 1.98, 0.73], "sand", 1, 0, true);
    for (const sign of sides)
      d.box(
        c + hand(sign),
        "panel",
        c,
        [k * 1.535, 3.76 + sign * 0.24, -0.25],
        [0.035, 0.29, 0.51],
        sign > 0 ? "red" : "ivory",
        0,
      );
    for (let j = 0; j < p.lockers; j++) {
      const z = -0.82 - ((j + 0.5) * 1.42) / p.lockers,
        root = id + ".locker" + String(j);
      d.box(
        root,
        "locker",
        "salon",
        [k * 1.79, 3.726, z],
        [0.84, 2.2, 1.39 / p.lockers],
        "dark",
        1,
        0,
        true,
      );
      d.box(
        root + ".face",
        "panel",
        root,
        [k * 1.352, 3.72, z],
        [0.048, 2.03, 1.3 / p.lockers],
        "sand",
        1,
      );
      d.box(root + ".handle", "pull", root, [k * 1.308, 3.57, z], [0.069, 0.29, 0.052], "metal", 0);
      d.box(
        root + ".bar",
        "light",
        root,
        [k * 1.319, 4.47, z],
        [0.028, 0.035, 0.87 / p.lockers],
        "ice",
        0,
      );
    }
    for (let i = 0; i < p.passengers; i++)
      bench(d, k, i, -2.46 - ((i + 0.5) * 5.44) / p.passengers);
    for (let i = 0; i < p.racks; i++) {
      const z = -2.2 - ((i + 0.5) * 6.04) / p.racks,
        root = id + ".hatch" + String(i);
      d.box(root, "cargo", "salon", [k * 2.84, 2.624, z], [1.32, 0.042, 5.76 / p.racks], "dark", 1);
      d.box(
        root + ".lid",
        "panel",
        root,
        [k * 2.84, 2.654, z],
        [1.19, 0.033, 5.39 / p.racks],
        "grey",
        0,
      );
      for (const edge of sides)
        d.box(
          root + hand(edge),
          "pull",
          root,
          [k * 2.84 + edge * 0.44, 2.673, z],
          [0.063, 0.018, 0.28],
          "gold",
          0,
        );
    }
    d.box(
      id + ".bin",
      "locker",
      "salon",
      [k * 3.35, 4.71, -5.12],
      [0.95, 0.58, 6.38],
      "primer",
      1,
      0,
      true,
    );
    for (let j = 0; j < 8; j++) {
      const z = -1.05 - 0.98 * j;
      d.box(
        id + ".strip" + String(j),
        "light",
        "salon",
        [k * 0.91, 5.015, z],
        [0.116, 0.042, 0.81],
        "ice",
        1,
      );
      d.box(
        id + ".guide" + String(j),
        "trim",
        "salon",
        [k * (p.spacing / 2 - 0.08), 2.615, z],
        [0.038, 0.02, 0.93],
        "grey",
        0,
      );
      d.box(
        id + ".ceiling" + String(j),
        "panel",
        "salon",
        [k * 1.9, 5.08, z],
        [1.52, 0.052, 0.909],
        "grey",
        0,
      );
    }
    d.box(
      id + ".bulk",
      "wall",
      "salon",
      [k * 1.825, 3.84, -8.71],
      [3.64, 2.47, 0.53],
      "dark",
      1,
      0,
      true,
    );
    for (let i = 0; i < 3; i++) {
      const panel = id + ".bay" + String(i),
        x = k * (0.55 + i * 1.201);
      d.box(
        panel,
        i === 0 && k === 1 ? "refresher" : "locker",
        id + ".bulk",
        [x, 3.81, -8.424],
        [1.078, 2.275, 0.082],
        "sand",
        1,
      );
      d.box(
        panel + ".access",
        "pull",
        panel,
        [x - k * 0.368, 3.54, -8.357],
        [0.085, 0.22, 0.061],
        "metal",
        0,
      );
      d.box(
        panel + ".strip",
        "light",
        panel,
        [x, 4.65, -8.366],
        [0.423, 0.039, 0.041],
        i === 0 && k === 1 ? "amber" : "ice",
        0,
      );
    }
  }
  for (let i = 0; i < 8; i++) {
    d.box(
      "deck" + String(i),
      "seam",
      "salon",
      [0, 2.61, -1.81 - i * 0.9],
      [2.98, 0.009, 0.025],
      "primer",
      0,
    );
    d.box(
      "rib.over" + String(i),
      "rib",
      "salon",
      [0, 5.048, -0.83 - 0.98 * i],
      [1.094, 0.075, 0.088],
      "dark",
      0,
    );
  }
}
/** Two identical panel tools sit in the actual tilted console face. Screen
 * surfaces use their installed stock slots; circuitry is decorative, not
 * telemetry. The dark cowl owns the screen surrounds, so more fine detail
 * does not invent contact surfaces or alter the sealed part hierarchy. */
function frontBank(d: Drawing, bezel: string, x: number, quality: GalleryGeometryQuality) {
  const { screens } = d.p;
  const fine = quality === "ultra";
  const detail = fine || quality === "high";
  const cx = (j: number) => x - 0.641 + (1.282 * (j + 0.5)) / screens;
  const centre: Vec3 = [x, 3.665, 9.013];
  const pitch = 0.24;
  const width = 1.12 / screens;
  const place = (j: number) =>
    panelFrame(
      [cx(j), 3.64, 8.795],
      [cx(j), 3.64 + Math.sin(pitch) * 0.05, 8.795 - Math.cos(pitch) * 0.05],
      up,
    );
  d.put(
    bezel + ".cowl",
    "bezel",
    bezel,
    centre,
    "dark",
    (m) => {
      m.box(centre, [1.394, 0.338, 0.39], pitch);
      if (!detail) return;
      for (let j = 0; j < screens; j++) {
        const f = place(j);
        // The backing is below the edges, rather than a bright slab over the instrument.
        m.box(f.at(0, 0, 0.004), [width * 0.99, 0.169, 0.032], pitch);
        for (const sign of sides) {
          m.box(f.at(0, sign * 0.079, 0.026), [width, 0.017, 0.033], pitch);
          m.box(f.at(sign * width * 0.47, 0, 0.026), [0.018, 0.153, 0.033], pitch);
        }
        if (fine)
          for (const u of sides)
            for (const v of sides) {
              const t = f.at(u * width * 0.45, v * 0.068, 0.046);
              m.tube(f.at(u * width * 0.45, v * 0.068, 0.04), t, 0.0045, 0.0042, 8);
            }
      }
    },
    1,
  );
  for (let j = 0; j < screens; j++) {
    const origin: Vec3 = [cx(j), 3.64, 8.795];
    const id = bezel + ".screen" + String(j);
    const stock = j % 2 ? "ice" : "primer";
    if (!detail) {
      d.box(id, "display", bezel, origin, [width, 0.175, 0.044], stock, 0, pitch);
      continue;
    }
    const f = place(j);
    d.put(
      id,
      "display",
      bezel,
      origin,
      stock,
      (m) => {
        const n = fine ? 11 : 6;
        f.strip(m, 0, 0.043, 0.023, width * 0.69, 0.004);
        f.strip(m, width * 0.035, -0.045, 0.023, width * 0.62, 0.0036);
        for (let k = 0; k < n; k++) {
          const fraction = (k + 0.5) / n;
          const h = 0.009 + 0.047 * (0.5 + 0.5 * Math.sin(j + k * 1.31));
          f.strip(m, width * (fraction - 0.5) * 0.68, -0.034 + h / 2, 0.023, (width * 0.39) / n, h);
        }
        if (fine)
          for (const tick of sides)
            f.strip(m, tick * width * 0.29, 0.061, 0.027, width * 0.071, 0.0045);
      },
      0,
    );
  }
}

/** @param d - Crew fit-out. Stations 1–2 face the windscreen; 3–6 sit
 * behind them at side consoles. Reserve the centre for a standing operator. */
export function cockpit(d: Drawing, quality: GalleryGeometryQuality) {
  const { p, f } = d;
  for (const k of sides) {
    const id = hand(k),
      seat = k < 0 ? "pilot" : "copilot";
    for (let i = 0; i <= p.auxiliary; i++) {
      const a = i === 0 ? seat : id + ".crew" + String(i);
      const [x, y, z] = i === 0 ? f.seat(k) : ([k * 1.062, 3.08, 7.215 - (i - 1) * 1.015] as const);
      const recline = radians(p.backrest);
      d.box(a, "seat", "bridge", [x, y - 0.085, z], [0.594, 0.17, 0.601], "seat", 1, 0, true);
      d.box(a + ".base", "pedestal", a, [x, 2.762, z], [0.442, 0.334, 0.45], "dark", 1, 0, true);
      d.box(
        a + ".back",
        "back",
        a,
        [x, y + 0.39, z - 0.32],
        [0.6, 0.933, 0.149],
        "seat",
        1,
        -recline,
        true,
      );
      d.box(
        a + ".head",
        "head",
        a,
        [x, y + 0.913, z - 0.4],
        [0.435, 0.262, 0.192],
        "seat",
        1,
        -recline,
      );
      for (const l of sides) {
        d.box(
          a + "." + hand(l),
          "rest",
          a,
          [x + l * 0.332, y + 0.129, z],
          [0.076, 0.096, 0.48],
          "dark",
          0,
        );
        d.box(
          a + "." + hand(l) + ".brace",
          "brace",
          a,
          [x + l * 0.317, y - 0.028, z - 0.13],
          [0.066, 0.307, 0.056],
          "metal",
          0,
        );
      }
      for (let j = 0; j < 4; j++)
        d.box(
          a + ".vent" + String(j),
          "vent",
          a,
          [x, y + 0.23 + 0.058 * j, z - 0.42],
          [0.34, 0.028, 0.038],
          "shadow",
          0,
          -recline,
        );
      const bezel = a + ".instrument";
      if (i) {
        d.box(
          bezel,
          "console",
          "bridge",
          [k * 1.879, 3.282, z],
          [0.526, 0.96, 1.008],
          "dark",
          1,
          0,
          true,
        );
        d.box(
          bezel + ".panel",
          "bezel",
          bezel,
          [k * 1.902, 3.96, z],
          [0.368, 0.595, 1.006],
          "shadow",
          1,
        );
        d.box(
          bezel + ".screen",
          "display",
          bezel,
          [k * 1.706, 4.001, z],
          [0.036, 0.316, 0.88],
          "ice",
          0,
        );
        for (let j = 0; j < p.screens; j++)
          d.box(
            bezel + ".key" + String(j),
            "key",
            bezel,
            [k * 1.691, 3.785, z - 0.48 + (0.96 * (j + 0.5)) / p.screens],
            [0.045, 0.064, 0.77 / p.screens],
            j % 2 ? "amber" : "red",
            0,
          );
      } else {
        // Place the top below eye level so that both seat rays hit the actual visor.
        d.box(
          bezel,
          "console",
          "bridge",
          [x, 3.164, 9.108],
          [1.295, 1.092, 0.583],
          "shadow",
          1,
          0,
          true,
        );
        frontBank(d, bezel, x, quality);
        d.rod(
          a + ".column",
          "stick",
          bezel,
          [x, 3.056, 8.856],
          [x, 3.464, 8.552],
          0.05,
          "metal",
          0,
        );
        const grip: Vec3 = [x, 3.467, 8.544];
        if (quality === "high" || quality === "ultra")
          d.put(
            a + ".grip",
            "stick",
            a + ".column",
            grip,
            "dark",
            (s) => {
              const at = (u: number): Vec3 => [x + u, grip[1], grip[2]];
              const n = quality === "ultra" ? 20 : 12;
              s.tube(at(-0.151), at(-0.125), 0.025, 0.0375, n, true);
              s.tube(at(-0.125), at(0.125), 0.0375, 0.0375, n, false);
              s.tube(at(0.125), at(0.151), 0.0375, 0.025, n, true);
              for (const side of sides)
                for (let j = 0; j < (quality === "ultra" ? 6 : 3); j++) {
                  const u = side * (0.064 + j * 0.011);
                  s.tube(at(u - 0.0025), at(u + 0.0025), 0.038, 0.038, n, false);
                }
            },
            0,
          );
        else d.box(a + ".grip", "stick", a + ".column", grip, [0.302, 0.096, 0.077], "dark", 0);
      }
    }
    d.box(
      id + ".side",
      "console",
      "bridge",
      [k * 1.904, 3.31, 8.36],
      [0.54, 0.96, 1.8],
      "shadow",
      1,
    );
    d.box(id + ".guide", "light", "bow", [k * 1.54, 5.054, 6.12], [0.162, 0.094, 2.13], "ice", 1);
  }
  d.box(
    "centre",
    "console",
    "bridge",
    [0, 3.062, 8.815],
    [0.498, 0.924, 1.114],
    "dark",
    1,
    0,
    true,
  );
  for (const k of sides)
    for (let i = 0; i < 6; i++)
      d.box(
        hand(k) + ".button" + String(i),
        "key",
        "centre",
        [k * 0.115, 3.545, 8.365 + i * 0.17],
        [0.107, 0.042, 0.082],
        i % 3 === 0 ? "red" : i % 3 === 1 ? "ice" : "amber",
        0,
      );
}
