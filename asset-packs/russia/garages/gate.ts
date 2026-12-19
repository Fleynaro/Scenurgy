import { bookGate } from "@scenurgy/buildings-pack/architecture";
import type { Draft, Finish, V } from "@scenurgy/buildings-pack/houses/draft";
import type { Garage, garagePlan } from "./parameters";

/** Seven bar paint stencil as bitmasks ordered top, right pair, bottom,
 * left pair, middle. Never a font, image atlas, or a separate draw per digit. */
const mask = [63, 6, 91, 79, 102, 109, 125, 7, 127, 111];

/** @param d - Batch survey. @param parent - Moving steel leaf.
 * @param n - Real sequence number. @param at - Front datum of the gate.
 * A galvanised plate is visible down to Mid; the stencil resolves at Near. */
function plaque(d: Draft, parent: string, n: number, [x, y, z]: V) {
  const id = parent + ".number";
  d.box(id, "NumberPlate", "light", [x, y, z + 0.002], [0.36, 0.195, 0.04], { parent });
  if (d.level) return;
  const digits = String(n);
  for (let i = 0; i < digits.length; i++) {
    const code = mask[Number(digits[i])] ?? 0;
    const u = x + (i - (digits.length - 1) / 2) * 0.096;
    const bars = [
      [0, 2],
      [1, 1],
      [1, -1],
      [0, -2],
      [-1, -1],
      [-1, 1],
      [0, 0],
    ] as const;
    for (const [b, [a, c]] of bars.entries()) {
      if (!(code & (1 << b))) continue;
      // Paint belongs to the plate rather than seven tiny independent parts.
      const dx = a === 0 ? 0.031 : 0.0065,
        dy = a === 0 ? 0.0065 : 0.029;
      const px = u + a * 0.033,
        py = y + c * 0.033;
      d.face(
        id,
        "NumberPlate",
        "dark",
        [0, 0, 1],
        [
          [px - dx, py - dy, z + 0.023],
          [px + dx, py - dy, z + 0.023],
          [px + dx, py + dy, z + 0.023],
          [px - dx, py + dy, z + 0.023],
        ],
        { parent },
      );
    }
  }
}

/** @param d - Current survey. @param p - User condition.
 * @param id - Gate skin. @param at - Bottom centre.
 * @param w - Leaf width. @param h - Leaf height.
 * @param detail - Device cap after distance culling. Oxide runs are tapered
 * on the bare enamel, stopping behind reinforcing straps. For folded gates
 * let the stock shader carry patina rather than laying flat decals across ribs. */
function exposure(
  d: Draft,
  p: Garage,
  id: string,
  [x, y, z]: V,
  w: number,
  h: number,
  detail: number,
) {
  if (!detail || p.gate === "corrugated") return;
  if (d.random(id + ".repair") < p.repairs) {
    d.box(
      id + ".patch",
      "WeldedPatch",
      "metal",
      [x + w * 0.09, y + 0.17, z + 0.006],
      [w * 0.46, 0.23, 0.016],
      { parent: id },
    );
  }
  const strength = p.rust * (0.55 + 0.45 * d.random(id + ".weather"));
  const count = Math.round(strength * (detail === 3 ? 22 : detail === 2 ? 14 : 9));
  for (let k = 0; k < count; k++) {
    const key = id + ".oxide" + String(k);
    const u = x + w * 0.8 * (d.random(key + "x") - 0.5);
    const dy = h * (0.055 + strength * 0.33 * d.random(key + "len"));
    const v = y + (d.random(key + "edge") < 0.48 ? 0.025 + dy : h * 0.97);
    const half = (0.006 + 0.062 * d.random(key + "wide") ** 3) * w;
    const t = z + 0.002 + k * 0.00008;
    d.face(
      key,
      "OxideRun",
      "worn",
      [0, 0, 1],
      [
        [u - half, v, t],
        [u + half, v - 0.015, t],
        [u + half * 0.57, v - dy * 0.47, t],
        [u - half * 0.27, v - dy, t],
      ],
      { parent: id },
    );
  }
}

/** @param d - Stock and interaction schedule. @param p - Door construction.
 * @param plan - Shared drawing. @param i - Bay, zero based. @param detail - Extra near relief.
 * @param colour - Bay enamel. Keep the central rebate, latch and pull handle
 * on their respective halves. No end stops or jambs belong to moving stock. */
export function gates(
  d: Draft,
  p: Garage,
  plan: ReturnType<typeof garagePlan>,
  i: number,
  detail: number,
  colour: Finish,
) {
  const entry = plan.entries[i];
  if (!entry) throw RangeError("Unplanned garage bay");
  const { x, z } = entry,
    half = plan.clear / 2,
    w = half - 0.013,
    h = plan.gateHeight - 0.026;
  const bottom = p.slab + 0.016,
    v = bottom + h / 2,
    key = "bay" + String(i + 1);
  const leaves = [-1, 1].map((sign) => {
    const id = key + (sign < 0 ? ".left" : ".right");
    const u = x + (sign * half) / 2,
      from = d.shapes.length;
    const userPanel = sign > 0 && d.random(key + ".wicket") < p.wickets;
    d.box(id, "GarageGate", colour, [u, v, z + 0.008], [w, h, 0.052], { parent: key, solid: true });
    const add = (
      suffix: string,
      type: string,
      role: Finish,
      dx: number,
      dy: number,
      dz: number,
      a: number,
      b: number,
      c: number,
    ) => {
      d.box(id + "." + suffix, type, role, [u + dx, bottom + dy, z + 0.034 + dz], [a, b, c], {
        parent: id,
      });
    };
    if (d.level < 2) {
      // Full-height welded return stiffens the middle joint. It does not
      // bridge both leaves, so the centre line actually opens.
      add("lap", "GateAngle", colour, -sign * (w / 2 - 0.022), h / 2, 0.013, 0.042, h, 0.028);
      for (const s of [-1, 1]) {
        const t = s < 0 ? "lower" : "upper";
        const y = h * (0.5 + s * 0.35);
        add(t + "Hinge", "StrapHinge", "trim", sign * (w / 2 - 0.022), y, 0.015, 0.049, 0.15, 0.04);
        if (detail)
          add(
            t + "Tab",
            "HingeWeld",
            "metal",
            sign * (w / 2 - 0.096),
            y,
            0.006,
            0.16,
            0.054,
            0.019,
          );
        if (detail >= 2)
          add(t + "Pin", "HingePin", "dark", sign * (w / 2 - 0.022), y, 0.015, 0.024, 0.19, 0.023);
      }
      if (sign > 0) {
        add("latch", "GarageLatch", "dark", -w / 2 + 0.12, 0.97, 0.021, 0.14, 0.108, 0.047);
        if (detail) {
          for (const s of [-1, 1])
            add(
              "lug" + String(s + 1),
              "PullBracket",
              "metal",
              -w / 2 + 0.13,
              1.17 + s * 0.074,
              0.04,
              0.028,
              0.028,
              0.081,
            );
          add("handle", "DoorHandle", "trim", -w / 2 + 0.13, 1.17, 0.083, 0.029, 0.17, 0.028);
        }
      }
      if (p.number && sign < 0) plaque(d, id, p.number + i, [u, bottom + h * 0.78, z + 0.053]);
      if (p.gate === "pressed" || userPanel) {
        const r = userPanel ? Math.min(0.42, w * 0.34) : w * 0.41;
        const lo = userPanel ? 0.11 : 0.08,
          hi = userPanel ? Math.min(h - 0.085, 1.95) : h - 0.08;
        for (const s of [-1, 1]) {
          add(
            "stile" + String(s + 1),
            userPanel ? "WicketStile" : "GateAngle",
            colour,
            s * r,
            (hi + lo) / 2,
            0.01,
            0.036,
            hi - lo,
            0.024,
          );
          add(
            "rail" + String(s + 1),
            userPanel ? "WicketRail" : "GateAngle",
            colour,
            0,
            s < 0 ? lo : hi,
            0.011,
            2 * r + 0.036,
            0.036,
            0.024,
          );
        }
        if (userPanel && detail)
          add("wicketPull", "DoorHandle", "metal", -r + 0.077, 1.03, 0.027, 0.038, 0.116, 0.058);
        if (!userPanel && detail >= 2) {
          for (const s of [-1, 1])
            for (const t of [-1, 1]) {
              const yy = t < 0 ? lo : hi;
              d.beam(
                id + ".fold" + String(s + 1) + String(t + 1),
                "StampedCorner",
                colour,
                [u + s * r, bottom + yy, z + 0.044],
                [u + s * (w / 2 - 0.021), bottom + yy + t * 0.061, z + 0.044],
                0.026,
                0.022,
                { parent: id },
              );
            }
        }
      } else if (p.gate === "corrugated" && detail) {
        const n = Math.max(1, Math.round((w - 0.2) / p.ribPitch));
        for (let j = 0; j < n; j++)
          add(
            "rib" + String(j),
            "GateRib",
            colour,
            (w - 0.18) * ((j + 0.5) / n - 0.5),
            h / 2,
            0.009,
            0.029,
            h - 0.025,
            0.021,
          );
      }
      exposure(d, p, id, [u, bottom, z + 0.034], w, h, detail);
    }
    return {
      from,
      pivot: [x + sign * half, p.slab, z + 0.034] as const,
      // Even a narrow pitched bay needs shoulder clearance at the tips.
      // Keep at least a metre between the two swept steel skins.
      radians: sign*Math.max(p.pull*Math.PI/2,p.interior?Math.acos(1-1.10/plan.clear):0),
      parts: new Set(d.shapes.slice(from).map((s) => s.id)),
    };
  });
  bookGate(d, [key], "Open garage " + String(i + 1), p.interior ? 1 : 0, leaves);
}
