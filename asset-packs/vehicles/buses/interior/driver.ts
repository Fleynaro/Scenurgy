import type { Deck } from "../layout";
import type { Bus, V } from "../mesh";
import { driverSide, wall } from "./plan";
import { chair } from "./seats";

/** @param b - Active section.
 * @param id - Driver ensemble address on the bottom deck.
 * @param deck - Ground floor levels.
 * @returns Nothing. All fittings lie in the first 1.25 m of one bank.
 * Mirror transverse offsets around the centreline to change driving side
 * without reflecting the speedometer needles or turning a normal inward. */
export function cockpit(b: Bus, id: string, deck: Deck): void {
  const { p, d } = b,
    sign = driverSide(b),
    y = deck.floor,
    front = d.front;
  const width = Math.min(0.92, wall(b) - 0.035),
    x = sign * (wall(b) - width / 2);
  /** @param across - Metres from wheel axis toward the aisle.
   * @param h - Height above the floor. @param aft - Setback from front.
   * @returns Point in section coordinates. */
  const q = (across: number, h: number, aft: number): V => [x - sign * across, y + h, front - aft];
  b.add(id, "DriverStation", q(0, 0, 0), [], () => {}, -1);
  chair(b, {
    id: id + ".seat",
    at: q(0, 0, 0.872),
    width: 0.49,
    run: 0.606,
    facing: [0, 1],
    row: 0,
    driver: true,
  });
  const dash = id + ".dash",
    h = 0.8;
  b.box(dash, "Dashboard", "dash", q(0, h / 2, 0.139), [width, h, 0.278]);
  b.proxy(dash, q(0, h / 2, 0.139), [width, h, 0.278]);
  const cluster = dash + ".panel";
  b.box(cluster, "InstrumentPanel", "black", q(0, h + 0.043, 0.215), [0.485, 0.184, 0.16], 1);
  if (p.dashboard === "digital") {
    const panel = q(0, h + 0.043, 0.298);
    b.add(
      cluster + ".screen",
      "Display",
      panel,
      ["display", "ink"],
      (m) => {
        m.box("display", panel, [0.431, 0.14, 0.012]);
        for (let i = 0; i < 9; i++) {
          // Descending bars use one continuous graphic surface owner.
          const bar = 0.018 + (8 - i) * 0.009;
          m.box("ink", q((i - 4) * 0.041, h + bar / 2, 0.305), [0.022, bar, 0.003]);
        }
      },
      0,
    );
  } else if (p.dashboard === "analogue") {
    for (const i of [-1, 0, 1]) {
      const r = i ? 0.044 : 0.068;
      const centre = q(0.138 * i, h + 0.04, 0.296);
      b.add(
        cluster + ".dial" + String(i + 1),
        "Gauge",
        centre,
        ["chrome", "display", "trim", "red"],
        (m) => {
          m.rod("chrome", centre, q(0.138 * i, h + 0.04, 0.304), r, 16);
          m.rod("display", centre, q(0.138 * i, h + 0.04, 0.306), r * 0.88, 16);
          for (let j = 0; j < 9; j++) {
            const a = Math.PI * (j / 6 - 1 / 6);
            m.box(
              "trim",
              q(i * 0.138 + r * 0.74 * Math.cos(a), h + 0.04 + r * 0.74 * Math.sin(a), 0.307),
              [0.004, 0.004, 0.004],
            );
          }
          m.beam(
            "red",
            q(i * 0.138, h + 0.04, 0.309),
            q(i * (0.138 + r * 0.47), h + 0.04 + r * 0.4, 0.309),
            0.003,
            0.003,
          );
        },
        0,
      );
    }
  }
  for (let i = 0; i < 4; i++)
    b.box(
      dash + ".key" + String(i),
      "Switch",
      i ? "black" : "red",
      q(0.272, h - 0.03 * i - 0.04, 0.283),
      [0.053, 0.022, 0.014],
      0,
    );
  for (const i of [-1, 1]) {
    const at = q(i * 0.076, 0.097, 0.372);
    b.add(
      dash + (i < 0 ? ".brake" : ".throttle"),
      "Pedal",
      at,
      ["rubber", "steel"],
      (m) => {
        m.beam("steel", q(i * 0.076, 0.22, 0.267), at, 0.018, 0.021);
        m.box("rubber", at, [0.067, 0.078, 0.027]);
      },
      0,
    );
  }
  // A circle in the plane spanned by +X and the inclined vector
  // (0,sin(a),cos(a)). There is no foreshortening in the wheel itself.
  const a = (p.wheelTilt * Math.PI) / 180,
    s = Math.sin(a),
    c = Math.cos(a);
  const r = p.wheelSize / 2,
    hub = q(0, 0.974, 0.49);
  const circle = (angle: number): V => [
    hub[0] + r * Math.cos(angle),
    hub[1] + r * s * Math.sin(angle),
    hub[2] + r * c * Math.sin(angle),
  ];
  b.add(
    dash + ".column",
    "SteeringColumn",
    hub,
    ["dash"],
    (m) => {
      m.rod("dash", q(0, 0.39, 0.249), hub, 0.035, 8);
    },
    1,
  );
  b.add(
    dash + ".wheel",
    "SteeringWheel",
    hub,
    ["rubber", "black"],
    (m) => {
      const n = m.level ? 12 : 28;
      for (let i = 0; i < n; i++)
        m.rod(
          "rubber",
          circle((i * 2 * Math.PI) / n),
          circle(((i + 1) * 2 * Math.PI) / n),
          0.015,
          m.level ? 4 : 7,
          false,
        );
      m.rod("black", hub, [x, hub[1] + 0.039 * c, hub[2] - 0.039 * s], r * 0.26, 10);
    },
    1,
  );
  for (let i = 0; i < p.wheelSpokes; i++)
    b.add(
      dash + ".wheel.spoke" + String(i),
      "SteeringSpoke",
      hub,
      ["steel"],
      (m) => {
        m.beam("steel", hub, circle((i * 2 * Math.PI) / p.wheelSpokes - Math.PI / 2), 0.029, 0.016);
      },
      1,
    );
  if (p.gearLever) {
    const knob = q(0.28, 0.545, 0.64);
    b.add(
      id + ".lever",
      "GearLever",
      knob,
      ["steel", "rubber"],
      (m) => {
        m.rod("steel", q(0.28, 0, 0.56), knob, 0.012);
        m.rod("rubber", knob, q(0.28, 0.595, 0.645), 0.032);
      },
      0,
    );
  }
  if (p.cabPartition !== "none") {
    const clear = deck.ceiling - y,
      glazed = p.cabPartition === "screen",
      height = glazed ? 0.87 : clear;
    const panel = id + ".shield";
    b.box(panel, "CabPartition", "trim", q(0, height / 2, 1.216), [width, height, 0.043]);
    b.proxy(panel, q(0, clear / 2, 1.216), [width, clear, 0.043]);
    if (glazed) {
      b.box(panel + ".glass", "PartitionGlass", "glass", q(0, (clear + height) / 2, 1.216), [
        width - 0.036,
        clear - height,
        0.013,
      ]);
      for (const side of [-1, 1])
        b.box(
          panel + (side < 0 ? ".left" : ".right"),
          "CabPartition",
          "black",
          q(side * (width / 2 - 0.009), (clear + height) / 2, 1.216),
          [0.018, clear - height, 0.029],
          1,
        );
    }
  }
  if (p.fareBox !== "none") {
    const u = width / 2 - 0.076,
      at = q(u, 1.025, 0.26);
    const validator = p.fareBox === "validator";
    b.add(
      id + ".fare",
      validator ? "CardReader" : "FareBox",
      at,
      ["steel", validator ? "rail" : "dash", "display", validator ? "ink" : "chrome"],
      (m) => {
        m.rod("steel", q(u, h, 0.26), at, 0.019, 6);
        m.box(validator ? "rail" : "dash", at, [0.142, 0.234, 0.139]);
        m.box("display", q(u, 1.061, 0.33), [0.109, 0.098, 0.013]);
        m.box(validator ? "ink" : "chrome", q(u, 1.046, 0.338), [0.066, 0.015, 0.004]);
      },
      1,
    );
  }
}
