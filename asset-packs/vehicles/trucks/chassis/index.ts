import type { Paint, Truck, V } from "../mesh";
import { railBottom, railX, runningGear } from "./running-gear";
import { equipment } from "./equipment";

/** @param t - Owning truck or trailer. @param s - Sign of outboard X.
 * @returns Nothing. Each rear combination lamp gets a black gasket, aluminium
 * backing tray and independent stop, reverse and turn optics. The opposite
 * tray is mirrored on X, leaving the hitch corridor open at centre. */
function combinationLamp(t: Truck, s: number): void {
  const { d, p } = t;
  const width = Math.min(0.63, 0.27 * d.width);
  const x = s * (d.width / 2 - width / 2 - 0.052);
  const z = -d.length + 0.015;
  const y = d.deck - 0.16;
  const round = p.tailLamps === "round",
    bar = p.tailLamps === "bar";
  const h = bar ? 0.126 : Math.min(0.207, width * 0.355);
  const id = s < 0 ? "chassis.leftLamp" : "chassis.rightLamp";
  t.add(id, "TailLamp", [x, y, z], ["black", "steel", "frame"], (m) => {
    // Seventy millimetres of depth leaves ample wheel clearance in the
    // rear overhang. Keep the connector behind the lens and its housing.
    m.box(
      "frame",
      [(s * railX(t) + x) / 2, y, z + 0.069],
      [Math.abs(x) - railX(t) + 0.025, 0.086, 0.055],
    );
    m.box("steel", [x, y, z + 0.05], [width, h, 0.065]);
    m.box("black", [x, y, z], [0.988 * width, 0.95 * h, 0.055]);
  });
  // The continuous bar uses the same outboard indicator but stretches
  // the red stop segment across the extra space at the centre.
  const segments: readonly [string, string, Paint, number][] = [
    ["reverse", "ReverseLamp", "head", bar ? 0.21 : 1 / 3],
    ["stop", "StopLamp", "red", bar ? 0.57 : 1 / 3],
    ["turn", "DirectionIndicator", "amber", bar ? 0.22 : 1 / 3],
  ];
  let start = -0.5;
  for (const [key, type, finish, share] of segments) {
    const centre: V = [x + s * width * (start + share / 2), y, z - 0.033];
    start += share;
    t.add(id + "." + key, type, centre, [finish], (m) => {
      if (round) {
        const r = Math.min(0.411 * h, width * share * 0.428);
        m.rod(
          finish,
          [centre[0], y, z - 0.022],
          [centre[0], y, z - 0.046],
          r,
          m.level === 0 ? 16 : 8,
        );
      } else {
        m.box(finish, centre, [share * width * 0.89, h * 0.745, 0.022]);
        if (!m.level) {
          // Moulded horizontal prisms catch the grazing highlight without
          // adding any extra emissive surfaces to the surrounding tray.
          for (const k of [-1, 1])
            m.box(
              finish,
              [centre[0], y + k * h * 0.167, z - 0.045],
              [share * width * 0.825, h * 0.056, 0.006],
            );
        }
      }
    });
  }
}

/** @param t - Unit with frame and hitch datums. @returns Nothing. The central
 * drawbar interface remains clear between the two hangers. The lower rail
 * avoids the axle envelope by staying entirely in the last 145 mm of frame. */
function rear(t: Truck): void {
  const { d, p } = t;
  const y = Math.min(d.deck - 0.46, d.clearance + 0.135),
    z = -d.length + 0.067;
  const id = "chassis.rearBar";
  if (p.rearBar) t.box(id, "RearBar", "steel", [0, y, z], [d.width - 0.12, 0.118, 0.103]);
  for (const s of [-1, 1]) {
    combinationLamp(t, s);
    if (!p.rearBar) continue;
    const suffix = s < 0 ? ".left" : ".right";
    const x = s * railX(t);
    t.box(
      id + suffix,
      "FrameRail",
      "frame",
      [x, (y + railBottom(t)) / 2, z],
      [0.075, railBottom(t) - y + 0.038, 0.112],
    );
    t.box(
      id + suffix + "Strip",
      "Reflector",
      "red",
      [s * d.width * 0.368, y, z - 0.055],
      [0.163 * d.width, 0.072, 0.009],
      1,
    );
  }
}

/** Bind one unit in its own frame. The parent builder prefixes the stable
 * paths and applies articulation and scale once after all local calculations.
 * @param t - Plan under construction. @returns Nothing. A group has no fake
 * geometry. Actual rail, wheel, spring and locker surfaces own the hits. */
export function chassis(t: Truck): void {
  t.add("chassis", "Chassis", [0, 0, 0], [], () => {}, -1);
  runningGear(t);
  equipment(t);
  rear(t);
}
