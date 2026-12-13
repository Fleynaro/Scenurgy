import type { Vec3 } from "@scenurgy/contracts";
import {
  type Drawing,
  sides,
  hand,
  floor,
  sill,
  lintel,
  deck,
  bore,
  well,
  opening,
  add,
  across,
  up,
  front,
  mul,
} from "./surfaces";

/** @param d - Common assembly. The ramp is a permanent installation in the
 * skirt. Two telescoping leaves per jamb move in separate pockets; at 100%
 * neither optical nor collision geometry crosses the clear aperture. */
export function boarding(d: Drawing) {
  const { p, f } = d,
    r = p.width / 2,
    h = lintel - floor;
  const support: Vec3 = [0, floor, sill];
  d.put("ramp", "ramp", "body", support, "dark", (s) => {
    // The bottom of the slab feathers to the landing plane over its last
    // 12 cm. A normal box would put its bottom corners below the deck.
    const a = f.ramp(-r, 0),
      b = f.ramp(r, 0),
      c = f.ramp(r, 1),
      e = f.ramp(-r, 1);
    const u = add(a, [0, -0.12, 0]),
      v = add(b, [0, -0.12, 0]),
      w = add(c, [0, 0, -0.44]),
      x = add(e, [0, 0, -0.44]);
    s.sheet(up, a, b, c, e);
    s.sheet(mul(up, -1), u, v, w, x);
    s.sheet([-1, 0, 0], a, e, x, u);
    s.sheet(across, b, c, w, v);
    s.sheet(mul(front, -1), a, b, v, u);
    s.sheet(mul(up, -1), w, c, e, x);
  });
  // A slim contact slab ends before the last 12 mm of rise. Its top face
  // is the same plane as the visible ramp. Small anti-slip strips are not stairs.
  d.solid("ramp", f.ramp(0, 0.492, -0.01), [p.width, 0.02, f.length * 0.984], f.angle);
  d.box(
    "ramp.sill",
    "step",
    "ramp",
    [0, floor - 0.07, sill - 0.15],
    [p.width, 0.14, 0.3],
    "metal",
    2,
    0,
    true,
  );
  d.box("ramp.under", "jamb", "ramp", [0, 0.85, sill - 0.175], [2 * r + 0.3, 1.09, 0.35], "dark");
  d.box(
    "ramp.brow",
    "jamb",
    "ramp",
    [0, lintel + 0.12, sill - 0.14],
    [4.26, 0.24, 0.32],
    "dark",
    2,
    0,
    true,
  );
  d.box(
    "ramp.light",
    "railLight",
    "ramp.brow",
    [0, lintel + 0.068, sill + 0.028],
    [p.width - 0.15, 0.085, 0.031],
    "ice",
    1,
  );
  if (!p.interior)
    d.box(
      "ramp.back",
      "panel",
      "ramp",
      [0, floor + h / 2, sill - 0.38],
      [4.12, h, 0.11],
      "shadow",
      2,
      0,
      true,
    );
  for (const side of sides) {
    const name = hand(side) + ".entry";
    d.box(
      name,
      "jamb",
      "ramp",
      [(side * (r + 2.12)) / 2, floor + h / 2, sill - 0.156],
      [2.12 - r, h, 0.284],
      "sand",
      2,
      0,
      true,
    );
    d.box(
      name + ".guide",
      "rail",
      name,
      [side * (r + 0.068), floor + h / 2, sill + 0.03],
      [0.136, h, 0.16],
      "dark",
    );
    d.box(
      name + ".marker",
      "light",
      name,
      [side * (r + 0.066), floor + 1.72, sill + 0.119],
      [0.054, 0.44, 0.035],
      "amber",
      1,
    );
    d.box(
      name + ".rail",
      "rail",
      name,
      f.ramp(side * (r + 0.069), 0.498, 0.061),
      [0.138, 0.124, f.length * 0.99],
      "metal",
      2,
      f.angle,
      true,
    );
    if (p.rails)
      for (let i = 0; i < 7; i++)
        d.box(
          name + ".lamp" + String(i),
          "light",
          name,
          f.ramp(side * (r + 0.07), 0.093 + i * 0.132, 0.129),
          [0.061, 0.014, 0.23],
          "amber",
          1,
          f.angle,
        );
    // Each pair stows in the same half-leaf width at a different depth.
    // This avoids protruding beyond the skin even with the widest entrance.
    for (const i of [0, 1]) {
      const x = side * (r / 4 + (r / 2) * i + ((r - (r * i) / 2) * p.door) / 100),
        z = sill - 0.063 - 0.098 * i;
      const leaf = name + ".leaf" + String(i);
      d.box(leaf, "hatch", name, [x, floor + h / 2, z], [r / 2, h, 0.074], "dark", 2, 0, true);
      for (const j of [0, 1, 2])
        d.box(
          leaf + ".panel" + String(j),
          "panel",
          leaf,
          [x, floor + 0.451 + j * 0.85, z + 0.043],
          [r / 2 - 0.092, 0.73, 0.024],
          "sand",
          1,
        );
    }
  }
  for (let i = 1; i <= p.treads; i++)
    d.box(
      "ramp.rib" + String(i),
      "step",
      "ramp",
      f.ramp(0, i / (p.treads + 1), 0.007),
      [p.width - 0.12, 0.014, 0.052],
      "sand",
      1,
      f.angle,
    );
}

/** @param d - Fitted ship. The 4 m hold occupies the rectangular prism
 * inscribed in the flared lower body. The last 2.3 m are reserved for the
 * ladder. Side runs are outside the central access strip, even fully loaded. */
export function accommodation(d: Drawing) {
  // Deck and coaming share the ramp's exact finished height.
  d.put(
    "hold",
    "floor",
    "body",
    [0, floor, 0],
    "dark",
    (s) => {
      s.box([0, floor - 0.07, -0.38], [4.23, 0.14, 8.86]);
    },
    1,
  );
  d.solid("hold", [0, floor - 0.07, -0.38], [4.23, 0.14, 8.86]);
  d.box("hold.aft", "wall", "hold", [0, 2.74, -4.81], [4.18, 2.84, 0.16], "sand", 1, 0, true);
  // A bolted grating has longitudinal bars and transverse frame stock. The
  // shallow metal ribs do not replace the opaque pressure deck underneath.
  for (let i = 0; i < 25; i++) {
    const x = (i - 12) * 0.14;
    d.box(
      "hold.bar" + String(i),
      "grille",
      "hold",
      [x, floor + 0.007, -0.37],
      [0.061, 0.014, 8.67],
      "metal",
      0,
    );
  }
  for (let i = 0; i < 7; i++)
    d.box(
      "hold.threshold" + String(i),
      "step",
      "hold",
      [0, floor + 0.016, -4.16 + i * 1.23],
      [3.91, 0.02, 0.105],
      "sand",
      1,
    );
  for (const side of sides) {
    const id = "hold." + hand(side);
    d.box(
      id,
      "wall",
      "hold",
      [side * 2.048, 2.75, -0.325],
      [0.128, 2.71, 8.97],
      "sand",
      1,
      0,
      true,
    );
    d.box(
      id + ".toe",
      "rail",
      id,
      [side * 1.91, floor + 0.101, -0.33],
      [0.166, 0.19, 8.89],
      "dark",
      1,
    );
    d.box(
      id + ".line",
      "trim",
      id,
      [side * 1.027, floor + 0.026, 0.682],
      [0.045, 0.018, 6.67],
      "gold",
      1,
    );
    // The top corners contain the duct runs. Elbows are clear of the well.
    for (const j of [0, 1]) {
      const x = side * (1.45 + j * 0.29);
      d.rod(
        id + ".pipe" + String(j),
        "pipe",
        id,
        [x, 3.715, -4.7],
        [x, 3.715, 4.15],
        0.124,
        j ? "metal" : "dark",
        1,
      );
    }
    for (let i = 0; i < 5; i++) {
      const z = -4.52 + i * 1.98,
        n = id + ".brace" + String(i);
      d.box(n, "rib", id, [side * 1.87, 2.69, z], [0.26, 2.52, 0.17], "dark", 1);
      d.box(n + ".beam", "brace", n, [side * 1.53, 3.786, z], [0.93, 0.415, 0.183], "metal", 1);
      d.box(n + ".lamp", "light", n, [side * 1.715, 3.36, z], [0.053, 0.286, 0.127], "ice", 1);
    }
    // A rolled corner connects each trunk to its ceiling carrier. Space
    // for the return is taken out of the service run, not the centre aisle.
    for (let i = 0; i < 4; i++) {
      const z = -3.82 + i * 1.997,
        n = id + ".arch" + String(i);
      d.put(
        n,
        "brace",
        id,
        [side * 1.376, 3.468, z],
        "sand",
        (s) => {
          const n = s.n(9, 5, 3);
          const edge = (j: number, r: number, dz: number): Vec3 => [
            side * (0.836 + r * Math.cos((j * Math.PI) / (2 * n))),
            2.928 + r * Math.sin((j * Math.PI) / (2 * n)),
            z + dz,
          ];
          for (let j = 0; j < n; j++) {
            for (const sign of sides)
              s.sheet(
                [0, 0, sign],
                edge(j, 0.714, sign * 0.091),
                edge(j, 0.853, sign * 0.091),
                edge(j + 1, 0.853, sign * 0.091),
                edge(j + 1, 0.714, sign * 0.091),
              );
            for (const r of [0.714, 0.853])
              s.sheet(
                mul([side, 1, 0], r === 0.714 ? -1 : 1),
                edge(j, r, -0.091),
                edge(j, r, 0.091),
                edge(j + 1, r, 0.091),
                edge(j + 1, r, -0.091),
              );
          }
        },
        1,
      );
      d.box(n + ".shoe", "flange", n, [side * 1.72, 2.932, z], [0.423, 0.21, 0.243], "dark", 1);
      d.box(n + ".strap", "flange", n, [side * 0.806, 3.852, z], [0.214, 0.363, 0.312], "metal", 1);
      d.box(
        n + ".signal",
        "light",
        n,
        [side * 0.804, 3.657, z],
        [0.134, 0.038, 0.209],
        i % 2 ? "amber" : "ice",
        1,
      );
    }
    // Splayed bulkhead bordering the receiving bay. This opening is high
    // enough for a standing adult and wider than the lowered ramp.
    d.box(
      id + ".return",
      "jamb",
      id,
      [side * 1.56, 2.7, 2.77],
      [0.55, 2.58, 0.27],
      "dark",
      1,
      0,
      true,
    );
    d.box(id + ".cheek", "trim", id, [side * 1.319, 2.7, 2.77], [0.1, 2.56, 0.313], "metal", 1);
    for (let i = 0; i < 3; i++)
      d.box(
        id + ".warning" + String(i),
        "light",
        id,
        [side * 1.248, 2.16 + i * 0.29, 2.76],
        [0.05, 0.11, 0.18],
        "red",
        0,
      );
  }
  d.box("hold.over", "jamb", "hold", [0, 3.805, 2.77], [3.37, 0.406, 0.29], "sand", 1, 0, true);
  d.box("hold.strip", "railLight", "hold.over", [0, 3.588, 2.77], [1.26, 0.04, 0.09], "ice", 1);
  for (let i = 0; i < 4; i++)
    d.box(
      "hold.light" + String(i),
      "railLight",
      "hold",
      [0, 3.99, -1.76 + 1.61 * i],
      [0.136, 0.065, 1.17],
      "ice",
      1,
    );
  // Shallow backing panel and conduit returns leave the handhold volume
  // between the ladder rails completely free.
  for (const side of sides) {
    const x = side * 1.171,
      b = "aft." + hand(side);
    d.box(b, "panel", "hold.aft", [x, 2.73, -4.654], [0.84, 2.214, 0.139], "dark", 1);
    for (let i = 0; i < 4; i++) {
      const j = b + ".module" + String(i);
      d.box(j, "panel", b, [x, 1.893 + i * 0.521, -4.552], [0.712, 0.435, 0.102], "sand", 1);
      d.box(
        j + ".slot",
        "vent",
        j,
        [x, 1.845 + i * 0.521, -4.487],
        [0.51, 0.078, 0.044],
        "shadow",
        0,
      );
      d.box(
        j + ".led",
        "light",
        j,
        [x - side * 0.217, 1.982 + i * 0.521, -4.487],
        [0.115, 0.042, 0.048],
        i === 2 ? "red" : "amber",
        0,
      );
    }
  }
  service(d);
  transfer(d);
}

/** @param d - Fitted ship. A maintenance counter with tool drawers and a
 * recessed circular junction opposes the tied-down freight. Both can vary
 * independently; the berth centres never migrate into the ladder landing. */
function service(d: Drawing) {
  const { p } = d;
  d.box("workshop", "bench", "hold", [-1.62, 1.86, 0.12], [0.636, 0.86, 4.83], "dark", 1, 0, true);
  d.box("workshop.lip", "trim", "workshop", [-1.61, 2.336, 0.12], [0.756, 0.112, 4.92], "metal", 1);
  const pitch = 4.65 / p.lockers;
  for (let i = 0; i < p.lockers; i++) {
    const z = -2.21 + (i + 0.5) * pitch,
      k = "workshop.unit" + String(i);
    d.box(
      k,
      "locker",
      "workshop",
      [-1.709, 2.935, z],
      [0.405, 0.92, pitch - 0.082],
      "sand",
      1,
      0,
      true,
    );
    d.box(k + ".case", "panel", k, [-1.493, 2.935, z], [0.04, 0.715, pitch - 0.179], "dark", 1);
    d.box(k + ".face", "panel", k, [-1.458, 2.926, z], [0.054, 0.571, pitch - 0.279], "sage", 1);
    d.box(k + ".latch", "pull", k, [-1.412, 2.709, z], [0.066, 0.056, 0.223], "gold", 0);
    for (let j = 0; j < 3; j++) {
      const name = k + ".drawer" + String(j),
        y = 1.62 + j * 0.249;
      d.box(name, "drawer", "workshop", [-1.289, y, z], [0.09, 0.205, pitch - 0.095], "sand", 1);
      d.box(name + ".latch", "pull", name, [-1.23, y, z], [0.054, 0.06, 0.213], "shadow", 0);
    }
  }
  d.rod("service", "drum", "hold", [-2.01, 2.59, -3.46], [-1.59, 2.59, -3.46], 0.861, "dark", 1);
  d.rod(
    "service.ring",
    "rim",
    "service",
    [-1.6, 2.59, -3.46],
    [-1.53, 2.59, -3.46],
    0.716,
    "metal",
    1,
  );
  d.rod(
    "service.cover",
    "panel",
    "service",
    [-1.56, 2.59, -3.46],
    [-1.47, 2.59, -3.46],
    0.599,
    "scarlet",
    1,
  );
  d.box("service.bar", "pull", "service", [-1.414, 2.59, -3.46], [0.14, 0.18, 1.04], "dark", 1);
  for (let i = 0; i < p.cargo; i++) {
    const z = 1.71 - i * 1.53,
      id = "cargo" + String(i);
    d.box(
      id,
      "crate",
      "hold",
      [1.47, 2.04, z],
      [0.84, 1.1, 1.381],
      i % 2 ? "sage" : "scarlet",
      1,
      0,
      true,
    );
    d.box(id + ".cap", "panel", id, [1.47, 2.65, z], [0.895, 0.137, 1.42], "sand", 1);
    d.box(id + ".face", "panel", id, [1.026, 2.04, z], [0.065, 0.84, 0.95], "dark", 1);
    d.box(id + ".pull", "pull", id, [0.965, 2.249, z], [0.073, 0.08, 0.39], "metal", 0);
    for (const side of sides) {
      const n = id + "." + hand(side);
      d.box(n, "tie", id, [1.451, 2.714, z + side * 0.47], [0.957, 0.067, 0.086], "gold", 1);
      d.box(
        n + ".leg",
        "tie",
        n,
        [1.008, 2.083, z + side * 0.47],
        [0.087, 1.319, 0.086],
        "gold",
        1,
      );
    }
  }
}
/** @param d - Fitted ship. A 2 m circular trunk interrupts the upper deck,
 * with a shared centre for the coaming, hole, ladder and transfer ports.
 * The four contact returns leave an inscribed square opening: intentionally
 * conservative near the corners, never a plate crossing the shaft. */
function transfer(d: Drawing) {
  const { p } = d,
    h = 1.15,
    u = deck - 0.07,
    centre: Vec3 = [0, u, well];
  d.put(
    "transfer",
    "socket",
    "hold",
    centre,
    "metal",
    (s) => {
      opening(s, centre, bore, h, 0.14);
    },
    1,
  );
  d.put(
    "transfer.rim",
    "rim",
    "transfer",
    [0, deck, well],
    "gold",
    (s) => {
      for (const side of sides)
        s.ring([0, u + side * 0.074, well], across, mul(front, -side), 1.11, bore, s.n(40, 24, 16));
    },
    1,
  );
  const a = 0.695;
  for (const side of sides) {
    const name = "transfer." + hand(side);
    d.box(
      name,
      "floor",
      "transfer",
      [(side * (2.1 + h)) / 2, u, well],
      [2.1 - h, 0.14, 2 * h],
      "dark",
      1,
      0,
      true,
    );
    d.solid("transfer", [(side * (a + h)) / 2, u, well], [h - a, 0.14, 2 * h], 0, hand(side));
    d.solid(
      "transfer",
      [0, u, well + (side * (a + h)) / 2],
      [2 * a, 0.14, h - a],
      0,
      hand(side) + ".lip",
    );
  }
  d.box("transfer.aft", "floor", "transfer", [0, u, -4.7], [4.18, 0.14, 0.14], "dark", 1, 0, true);
  d.box(
    "transfer.deck",
    "floor",
    "transfer",
    [0, u, (well + h + sill) / 2],
    [4.18, 0.14, sill - well - h],
    "dark",
    1,
    0,
    true,
  );
  const height = deck - floor;
  d.put(
    "ladder",
    "ladder",
    "hold",
    [0, floor, well],
    "gold",
    (s) => {
      for (const side of sides)
        s.box([(side * p.ladderWidth) / 2, floor + height / 2, well - 0.61], [0.083, height, 0.1]);
    },
    1,
  );
  for (let i = 0; i < 10; i++) {
    const y = deck - 0.071 - i * 0.274;
    d.rod(
      "ladder.rung" + String(i),
      "rung",
      "ladder",
      [-p.ladderWidth / 2, y, well - 0.61],
      [p.ladderWidth / 2, y, well - 0.61],
      0.039,
      "gold",
      1,
    );
  }
  d.solid("ladder", [0, floor + height / 2, well - 0.61], [p.ladderWidth + 0.083, height, 0.1]);
  for (const side of sides) {
    const x = side * 0.589,
      id = "ladder." + hand(side);
    d.rod(
      id,
      "rail",
      "ladder",
      [x, deck - 0.29, well - 0.655],
      [x, deck + 0.915, well - 0.655],
      0.058,
      "gold",
      1,
    );
    d.rod(
      id + ".grip",
      "rail",
      id,
      [x, deck + 0.915, well - 0.655],
      [x, deck + 0.915, well - 0.218],
      0.058,
      "gold",
      1,
    );
  }
}
