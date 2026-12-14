import type { Car, Paint, V } from "../mesh";
import { endName, flank, plate, sides } from "./stock";

/** @param t - Intermodal wagon. @param order - Slot within the stack.
 * @returns A shared paint so many independent boxes still batch together.
 * An intentional mixed palette cycles through the existing carriage finishes. */
function paintFor(t: Car, order: number): Paint {
  const choice = t.p.containerPalette;
  if (choice !== "mixed") return choice;
  const finishes = ["cargo", "body", "secondary", "accent"] as const;
  return finishes[(order + t.d.index) % finishes.length] ?? "cargo";
}

/** @param t - Wagon. @param id - Parent container. @param finish - Box colour.
 * @param s - Side sign. @param x - Outer half-width. @param y - Centre height.
 * @param z - Bay station. @param h - Panel height. @param l - Folded length.
 * Each wall is a single continuous press-formed sheet. Four faces per pitch
 * trace a shallow trapezoid, eliminating the inner faces and backplate needed
 * for a row of solid ribs. The ends land on the same posts for all LODs. */
function wall(
  t: Car,
  id: string,
  finish: Paint,
  s: number,
  x: number,
  y: number,
  z: number,
  h: number,
  l: number,
) {
  const key = id + "." + flank(s);
  t.add(key, "Panel", [s * (x - 0.035), y, z], [finish], (m) => {
    const folds =
      m.level === 0 ? t.p.containerFlutes : m.level === 1 ? Math.ceil(t.p.containerFlutes / 2) : 0;
    /** @param q - Normalised position along the wall.
     * @param depth - Inward indentation. @param e - Bottom or top edge.
     * @returns The section corner, measured in car coordinates. */
    const v = (q: number, depth: number, e: number): V => [
      s * (x - depth),
      y + (e * h) / 2,
      z + (q - 0.5) * l,
    ];
    /** @param a - Start fraction. @param b - End fraction. @param u - First inset.
     * @param w - Second inset. Submit one planar fold with exterior winding. */
    function strip(a: number, b: number, u: number, w: number) {
      m.face(finish, [s, 0, 0], v(a, u, -1), v(b, w, -1), v(b, w, 1), v(a, u, 1));
    }
    if (!folds) {
      strip(0, 1, 0.034, 0.034);
      return;
    }
    for (let j = 0; j < folds; j++) {
      // A 36 mm pressed depth with broad flat bars and steeper shoulders.
      strip(j / folds, (j + 0.37) / folds, 0.056, 0.056);
      strip((j + 0.37) / folds, (j + 0.5) / folds, 0.056, 0.02);
      strip((j + 0.5) / folds, (j + 0.87) / folds, 0.02, 0.02);
      strip((j + 0.87) / folds, (j + 1) / folds, 0.02, 0.056);
    }
  });
  for (const e of sides) {
    t.box(
      key + (e < 0 ? ".lower" : ".upper"),
      "Rail",
      finish,
      [s * (x - 0.049), y + e * (h / 2 + 0.054), z],
      [0.086, 0.11, l],
    );
    t.box(
      key + "." + endName(e),
      "Post",
      finish,
      [s * (x - 0.057), y, z + e * (l / 2 + 0.065)],
      [0.101, h + 0.206, 0.134],
    );
  }
}

/** @param t - Wagon. @param id - Leaf path. @param s - Signed half.
 * @param x - Clear half-width between corner posts. @param y - Centre height.
 * @param z - Door skin position, on the rear end. @param h - Clear height.
 * @param finish - Resolved colour. Each handle follows a specific lock rod.
 * All fittings are inside the reserved 154 mm end recess. */
function doors(
  t: Car,
  id: string,
  s: number,
  x: number,
  y: number,
  z: number,
  h: number,
  finish: Paint,
) {
  const u = (s * x) / 2,
    n = t.p.containerBars;
  t.box(id, "Door", finish, [u, y, z], [x - 0.011, h, 0.052]);
  t.box(id + ".seal", "Seal", "rubber", [s * 0.014, y, z - 0.036], [0.023, h, 0.022], 1);
  for (let i = 0; i < n; i++) {
    const q = (s * x * (i + 0.5)) / n,
      key = id + ".bar" + String(i);
    t.add(
      key,
      "LockBar",
      [q, y, z - 0.063],
      ["steel", "gear"],
      (m) => {
        if (!m.level) {
          m.rod("steel", [q, y - h / 2, z - 0.063], [q, y + h / 2, z - 0.063], 0.019, 8);
          for (const e of sides)
            m.box("gear", [q, y + e * h * 0.415, z - 0.053], [0.069, 0.091, 0.066]);
        } else m.box("steel", [q, y, z - 0.063], [0.036, h, 0.036]);
      },
      1,
    );
    const length = Math.min(0.21, (x * 0.418) / n);
    t.box(
      key + ".latch",
      "Handle",
      "steel",
      [q - (s * length) / 2, y - h * 0.177, z - 0.089],
      [length + 0.027, 0.035, 0.029],
      0,
    );
  }
  for (let i = 0; i < 3; i++)
    t.box(
      id + ".hinge" + String(i),
      "Hinge",
      "gear",
      [s * (x - 0.026), y + (i - 1) * h * 0.363, z - 0.042],
      [0.158, 0.063, 0.051],
      0,
    );
}

/** @param t - Carrier. @param id - Unique bay and tier.
 * @param x - Half-width across corner fittings. @param y - Bottom contact.
 * @param z - Bay centre. @param h - Full box height. @param length - Box length.
 * @param finish - Side and roof paint. @param serial - Stencilled box number. The core provides the ends and roof.
 * Folded side panels and frame rails cover its narrower sides. */
function container(
  t: Car,
  id: string,
  x: number,
  y: number,
  z: number,
  h: number,
  length: number,
  finish: Paint,
  serial: number,
) {
  const mid = y + h / 2,
    l = length - 0.348,
    at: V = [0, mid, z];
  t.add(id, "Container", at, [finish], (m) => {
    m.box(finish, [0, mid, z + 0.032], [2 * x - 0.145, h - 0.017, length - 0.121]);
    // The pressed roof ridges are part of the same manufactured top sheet.
    if (!m.level)
      for (let i = 0; i < 12; i++)
        m.box(
          finish,
          [0, y + h - 0.006, z + ((i + 0.5) / 12 - 0.5) * l],
          [2 * x - 0.297, 0.012, 0.056],
        );
    for (const e of sides)
      m.box(
        finish,
        [0, mid + e * (h / 2 - 0.061), z - length / 2 + 0.084],
        [2 * x - 0.161, 0.101, 0.117],
      );
  });
  t.proxy(id, at, [2 * x, h, length]);
  for (const s of sides) {
    wall(t, id, finish, s, x, mid, z, h - 0.221, l);
    plate(
      t,
      id + "." + flank(s) + ".plate",
      s,
      x - 0.021,
      mid + 0.238 * h,
      z - l * 0.311,
      0.312 * l,
      serial,
    );
    doors(t, id + ".door" + flank(s), s, x - 0.104, mid, z - length / 2 + 0.108, h - 0.213, finish);
    for (const e of sides) {
      const corner = id + "." + flank(s) + "." + endName(e);
      for (const k of sides) {
        const centre: V = [
          s * (x - 0.069),
          mid + k * (h / 2 - 0.067),
          z + e * (length / 2 - 0.083),
        ];
        if (t.p.containerCastings) {
          t.add(
            corner + (k < 0 ? ".foot" : ".head"),
            "Casting",
            centre,
            ["gear", "void"],
            (m) => {
              m.box("gear", centre, [0.138, 0.134, 0.166]);
              if (!m.level) {
                // Blackened socket mouths are small inset markings. The
                // surrounding casting is still a solid load bearing corner.
                m.box("void", [s * x, centre[1], centre[2]], [0.005, 0.047, 0.073]);
                m.box("void", [centre[0], centre[1], z + (e * length) / 2], [0.057, 0.045, 0.005]);
              }
            },
            1,
          );
        }
      }
      // A foot contacts both the platform or lower box and the post above.
      // Leave the pads in place when cast details disappear at distance.
      t.box(
        corner + ".lock",
        "Latch",
        "gear",
        [s * (x - 0.071), y - 0.021, z + e * (length / 2 - 0.107)],
        [0.107, 0.061, 0.109],
      );
    }
  }
}

/** @param t - Assigned intermodal wagon. @param floor - Loading datum.
 * Width and height describe individual boxes. A 42 mm lock thickness
 * separates stacked boxes, a 114 mm air gap separates adjacent door sets.
 * The highest possible corner lies 0.08 + 2(2.65 + 0.042) = 5.464 m above
 * the chassis, within the train's intermodal envelope. */
export function intermodal(t: Car, floor: number) {
  const { p, d } = t,
    pitch = (d.length - 0.145) / p.containerBays,
    h = p.containerHeight;
  const x = ((d.width / 2 - 0.046) * p.containerWidth) / 100;
  for (let i = 0; i < p.containerBays; i++) {
    const z = pitch * (i + 0.5 - p.containerBays / 2);
    for (let j = 0; j < p.containerTiers; j++) {
      const y = floor + 0.042 + j * (h + 0.042),
        id = "body.bay" + String(i) + "tier" + String(j);
      // Reserve four IDs per tier and eight per wagon, even when partially
      // populated. Changing the bay count leaves surviving markings stable.
      const serial = (8 * p.serial + 4 * j + i) % 10000;
      container(t, id, x, y, z, h, pitch - 0.114, paintFor(t, i + j * p.containerBays), serial);
    }
  }
}
