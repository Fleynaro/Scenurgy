import type { V } from "../mesh";
import { flank, ladder, sides } from "./frame";
import type { Bed } from "./frame";
import { graphics } from "./enclosed";

/** @param b - Service truck. @param start - Rear bulkhead station.
 * A welded perimeter frame is shared by equipment lockers, habitat panels
 * and packers. Each family keeps its own interior and exposed fittings. */
function cabinet(b: Bed, start: number) {
  const { W, X, H, L } = b,
    length = L - start,
    z = start + length / 2;
  b.box("case", "Frame", "body", [0, H / 2, z], [W - 0.09, H, length]);
  for (const e of sides) {
    const x = e * (X - 0.036),
      id = "case." + flank(e);
    b.box(id, "Rail", "gear", [x, H - 0.023, z], [0.063, 0.059, length]);
    b.box(id + ".sill", "Rail", "steel", [x, 0.053, z], [0.063, 0.081, length]);
    for (const i of sides)
      b.box(
        id + "." + flank(i),
        "Frame",
        "gear",
        [x, H / 2, z + i * (length / 2 - 0.031)],
        [0.067, H, 0.069],
      );
  }
}

/** @param b - Expedition module. Apertures represent sealed cassette windows
 * with a dark backing and a transmissive pane. A side access bay is reserved
 * first so a high window count cannot place a window across a door seam. */
export function habitat(b: Bed) {
  const { X, H, L, p, W } = b;
  cabinet(b, 0);
  graphics(b, X - 0.043, 0.073, L - 0.146);
  const door = Math.min(L * 0.34, 0.79),
    doorH = Math.min(2.17, H * 0.914),
    q = door * 0.61 + 0.056;
  b.box("entry", "Door", "gunmetal", [X - 0.02, doorH / 2 + 0.04, q], [0.066, doorH, door]);
  b.box(
    "entry.panel",
    "Panel",
    "body",
    [X + 0.016, doorH / 2 + 0.04, q],
    [0.025, doorH - 0.069, door - 0.064],
  );
  b.box(
    "entry.lock",
    "Handle",
    "chrome",
    [X + 0.044, doorH * 0.46, q - door * 0.341],
    [0.046, 0.101, door * 0.16],
    1,
  );
  b.box("entry.step", "Support", "steel", [X + 0.039, -0.091, q], [0.157, 0.052, door]);
  for (let i = 0; i < 3; i++)
    b.box(
      "entry.hinge" + String(i),
      "Hinge",
      "steel",
      [X + 0.036, (doorH * (i + 0.5)) / 3, q + door * 0.437],
      [0.038, 0.083, 0.051],
      1,
    );
  for (const e of sides) {
    const z = e > 0 ? q + door / 2 + 0.053 : 0.09;
    const step = (L - z - 0.09) / p.camperWindows;
    for (let i = 0; i < p.camperWindows; i++) {
      const centre = z + step * (i + 0.5),
        id = flank(e) + "Window" + String(i),
        h = Math.min(H * 0.31, step * 0.7);
      b.box(id, "Frame", "black", [e * (X - 0.019), H * 0.67, centre], [0.072, h, step * 0.81]);
      b.box(
        id + ".pane",
        "Window",
        "glass",
        [e * (X + 0.025), H * 0.67, centre],
        [0.024, h * 0.79, step * 0.714],
      );
      b.box(
        id + ".cap",
        "Trim",
        "steel",
        [e * (X + 0.028), H * 0.67 + h / 2, centre],
        [0.048, 0.022, step * 0.821],
        1,
      );
    }
    // Side lockers occupy the lower belt of the same clear panel.
    b.box(
      flank(e) + "Locker",
      "Locker",
      "gear",
      [e * (X - 0.032), 0.221 * H, z + step / 2],
      [0.05, 0.2 * H, step * 0.88],
    );
    b.box(
      flank(e) + "Locker.grip",
      "Handle",
      "chrome",
      [e * X, 0.274 * H, z + step / 2],
      [0.025, 0.042, step * 0.23],
      1,
    );
  }
  if (p.camperSolar) {
    const n = Math.max(1, Math.ceil(L / 1.83)),
      step = (L - 0.2) / n;
    for (let i = 0; i < n; i++) {
      const id = "array" + String(i),
        q = 0.1 + (i + 0.5) * step;
      b.box(id, "SolarPanel", "steel", [0, H + 0.03, q], [0.79 * W, 0.062, step * 0.94]);
      b.box(id + ".cells", "Panel", "dash", [0, H + 0.064, q], [0.762 * W, 0.017, step * 0.896]);
      for (let j = 1; j < 8; j++)
        b.box(
          id + ".bus" + String(j),
          "Trim",
          "steel",
          [W * 0.762 * (j / 8 - 0.5), H + 0.073, q],
          [0.006, 0.006, step * 0.896],
          0,
        );
    }
  }
  if (p.camperAwning) {
    b.rod(
      "awning",
      "Awning",
      "canvas",
      [X + 0.055, H - 0.067, 0.097],
      [X + 0.055, H - 0.067, L - 0.097],
      0.078,
      2,
      22,
    );
    for (const e of sides)
      b.box(
        "awning." + flank(e),
        "Casting",
        "gear",
        [X + 0.043, H - 0.067, e < 0 ? 0.103 : L - 0.103],
        [0.187, 0.177, 0.067],
        1,
      );
  }
  if (p.camperLadder) ladder(b, -0.44 * X, H + 0.18, 0.01);
}

/** @param b - Pumper with roller compartments and a rear control station.
 * The ladder uses parallel rails joined by regular rungs. Reel faces and
 * instruments are front-facing circular hardware in the rear elevation. */
export function fire(b: Bed) {
  const { X, H, W, L, p } = b;
  cabinet(b, 0);
  const n = p.fireShutters,
    pitch = (L - 0.16) / n,
    h = H * 0.69;
  for (const e of sides) {
    const x = e * (X - 0.031);
    b.box(
      flank(e) + "Stripe",
      "Marking",
      "accent",
      [x, H * 0.893, L / 2],
      [0.037, H * 0.061, L - 0.105],
    );
    for (let i = 0; i < n; i++) {
      const id = flank(e) + "Locker" + String(i),
        q = 0.08 + pitch * (0.5 + i);
      b.box(id, "Locker", "black", [x, H * 0.46, q], [0.04, h, pitch * 0.93]);
      b.box(
        id + ".door",
        "Shutter",
        "steel",
        [e * (X - 0.006), H * 0.46, q],
        [0.028, h * 0.954, pitch * 0.889],
      );
      const slats = Math.max(6, Math.round(h / 0.09));
      for (let j = 1; j < slats; j++)
        b.box(
          id + ".door.joint" + String(j),
          "Rib",
          "gear",
          [e * (X + 0.008), H * 0.46 + h * 0.954 * (j / slats - 0.5), q],
          [0.009, 0.013, pitch * 0.884],
          j % 3 ? 0 : 1,
        );
      b.box(
        id + ".door.latch",
        "Handle",
        "chrome",
        [e * (X + 0.028), H * 0.159, q],
        [0.06, 0.043, Math.min(0.29, pitch * 0.58)],
        1,
      );
    }
    b.box(
      flank(e) + "Lamp",
      "Light",
      "blue",
      [e * X * 0.829, H + 0.048, 0.117],
      [0.177, 0.12, 0.198],
    );
  }
  if (p.fireLadder) {
    b.group("ladder", "Ladder", [0, H, 0]);
    for (const e of sides)
      b.box(
        "ladder." + flank(e),
        "Rail",
        "steel",
        [e * 0.265, H + 0.066, L / 2],
        [0.053, 0.128, L - 0.127],
      );
    const steps = Math.max(4, Math.round(L / 0.291));
    for (let i = 0; i < steps; i++) {
      const z = (L * (i + 0.5)) / steps;
      b.rod(
        "ladder.step" + String(i),
        "Rung",
        "chrome",
        [-0.265, H + 0.066, z],
        [0.265, H + 0.066, z],
        0.022,
        i % 2 ? 1 : 2,
        10,
      );
    }
  }
  if (p.firePump) {
    b.box("pump", "Pump", "gear", [0, H * 0.258, -0.071], [0.794 * W, 0.44 * H, 0.144]);
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * W * 0.17,
        y = H * 0.166,
        r = Math.min(0.12, H * 0.079),
        id = "pump.tap" + String(i);
      b.rod(id, "Valve", "chrome", [x, y, -0.139], [x, y, -0.25], r, 2, 24);
      b.rod(id + ".cap", "Casting", "black", [x, y, -0.251], [x, y, -0.268], r * 0.81, 1);
      b.rod(
        id + ".dial",
        "Gauge",
        "white",
        [x, 0.369 * H, -0.146],
        [x, 0.369 * H, -0.172],
        r * 0.63,
        1,
        22,
      );
      b.box(
        id + ".dial.needle",
        "Trim",
        "red",
        [x, 0.369 * H, -0.174],
        [r * 0.103, r * 0.753, 0.009],
        0,
      );
    }
  }
  for (let i = 0; i < p.fireReels; i++) {
    const step = (W * 0.83) / p.fireReels,
      x = (i + 0.5 - p.fireReels / 2) * step,
      r = Math.min(step * 0.43, H * 0.205),
      y = H * 0.731,
      id = "reel" + String(i);
    b.rod(id, "Reel", "strap", [x, y, -0.26], [x, y, 0], r, 2, 28);
    b.rod(id + ".hub", "Casting", "gear", [x, y, -0.291], [x, y, -0.26], r * 0.285, 2);
    for (let j = 0; j < 5; j++) {
      const a = (2 * Math.PI * j) / 5;
      b.beam(
        id + ".spoke" + String(j),
        "Brace",
        "chrome",
        [x, y, -0.276],
        [x + r * Math.cos(a), y + r * Math.sin(a), -0.276],
        0.039,
        0.042,
        1,
      );
    }
  }
}

/** @param b - Rear loader. A pair of inclined side cheeks encloses a dark,
 * open-faced loading pocket. The link arms meet the packer pivot and tray. */
export function refuse(b: Bed) {
  const { L, H, X, W, p } = b;
  const len = (p.compactorDepth * L) / 100;
  cabinet(b, len);
  graphics(b, X - 0.043, len + 0.081, L - len - 0.162);
  b.group("packer", "Compactor", [0, H, len]);
  b.box(
    "packer.apron",
    "Panel",
    "gunmetal",
    [0, H * 0.411, len - 0.03],
    [W - 0.19, 0.79 * H, 0.069],
  );
  b.box("packer.sill", "Rail", "gear", [0, 0.091, len / 2], [W - 0.063, 0.182, len]);
  b.beam(
    "packer.hood",
    "Panel",
    "body",
    [0, H * 0.714, len * 0.18],
    [0, H * 0.93, len],
    W - 0.075,
    H * 0.168,
  );
  for (const e of sides) {
    const x = e * (X - 0.071),
      id = "packer." + flank(e);
    b.box(id, "Panel", "body", [x, H * 0.341, len * 0.57], [0.121, H * 0.66, 0.86 * len]);
    b.beam(id + ".edge", "Rail", "body", [x, 0, 0.081], [x, 0.71 * H, 0.177 * len], 0.142, 0.167);
    b.rod(
      id + ".ram",
      "Cylinder",
      "steel",
      [x + e * 0.107, H * 0.217, 0.12 * len],
      [x + e * 0.107, H * 0.81, len],
      0.046,
    );
    b.rod(
      id + ".sleeve",
      "Cylinder",
      "gear",
      [x + e * 0.107, H * 0.494, len * 0.53],
      [x + e * 0.107, H * 0.81, len],
      0.073,
      1,
    );
    for (let i = 0; i < p.compactorRibs; i++) {
      const z = len + ((L - len) * (i + 0.5)) / p.compactorRibs;
      b.box(
        flank(e) + "Rib" + String(i),
        "Rib",
        "body",
        [e * (X - 0.022), 0.51 * H, z],
        [0.084, H * 0.94, 0.091],
        i % 2 ? 1 : 2,
      );
    }
    if (p.compactorLift)
      b.beam(
        id + ".lift",
        "Lifter",
        "gear",
        [e * X * 0.67, 0.09, 0.068],
        [e * X * 0.67, 0.299 * H, -0.214],
        0.093,
        0.105,
      );
  }
  if (p.compactorLift)
    b.rod(
      "packer.grip",
      "Rail",
      "strap",
      [-X * 0.772, H * 0.299, -0.214],
      [X * 0.772, H * 0.299, -0.214],
      0.054,
    );
}

/** @param b - Static telescopic carrier crane. The boom points aft from
 * the front slew ring. Extension changes overlap between nested sections,
 * while the hoist hangs vertically from the final transformed sheave. */
export function crane(b: Bed) {
  const { W, X, H, L, p } = b;
  const origin = L * 0.79,
    y = H * 0.627,
    n = p.boomSections;
  const angle = (p.boomAngle * Math.PI) / 180,
    total = (0.375 + p.boomExtension * 0.00384) * L;
  /** @param station - Distance from boom pivot. @returns Axial point. */
  const v = (station: number): V => [
    0,
    y + Math.sin(angle) * station,
    origin - Math.cos(angle) * station,
  ];
  b.rod(
    "turret",
    "Turret",
    "gear",
    [0, 0, origin],
    [0, H * 0.214, origin],
    Math.min(X * 0.76, L * 0.181),
    2,
    40,
  );
  b.box(
    "turret.pedestal",
    "Frame",
    "body",
    [0, H * 0.391, origin],
    [W * 0.462, H * 0.462, L * 0.272],
  );
  b.box(
    "turret.weight",
    "Casting",
    "gunmetal",
    [0, H * 0.478, L * 0.941],
    [W * 0.588, H * 0.401, L * 0.106],
  );
  b.rod("turret.joint", "Pivot", "gear", [-0.271 * W, y, origin], [0.271 * W, y, origin], 0.112);
  const thick = Math.min(0.417, X * 0.431, H * 0.327, L * 0.154);
  for (let i = 0; i < n; i++) {
    const r = thick * (1 - (0.57 * i) / n),
      id = "turret.section" + String(i),
      q = (total * (i + 1)) / n;
    b.beam(id, "Boom", i ? "steel" : "body", v((i * total) / n), v(q), r, r);
    b.beam(
      id + ".collar",
      "Casting",
      "gunmetal",
      v(q - Math.min(0.089, (total / n) * 0.147)),
      v(q),
      r * 1.12,
      r * 1.12,
      1,
    );
  }
  const [, a, z] = v(total);
  const fall = ((a - 0.207) * p.hookDrop) / 100;
  b.rod("turret.tip", "Sheave", "gear", [-thick * 0.42, a, z], [thick * 0.42, a, z], thick * 0.314);
  for (const e of sides) {
    b.rod(
      "turret." + flank(e),
      "Cable",
      "gunmetal",
      [e * 0.046, a, z],
      [e * 0.046, a - fall, z],
      0.012,
    );
    const [u, h, q] = v(total * 0.41);
    b.rod(
      "turret.ram" + flank(e),
      "Cylinder",
      "chrome",
      [e * thick * 0.52, H * 0.279, origin - L * 0.11],
      [u + e * thick * 0.487, h, q],
      0.053,
    );
  }
  b.box("turret.hook", "Hook", "strap", [0, a - fall, z], [0.178, 0.169, 0.137]);
  for (let i = 0; i < 8; i++) {
    /** @param j - Arc subdivision. @returns Lower hook around the lifting eye. */
    const arc = (j: number): V => [
      0.078 * Math.sin(j * 0.578),
      a - fall - 0.143 + 0.078 * Math.cos(j * 0.578),
      z,
    ];
    b.rod("turret.hook.arc" + String(i), "Trim", "gear", arc(i), arc(i + 1), 0.023, 1, 8);
  }
  // Pads remain at chassis height. This is a stowed or partially deployed
  // pose, with tyre supports unaffected by the suggested lateral reach.
  for (const e of sides)
    for (const f of sides) {
      const x = e * (X + p.craneLegs * 0.0047),
        q = L * (0.5 + f * 0.387),
        id = flank(e) + (f > 0 ? "Front" : "Rear");
      b.box(id, "Stabilizer", "gear", [x / 2, 0.083, q], [Math.abs(x), 0.166, 0.183]);
      b.rod(id + ".jack", "Cylinder", "chrome", [x, -0.12, q], [x, 0.248, q], 0.067);
      b.rod(id + ".pad", "Support", "black", [x, -0.139, q], [x, -0.104, q], 0.144);
    }
}
