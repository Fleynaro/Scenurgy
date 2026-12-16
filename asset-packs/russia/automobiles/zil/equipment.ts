import { body, type Truck, type V } from "@scenurgy/vehicles-pack/trucks/coachbuilder";
import { type Plan, sides } from "./plan";
import { press, turns } from "./press";

/** Keep the ZIL steel tipper, plank gate and canvas bows on one subframe.
 * @param t - The regional declarations share standard damage vocabulary.
 * @param a - Locked bed, not the front truck's overall bounding box. */
function cargo(t: Truck, a: Plan) {
  const { d, p, deck } = a,
    L = d.bodyLength,
    W = d.bodyWidth,
    F = d.bodyFront,
    R = -d.length,
    Z = F - L / 2;
  const dump = p.bodyKind === "dump",
    covered = p.bodyKind === "tarp",
    steel = p.steel || dump;
  const y = a.cargoFloor,
    H = p.height,
    K = y + H;
  const material = steel ? "body" : "wood";
  t.add("body.floor", "Deck", [0, y, Z], ["body", "frame", material], (m) => {
    m.box("body", [0, y - 0.037, Z], [W, 0.072, L]);
    for (const k of [-1, 1])
      m.box("frame", [k * d.width * 0.15, y - 0.102, Z], [0.093, 0.072, L - 0.044]);
    if (!m.level)
      for (let i = 0; i < 12; i++)
        m.box(material, [((i - 5.5) * W) / 12, y, Z], [W / 12 - 0.004, 0.009, L - 0.008]);
  });
  for (const { s, name } of sides) {
    const id = "body.side" + name,
      x = s * (W / 2 - 0.037);
    const n = steel ? 1 : p.boards;
    t.add(id, "Board", [x, y + H / 2, Z], [material], (m) => {
      const rows = m.level === 2 ? 1 : n;
      for (let j = 0; j < rows; j++)
        m.box(material, [x, y + (H * (j + 0.5)) / rows, Z], [0.064, H / rows - 0.005, L - 0.095]);
    });
    t.box(id + ".top", "Rail", "body", [x, K - 0.007, Z], [0.105, 0.047, L]);
    for (let i = 0; i < p.ribs; i++) {
      const z = F - 0.088 - (i * (L - 0.176)) / (p.ribs - 1);
      t.add(
        id + ".rib" + String(i),
        "Rib",
        [x, y + H / 2, z],
        [dump ? "body" : "gear", "steel"],
        (m) => {
          m.box(
            dump ? "body" : "gear",
            [x + s * 0.039, y + H / 2, z],
            [dump ? 0.073 : 0.037, H, dump ? 0.112 : 0.056],
          );
          if (!m.level)
            for (let j = 0; j < p.boards; j++) {
              const yy = y + (H * (j + 0.5)) / p.boards;
              m.rod(
                "steel",
                [x + s * 0.047, yy, z],
                [x + s * (dump ? 0.079 : 0.061), yy, z],
                0.011,
                6,
              );
            }
        },
        1,
      );
    }
  }
  for (const { s } of sides) {
    const id = s > 0 ? "body.front" : "body.gate",
      z = s > 0 ? F - 0.023 : R + 0.023;
    t.add(id, s > 0 ? "Headboard" : "Tailgate", [0, y, z], [material, "body", "gear"], (m) => {
      const n = steel || m.level === 2 ? 1 : p.boards;
      for (let i = 0; i < n; i++)
        m.box(material, [0, y + (H * (i + 0.5)) / n, z], [W - 0.017, H / n - 0.003, 0.044]);
      for (let i = 0; i < 4; i++)
        m.box(
          dump ? "body" : "gear",
          [((i - 1.5) * (W - 0.24)) / 3, y + H / 2, z + s * 0.031],
          [0.058, H, 0.029],
        );
      m.box("body", [0, K, z], [W, 0.052, 0.082]);
    });
  }
  if (dump) {
    // Pressed front headboard protects the cab. The canopy does not
    // attach to the roof and therefore lifts with a raised tipper.
    const ridge = Math.max(a.roof + 0.034, K + 0.162);
    const h = ridge - K;
    t.add("body.front.lip", "Rail", [0, K, F - 0.053], ["body"], (m) => {
      m.box("body", [0, K + h / 2, F - 0.045], [W, 0.014 + h, 0.042]);
      m.box("body", [0, ridge, F + 0.106], [W, 0.041, 0.351]);
      m.box("body", [0, ridge - 0.025, F + 0.275], [W, 0.077, 0.025]);
      for (const sign of [-1, 1]) {
        const X = (W / 2 - 0.017) * sign;
        m.beam("body", [X, K, F - 0.04], [X, ridge, F + 0.246], 0.033, 0.063);
      }
      if (m.level !== 2)
        for (let j = -3; j <= 3; j++)
          press(
            m,
            "body",
            [j * W * 0.128, K + h / 2, F - 0.019],
            [W * 0.076, h * 0.837, 0.055],
            0.028,
            2,
            0.023,
          );
    });
    // Stanchions stay on the chassis, the bed rotates around this pin.
    t.add("chassis.pivot", "Pivot", [0, deck + 0.053, R + 0.09], ["gear"], (m) => {
      m.rod(
        "gear",
        [-0.613, deck + 0.053, R + 0.09],
        [0.613, deck + 0.053, R + 0.09],
        0.051,
        turns(m),
      );
    });
  }
  if (covered) {
    const h = d.bodyHeight - p.height - 0.142;
    const section = (q: number, z: number): V => [
      0.498 * W * Math.cos(q),
      K + 0.67 * h + 0.33 * h * Math.sin(q),
      z,
    ];
    t.add("body.canopy", "Canopy", [0, K, Z], ["canvas", "strap"], (m) => {
      const n = turns(m) / 2;
      const end = (q: number, z: number): V => [section(q, z)[0], K, z];
      for (const q of [0, Math.PI])
        m.face("canvas", [Math.cos(q), 0, 0], end(q, F), end(q, R), section(q, R), section(q, F));
      for (let j = 0; j < n; j++) {
        const u = (j * Math.PI) / n,
          v = ((j + 1) * Math.PI) / n;
        m.face(
          "canvas",
          [Math.cos(u), Math.sin(u), 0],
          section(u, R),
          section(u, F),
          section(v, F),
          section(v, R),
        );
        for (const z of [F, R])
          m.face(
            "canvas",
            [0, 0, z === R ? -1 : 1],
            section(u, z),
            section(v, z),
            end(v, z),
            end(u, z),
          );
      }
      if (!m.level)
        for (let i = 0; i < p.ribs; i++) {
          const z = F - 0.088 - (i * (L - 0.176)) / (p.ribs - 1);
          for (const q of [0, Math.PI]) m.beam("strap", end(q, z), section(q, z), 0.031, 0.013);
          for (let j = 0; j < n; j++)
            m.rod(
              "strap",
              section((j * Math.PI) / n, z),
              section(((j + 1) * Math.PI) / n, z),
              0.009,
              5,
              false,
            );
        }
    });
  }
}

/** @param t - Appliance coachwork. @param a - Resolved cab/axle room.
 * Locker doors are thin top-hung metal, not drawn on solid outer walls.
 * The tank and recessed hose reels stay fixed behind them. */
function fire(t: Truck, a: Plan) {
  const { d, p, deck } = a,
    L = d.bodyLength,
    W = d.bodyWidth,
    F = d.bodyFront,
    R = -d.length,
    Z = F - L / 2;
  const H = 1.367,
    y = deck + 0.067,
    roof = y + H;
  t.box("body.floor", "Deck", "gear", [0, y - 0.034, Z], [W, 0.068, L]);
  t.add("body.tank", "Tank", [0, y + H / 2, Z], ["body"], (m) => {
    press(m, "body", [0, y + H / 2, Z], [W - 0.65, H, L - 0.193], 0.145);
  });
  t.box("body.roof", "Panel", "body", [0, roof, Z], [W, 0.085, L]);
  t.box("body.front", "Panel", "body", [0, y + H / 2, F - 0.04], [W, H, 0.08]);
  t.box("body.rear", "Panel", "body", [0, y + H / 2, R + 0.04], [W, H, 0.08]);
  const gap = (L - 0.155) / p.lockers;
  for (const { s, name } of sides) {
    const id = "body.side" + name,
      x = s * (W / 2 - 0.036);
    t.box(id, "Locker", "body", [x, y + 0.106, Z], [0.079, 0.218, L - 0.119]);
    t.box(id + ".top", "Rail", "body", [x, roof - 0.116, Z], [0.081, 0.2, L - 0.121]);
    for (let i = 0; i < p.lockers; i++) {
      const z = F - 0.077 - gap * (i + 0.5);
      const lid = id + ".lid" + String(i);
      t.add(lid, "LockerDoor", [x, roof - 0.217, z], ["body", "chrome", "white", "rubber"], (m) => {
        press(m, "rubber", [x, y + 0.683, z], [0.061, 0.946, gap - 0.002], 0.031, 0);
        press(m, "body", [x + s * 0.029, y + 0.683, z], [0.019, 0.923, gap - 0.021], 0.029, 0);
        m.box("white", [x + s * 0.039, y + 0.452, z], [0.011, 0.161, gap - 0.022]);
        m.box("chrome", [x + s * 0.05, y + 0.31, z], [0.049, 0.04, 0.156]);
      });
      t.add(
        id + ".roll" + String(i),
        "Reel",
        [x - s * 0.166, y + 0.611, z],
        ["canvas", "chrome"],
        (m) => {
          const r = Math.min(0.33, gap * 0.425);
          m.rod(
            "canvas",
            [x - s * 0.288, y + 0.612, z],
            [x - s * 0.101, y + 0.612, z],
            r,
            turns(m),
            true,
            true,
          );
          m.rod(
            "chrome",
            [x - s * 0.106, y + 0.612, z],
            [x - s * 0.067, y + 0.612, z],
            r * 0.266,
            turns(m),
          );
        },
        1,
      );
    }
  }
  t.add(
    "body.rear.pump",
    "Pump",
    [0, y + 0.483, R],
    ["gear", "chrome", "black", "white"],
    (m) => {
      press(m, "gear", [0, y + 0.493, R - 0.037], [1.18, 0.79, 0.081], 0.076);
      for (let i = -1; i <= 1; i++) {
        const x = i * 0.371;
        m.rod("chrome", [x, y + 0.377, R - 0.066], [x, y + 0.377, R - 0.163], 0.112, turns(m));
        m.rod("black", [x, y + 0.377, R - 0.156], [x, y + 0.377, R - 0.183], 0.086, turns(m));
        m.rod("white", [x, y + 0.679, R - 0.066], [x, y + 0.679, R - 0.091], 0.078, turns(m));
      }
    },
    1,
  );
  t.add(
    "body.rear.steps",
    "Ladder",
    [W * 0.366, deck, R],
    ["steel"],
    (m) => {
      for (const k of [0.295, 0.438])
        m.rod("steel", [k * W, deck - 0.284, R - 0.09], [k * W, roof + 0.043, R - 0.09], 0.024);
      for (let i = 0; i < 7; i++)
        m.rod(
          "steel",
          [0.295 * W, deck - 0.243 + i * 0.272, R - 0.09],
          [0.438 * W, deck - 0.243 + i * 0.272, R - 0.09],
          0.021,
        );
    },
    1,
  );
  const Y = Math.max(a.roof, roof) + 0.132;
  if (p.ladder)
    t.add("body.ladder", "Ladder", [0, Y, Z], ["gear", "steel", "white"], (m) => {
      const start = a.cowl - 0.192;
      for (const i of [-1, 1]) {
        m.box("gear", [0, Y - 0.063, Z + i * (L / 2 - 0.194)], [0.664, 0.113, 0.086]);
        m.box(
          "gear",
          [0, (roof + Y - 0.069) / 2, Z + i * (L / 2 - 0.194)],
          [0.17, Y - 0.069 - roof, 0.137],
        );
        m.box("white", [i * 0.266, Y, (R + start) / 2], [0.039, 0.084, start - R]);
      }
      const n = Math.ceil((start - R) / 0.248);
      for (let i = 0; i < n; i++)
        m.rod(
          "steel",
          [-0.26, Y, R + ((i + 0.5) * (start - R)) / n],
          [0.26, Y, R + ((i + 0.5) * (start - R)) / n],
          0.015,
          8,
        );
    });
  for (let i = 0; i < p.hoses; i++) {
    const x = (i % 2 ? 1 : -1) * (0.444 + 0.233 * Math.floor(i / 2));
    t.add("body.hose" + String(i), "Pipe", [x, roof + 0.151, Z], ["gear", "steel"], (m) => {
      m.rod(
        "gear",
        [x, roof + 0.149, F + 0.028],
        [x, roof + 0.149, R],
        0.098,
        turns(m),
        true,
        true,
      );
      for (const z of [R + 0.157, F - 0.157])
        m.box("steel", [x, roof + 0.11, z], [0.102, 0.206, 0.047]);
    });
  }
}

/** @param t - Standard or recipe-specific carrier. @param a - Frame.
 * Avoid separate tanker/van factories; keep their existing native stock. */
export function equipment(t: Truck, a: Plan) {
  const { p, d, deck } = a;
  if (p.bodyKind === "none") return;
  if (p.spare)
    t.add(
      "chassis.spare",
      "SpareWheel",
      [0, deck + p.radius, d.bodyFront + 0.069 + p.tyreWidth / 2],
      ["tyre", "rim", "gear"],
      (m) => {
        const z = d.bodyFront + 0.051,
          Y = deck + p.radius;
        m.rod("tyre", [0, Y, z], [0, Y, z + p.tyreWidth], p.radius, turns(m), true, true);
        m.rod(
          "rim",
          [0, Y, z - 0.017],
          [0, Y, z + p.tyreWidth + 0.018],
          p.radius * 0.564,
          turns(m),
        );
        m.box("gear", [0, Y, z + p.tyreWidth + 0.043], [0.094, p.radius * 2, 0.045]);
      },
    );
  if (!["fire", "dump", "tarp", "dropside"].includes(p.bodyKind)) {
    body(t);
    return;
  }
  t.add("body", "Body", [0, d.deck, d.bodyFront - d.bodyLength / 2], [], () => {}, -1);
  if (p.bodyKind === "fire") fire(t, a);
  else cargo(t, a);
}
