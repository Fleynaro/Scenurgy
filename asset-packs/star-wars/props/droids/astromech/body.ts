import type { Detail } from "../../shared/stock";
import { medallion, block } from "../../shared/profiles";
import { swivel, rod } from "../geometry";
import type { Role } from "../identity";
import type { DroidFinish, DroidStock } from "../model";
import type { Refinement } from "./refinements";

/** Cylindrical sheet-metal cut. Angles in radians from +Z, vertical levels
 * and lift in metres. The body and aft service panel share one seam writer. */
export type Belt = (
  id: string,
  role: Role,
  coat: DroidFinish,
  a: number,
  width: number,
  low: number,
  high: number,
  lift: number,
  last?: Detail,
) => void;

/**
 * @param d - Owned part list. The aft service door faces -Z.
 * @param e - Additional instrument and panel controls.
 * @param belt - Wrap a strip to the existing barrel.
 * @param r - Barrel radius, metres. @param join - Underside of head.
 *
 * A main access panel sits over independently edged doors. The vents
 * flank them rather than continuing the front paddles around the barrel.
 * The .29-.42 m strip carries the jack and the reinforced lower sills.
 */
export function cutRear(d: DroidStock, e: Refinement, belt: Belt, r: number, join: number) {
  const aft = Math.PI,
    span = 1.23;
  const hatch = (
    id: string,
    angle: number,
    w: number,
    lo: number,
    hi: number,
    last: Detail = 1,
  ) => {
    belt("aft." + id + ".seal", "insulator", "dark", aft + angle, w, lo, hi, 0.0025, last);
    belt(
      "aft." + id,
      "hatch",
      "hull",
      aft + angle,
      w - 0.028,
      lo + 0.0035,
      hi - 0.0035,
      0.004,
      last,
    );
  };
  const lintel = join - 0.15;
  hatch("header", 0, span, lintel, join - 0.038);
  const pitch = span / e.rearDoors;
  for (let i = 0; i < e.rearDoors; i++) {
    const a = (i + 0.5) * pitch - span / 2;
    hatch("door" + String(i), a, pitch * 0.94, 0.427, lintel - 0.011);
    hatch("sill" + String(i), a, pitch * 0.94, 0.383, 0.416);
  }
  for (const sign of [-1, 1]) {
    const id = sign < 0 ? "port" : "starboard",
      a = sign * 0.849;
    hatch(id + ".tall", a, 0.353, 0.42, join - 0.036);
    hatch(id + ".lower", sign * 0.406, 0.366, 0.296, 0.373);
    belt("aft." + id + ".vent", "grille", "dark", aft + a, 0.37, 0.297, 0.398, 0.004);
    for (let i = 0; i < e.rearSlats; i++) {
      const pitch = 0.35 / e.rearSlats;
      belt(
        "aft." + id + ".rib" + String(i),
        "rib",
        "metal",
        aft + a - 0.175 + (i + 0.5) * pitch,
        0.45 * pitch,
        0.306,
        0.391,
        0.008,
        1,
      );
    }
  }
  belt("aft.frame", "hatch", "accent", aft, 0.365, 0.295, 0.374, 0.004);
  const socket = (name: string, paint: DroidFinish, a: number, z: number, last: Detail = 2) => {
    d.add(
      "aft." + name,
      "socket",
      paint,
      swivel(medallion(0, 0.335, a, a, r - 0.004, r + z), aft),
      { last },
    );
  };
  socket("rim", "metal", 0.035, 0.009);
  socket("recess", "dark", 0.031, 0.011);
  socket("plug", "metal", 0.012, 0.013, 1);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    d.add(
      "aft.pin" + String(i),
      "socket",
      "metal",
      swivel(
        medallion(
          0.023 * Math.cos(a),
          0.335 + 0.023 * Math.sin(a),
          0.004,
          0.004,
          r + 0.009,
          r + 0.014,
        ),
        aft,
      ),
      { last: 0 },
    );
  }
}

/** @param d - Common cut list. @param e - Editable stock.
 * @param sign - ±1 carriage side. @param n - Stable side prefix.
 * @param x - Upper carriage centre. @param bx - Ankle centre.
 * @param y - Shoulder height. @param w - Arm half-width, in metres.
 * A rear stripe follows the actual splay rather than hovering off a tilted arm.
 * The metal back shield spans the heel socket and ends above the floor. */
export function cutCarriage(
  d: DroidStock,
  e: Refinement,
  sign: number,
  n: string,
  x: number,
  bx: number,
  y: number,
  w: number,
) {
  if (e.shoulderMark)
    d.add(
      n + ".mark",
      "stripe",
      "enamel",
      block(x, y - 0.035, 0.073, 2 * w * e.shoulderWidth, 0.08, 0.012, 0.18),
      { last: 1 },
    );
  const rail = (k: number) => w * ((2 * (k + 0.5)) / e.armLines - 1);
  for (let i = 0; i < e.armLines; i++) {
    const u = rail(i);
    d.add(
      n + ".rearRail" + String(i),
      "rib",
      i === 0 ? "accent" : "metal",
      rod([bx + u, 0.326, -0.06], [x + u, y - 0.08, -0.07], 0.009, 0.009, 8),
      { last: 1 },
    );
  }
  if (e.cuff > 0)
    d.add(n + ".cuff", "joint", "accent", block(bx, 0.19, -0.039, 1.1 * w, e.cuff * 0.35, 0.011), {
      last: 1,
    });
  d.add(
    n + ".heelCover",
    "pad",
    "metal",
    block(bx - sign * 0.049, 0.105, -0.071, 0.064, 0.122, 0.066, 0.55),
    { last: 1 },
  );
}
