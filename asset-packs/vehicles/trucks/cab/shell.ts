import type { Truck, V } from "../mesh";
import type { Drawing, Patch } from "./profile";
import { detail, mix, move, panel } from "./profile";
import { screens, windowPanel } from "./glass";
import { press } from "./stamping";

/** @param p - Cab paint selectors. @returns Intervals for longitudinal
 * coach stripes in signed half-width. A centre gap of 11% distinguishes
 * twin racing stripes even at the narrowest graphic setting. */
export function bands({ p }: Truck) {
  const width = 0.08 + p.stripeWidth * 0.00245;
  return p.livery === "stripes"
    ? ([
        [-0.11 - width, -0.11],
        [0.11, 0.11 + width],
      ] as const)
    : p.livery === "band"
      ? ([[-width, width]] as const)
      : [];
}

/** @param t - Assembly. @param a - Shared cab profile.
 * @returns Nothing. Roll four corners upward from the rocker, bridge the
 * upper sides and end panels and close the top and floor. All corners
 * share identical station counts at the adjacent roof and rocker edges. */
export function shell(t: Truck, a: Drawing): void {
  const { p } = t;
  screens(t, a, 1);
  screens(t, a, -1);
  for (const e of [-1, 1]) {
    const front = e === 1,
      id = front ? "cab.firewall" : "cab.bulkhead";
    const out: V = [0, 0, e],
      at = a.end(e);
    t.add(id, "CabPanel", at(0, -0.5), ["cab", a.lower], (m) => {
      const n = detail(m, 18, 10, 4);
      panel(m, a.lower, out, at, -1, 1, -1, -0.48, n);
      panel(m, "cab", out, at, -1, 1, -0.48, 0, n);
    });
    t.add(id + ".header", "CabPanel", at(0, 1.5), [a.roofPaint], (m) => {
      panel(m, a.roofPaint, out, at, -1, 1, 1, 2, detail(m, 18, 10, 4), detail(m, 7, 4, 2));
    });
    for (const s of [-1, 1]) {
      const name = id + (s < 0 ? ".left" : ".right"),
        corner = a.corner(s, e);
      t.add(name, "CabCorner", corner(0.5, 0), [a.lower, "cab", a.roofPaint], (m) => {
        const n = detail(m, 8, 4, 2),
          normal: V = [s, 0, e];
        panel(m, a.lower, normal, corner, 0, 1, -1, -0.48, n);
        panel(m, "cab", normal, corner, 0, 1, -0.48, 0, n);
        panel(m, "cab", normal, corner, 0, 1, 0, 1, n, 2);
        panel(m, a.roofPaint, normal, corner, 0, 1, 1, 2, n, detail(m, 7, 4, 2));
      });
    }
  }
  for (const s of [-1, 1]) flank(t, a, s);
  const lower = a.section(-1),
    upper = a.section(2);
  const graphics = bands(t);
  // Close the horizontal ends as a rectangular middle and four circular
  // segments. The central insert replaces roof metal over its own footprint.
  for (const h of [-1, 2]) {
    const top = h === 2,
      { x, y, front, back } = top ? upper : lower;
    const id = top ? "cab.roof" : "cab.floor",
      paint = top ? a.roofPaint : "gunmetal";
    const out: V = [0, top ? 1 : -1, 0];
    const cover: Patch = (u, v) => [u * (x - a.radius), y, mix(back, front - a.bow * u * u, v)];
    const window = top && p.roof !== "solid";
    const half = p.roof === "glass" ? 0.57 : 0.4;
    t.add(
      id,
      top ? "RoofPanel" : "CabFloor",
      cover(0, 0.5),
      [paint, ...(top && graphics.length ? ["accent" as const] : [])],
      (m) => {
        for (const s of [-1, 1]) {
          // A narrow straight strip beside the crown spans both curved ends.
          panel(
            m,
            paint,
            out,
            (u, v) => [
              s * (x - a.radius + u * a.radius),
              y,
              mix(back + a.radius, front - a.radius - a.bow, v),
            ],
            0,
            1,
            0,
            1,
          );
          for (const e of [-1, 1]) {
            const n = detail(m, 8, 4, 2),
              at = a.corner(s, e);
            const c: V = [
              s * (x - a.radius),
              y,
              e < 0 ? back + a.radius : front - a.radius - a.bow,
            ];
            for (let i = 0; i < n; i++) m.face(paint, out, c, at(i / n, h), at((i + 1) / n, h));
          }
        }
        const cuts = [
          -1,
          ...(window ? [-half, half] : []),
          ...(top ? graphics.flat() : []),
          1,
        ].sort((u, v) => u - v);
        for (let i = 1; i < cuts.length; i++) {
          const l = cuts[i - 1],
            r = cuts[i];
          if (l === undefined || r === undefined) continue;
          const mid = (l + r) / 2,
            n = Math.max(1, Math.ceil((r - l) * detail(m, 10, 5, 2)));
          const finish = top && graphics.some(([u, v]) => u < mid && mid < v) ? "accent" : paint;
          if (window && Math.abs(mid) < half) {
            panel(m, finish, out, cover, l, r, 0, 0.37, n);
            panel(m, finish, out, cover, l, r, 0.72, 1, n);
          } else panel(m, finish, out, cover, l, r, 0, 1, n);
        }
      },
    );
    if (window) {
      const material = p.roof === "glass" ? "glass" : "gear";
      t.add(
        id + ".insert",
        p.roof === "glass" ? "Sunroof" : "RoofHatch",
        cover(0, 0.54),
        [material, "rubber"],
        (m) => {
          const w = half - 0.031,
            n = detail(m, 10, 6, 2);
          panel(m, material, out, cover, -w, w, 0.39, 0.7, n);
          panel(m, "rubber", out, cover, -w, w, 0.37, 0.39, n);
          panel(m, "rubber", out, cover, -w, w, 0.7, 0.72, n);
          panel(m, "rubber", out, cover, -half, -w, 0.37, 0.72);
          panel(m, "rubber", out, cover, w, half, 0.37, 0.72);
        },
      );
    }
  }
}

/** @param t - Powered unit. @param a - Resolved drawing.
 * @param s - Transverse sign. @returns Nothing. A separate crew row
 * consumes the second door bay. A berth always has its own rear wall,
 * even with a glazed crew compartment immediately in front of it. */
function flank(t: Truck, a: Drawing, s: number): void {
  const { p } = t,
    at = a.side(s),
    id = s < 0 ? "cab.left" : "cab.right",
    out: V = [s, 0, 0];
  t.add(id, "CabPanel", at(0.5, 1.5), [a.roofPaint], (m) => {
    for (const [l, r] of [
      [0, a.split],
      [a.split, 1],
    ] as const)
      panel(m, a.roofPaint, out, at, l, r, 1, 2, 1, detail(m, 7, 4, 2));
  });
  const rain = (u: number) => move(at(u, 1.32), s * 0.012, 0, 0);
  t.add(
    id + ".gutter",
    "RoofGutter",
    rain(0.5),
    [a.trim],
    (m) => {
      m.rod(a.trim, rain(0), rain(1), 0.014, detail(m, 8, 5, 4));
    },
    1,
  );
  const rear = p.doors === "four" ? a.room : a.split;
  if (rear > 0) {
    const glazed = p.sleeper && p.sleeperWindows;
    t.add(id + ".rear", "CabPanel", at(rear / 2, 0), ["cab", a.lower], (m) => {
      panel(m, a.lower, out, at, 0, rear, -1, -0.48);
      panel(m, "cab", out, at, 0, rear, -0.48, 0);
      if (!glazed) panel(m, "cab", out, at, 0, rear, 0, 1);
      else {
        panel(m, "cab", out, at, 0, rear, 0, 0.2);
        panel(m, "cab", out, at, 0, rear, 0.84, 1);
        panel(m, "cab", out, at, 0, 0.16 * rear, 0.2, 0.84);
        panel(m, "cab", out, at, 0.84 * rear, rear, 0.2, 0.84);
      }
    });
    if (glazed)
      windowPanel(
        t,
        id + ".rear.window",
        "SideWindow",
        (u, v) => at(rear * (0.16 + 0.68 * u), 0.2 + 0.64 * v),
        out,
        a.trim,
      );
  }
  door(t, a, s, id + ".frontDoor", a.split, 1, true);
  if (p.doors === "four") door(t, a, s, id + ".rearDoor", rear, a.split, false);
  if (p.cabStripe)
    t.add(id + ".stripe", "Pinstripe", at(0.5, -0.095), ["accent", "gear"], (m) => {
      const side: Patch = (u, v) => move(at(u, v), s * 0.003, 0, 0);
      panel(m, "accent", out, side, 0, 1, -0.139, -0.071);
      panel(m, "gear", out, side, 0, 1, -0.058, -0.045);
    });
}

/** @param t - Powered unit. @param a - Shared section.
 * @param s - Signed side. @param id - Stable leaf address.
 * @param left - Rear seam. @param right - Front seam.
 * @param front - Permit an additional vent pane and grab handle.
 * @returns Nothing. The side projection is affine between door seams.
 * A 6 mm gasket on each side is metal-free even at the coarsest level. */
function door(
  t: Truck,
  a: Drawing,
  s: number,
  id: string,
  left: number,
  right: number,
  front: boolean,
): void {
  const { p } = t,
    side = a.side(s),
    out: V = [s, 0, 0],
    width = (right - left) * a.sideLength;
  const at: Patch = (u, v) => side(mix(left, right, u), v);
  const gap = 0.006 / width,
    post = Math.min(0.19, a.pillar / width),
    last = 1 - post;
  const quarter = front && p.quarterGlass !== "none",
    division = p.quarterGlass === "vent" ? 0.749 : 0.585;
  const lead = quarter ? division - 0.019 : last;
  t.add(id, "Door", at(0.5, -0.4), ["cab", a.lower], (m) => {
    panel(m, a.lower, out, at, gap, 1 - gap, -0.976, -0.48);
    panel(m, "cab", out, at, gap, 1 - gap, -0.48, 0);
    panel(m, "cab", out, at, gap, 1 - gap, 0, 0.036);
    panel(m, "cab", out, at, gap, 1 - gap, 0.95, 1);
    panel(m, "cab", out, at, gap, post, 0.036, 0.95);
    panel(m, "cab", out, at, last, 1 - gap, 0.036, 0.95);
  });
  t.add(id + ".seam", "DoorSeal", at(0, -0.5), ["rubber"], (m) => {
    panel(m, "rubber", out, at, 0, gap, -1, 0);
    panel(m, "rubber", out, at, 1 - gap, 1, -1, 0);
    panel(m, "rubber", out, at, gap, 1 - gap, -1, -0.976);
    panel(m, "rubber", out, at, 0, gap, 0, 1);
    panel(m, "rubber", out, at, 1 - gap, 1, 0, 1);
  });
  const window =
    (l: number, r: number): Patch =>
    (u, v) =>
      at(mix(l, r, u), mix(0.036, 0.95, v));
  windowPanel(t, id + ".glass", "SideWindow", window(post, lead), out, a.trim);
  if (quarter) {
    t.add(id + ".post", "RoofPillar", at(division, 0.5), ["black"], (m) => {
      panel(m, "black", out, at, lead, division + 0.019, 0.036, 0.95);
    });
    windowPanel(t, id + ".ventGlass", "QuarterLight", window(division + 0.019, last), out, a.trim);
  }
  // Interior cards stop shy of the two door seals. An inboard pocket
  // and a horizontal lever give the opening real depth from the seat.
  const centre = at(0.5, -0.516),
    height = (a.belt - a.base) * 0.836;
  // A 41 mm lining needs a window regulator cavity behind the door skin.
  // Leaving only 1.5 mm made the lining flicker through the exterior at
  // the whole-train perspective distance. Keep 45 mm for the mechanism.
  const card = move(centre, -s * (0.045 + 0.041 / 2), 0, 0);
  t.add(
    id + ".card",
    "DoorCard",
    card,
    ["dash", "seat"],
    (m) => {
      press(m, "dash", card, [0.041, height, 0.927 * width], 0, 0.26);
      press(
        m,
        "seat",
        move(card, -s * 0.021, height * 0.134, 0),
        [0.025, height * 0.422, 0.778 * width],
        0,
        0.55,
      );
    },
    0,
  );
  t.box(
    id + ".card.pocket",
    "DoorPocket",
    "black",
    move(card, -s * 0.047, -height * 0.256, 0),
    [0.056, height * 0.222, 0.748 * width],
    0,
  );
  t.box(
    id + ".card.release",
    "DoorHandle",
    "chrome",
    move(card, -s * 0.042, height * 0.293, width * 0.205),
    [0.032, 0.024, Math.min(0.163, width * 0.285)],
    0,
  );
  const grip = Math.min(0.23, width * 0.28),
    handle = at(0.24, -0.245);
  const finish = p.handles === "chrome" ? "chrome" : p.handles === "flush" ? "cab" : "gear";
  t.add(
    id + ".pull",
    "DoorHandle",
    handle,
    ["black", finish],
    (m) => {
      press(m, "black", move(handle, s * 0.007, 0, 0), [0.024, 0.088, grip * 1.16], 0, 0.75);
      press(
        m,
        finish,
        move(handle, s * (p.handles === "flush" ? 0.02 : 0.032), 0.008, 0),
        [0.034, 0.035, grip],
        0,
      );
    },
    1,
  );
  for (const [i, h] of [-0.78, -0.25].entries()) {
    const pivot = at(0.965, h);
    t.add(
      id + ".hinge" + String(i),
      "DoorHinge",
      pivot,
      ["cab", "steel"],
      (m) => {
        m.box("cab", pivot, [0.024, 0.059, 0.077]);
        m.rod(
          "steel",
          move(pivot, s * 0.011, -0.037, 0.027),
          move(pivot, s * 0.011, 0.037, 0.027),
          0.012,
          8,
        );
      },
      0,
    );
  }
  if (front && p.grabRails) {
    const start = at(0.064, -0.63),
      end = at(0.064, -0.115);
    t.add(
      id + ".rail",
      "GrabRail",
      start,
      ["gear"],
      (m) => {
        const x = move(start, s * 0.068, 0, 0),
          y = move(end, s * 0.068, 0, 0);
        m.rod("gear", start, x, 0.016, 6);
        m.rod("gear", x, y, 0.016, 6);
        m.rod("gear", y, end, 0.016, 6);
      },
      1,
    );
  }
  if (p.doorVent) {
    const key = id + ".vent",
      v = at(0.74, -0.54),
      span = 0.27 * width;
    t.box(key, "SideVent", "void", v, [0.019, 0.158, span], 1);
    for (let i = 0; i < 4; i++)
      t.box(
        key + ".slat" + String(i),
        "VentLouvre",
        "gear",
        move(v, s * 0.017, 0.054 - i * 0.035, 0),
        [0.018, 0.014, span],
        0,
      );
  }
}
