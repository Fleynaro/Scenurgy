import type { Aircraft, V } from "../mesh";
import { stations } from "./profile";
import { lod, mix, point } from "./skin";

/** Seven-stroke digit masks in clockwise order from the top bar,
 * then the middle. These masks are drawing instructions for a stencil.
 * No external font or image is required by an offline worker. */
const digits = [63, 6, 91, 79, 102, 109, 125, 7, 127, 111] as const;
/** @param a - Layout. Form a four-digit registration on each aft shoulder.
 * The seed affects only the inscription. Direction reverses across the
 * centreline so reading the other side never gives a mirrored number. */
function registration(a: Aircraft) {
  const { p } = a,
    { barrel, tail } = stations(p);
  const t = mix(barrel, tail, 0.83),
    pitch = Math.min(
      (tail - barrel) * 0.059,
      ((0.036 + p.registrationSize * 0.00125) * p.height) / p.length,
    );
  const q = 0.61,
    half = 0.027 + 0.00059 * p.registrationSize;
  const serial = String(Math.abs(Math.floor(a.seed)) % 10000).padStart(4, "0");
  for (const side of [-1, 1] as const) {
    const id = side === 1 ? "body.rightCode" : "body.leftCode";
    a.add(
      id,
      "RegistrationMark",
      point(a, side, t, q),
      [p.registrationInk],
      (m) => {
        for (let i = 0; i < 4; i++) {
          const bits = digits[Number(serial[i])] ?? 0;
          for (let j = 0; j < 7; j++) {
            if (!(bits & (1 << j))) continue;
            const hor = j === 0 || j === 3 || j === 6;
            const x = hor ? 0 : j < 3 ? 0.299 : -0.299,
              y = j === 6 ? 0 : j === 0 ? 1 : j === 3 ? -1 : j === 1 || j === 5 ? 0.5 : -0.5;
            // Horizontal strokes span 60% of pitch. Vertical strokes stop
            // just shy of the bars to avoid two coplanar hits at a corner.
            m.grid(
              p.registrationInk,
              1,
              hor ? 1 : 2,
              (u, v) =>
                point(
                  a,
                  side,
                  t + side * pitch * (i - 1.5 + x + (u - 0.5) * (hor ? 0.7 : 0.1)),
                  q + half * (y + (v - 0.5) * (hor ? 0.175 : 0.78)),
                  0.0025,
                ),
              () => [side, 0.75, 0],
            );
          }
        }
      },
      1,
    );
  }
}
/** @param a - Assembly. A light car is suspended immediately below the
 * envelope. Omit entire wall cells for its windows. Side posts and the
 * upper/lower rails share stock while each glass insert keeps a slot. */
function gondola(a: Aircraft) {
  const { p, d } = a;
  const y = d.cy - d.h * 1.16,
    w = 0.24 * d.r,
    h = 0.16 * d.h,
    l = (p.length * p.gondolaLength) / 100;
  const z = d.z(0.44);
  a.add("gondola", "Gondola", [0, y, z], ["skin", "accent"], (m) => {
    m.box("skin", [0, y + 0.85 * h, z], [2 * w, 0.42 * h, l]);
    m.box("accent", [0, y - 0.71 * h, z], [w * 2, h * 0.58, l]);
    for (const sign of [-1, 1])
      m.box("skin", [0, y, z + sign * l * 0.47], [2 * w, h * 1.53, l * 0.06]);
  });
  for (const side of [-1, 1] as const) {
    const name = "gondola." + (side < 0 ? "left" : "right");
    if (!p.gondolaWindows) {
      a.box(name + "Panel", "CabinPanel", "skin", [side * w, y, z], [w * 0.03, h * 1.4, l * 0.88]);
      continue;
    }
    const pitch = (0.88 * l) / p.gondolaWindows;
    for (let i = 0; i < p.gondolaWindows; i++) {
      const at: V = [side * w, y + 0.1 * h, z + 0.44 * l - (i + 0.5) * pitch];
      const id = name + "Light" + String(i);
      a.add(id, "WindowFrame", at, ["skin"], (m) => {
        for (const sign of [-1, 1])
          m.box(
            "skin",
            [at[0], at[1], at[2] + sign * pitch * 0.445],
            [w * 0.046, h * 1.12, pitch * 0.11],
          );
      });
      a.add(id + ".pane", "SideWindow", at, ["glass"], (m) => {
        m.grid(
          "glass",
          1,
          1,
          (u, v) => [at[0], at[1] + h * (v - 0.5) * 1.08, at[2] + pitch * (u - 0.5) * 0.78],
          () => [side, 0, 0],
        );
      });
    }
  }
}
/** @param a - Resolved assembly. Roof aerials follow measured skin
 * height. Embed the feet slightly so no gap opens at coarse resolution. */
export function fittings(a: Aircraft) {
  const { p, d } = a,
    { barrel, tail } = stations(p);
  if (p.registration) registration(a);
  if (p.gondola) gondola(a);
  const gauge = Math.min(d.h * 0.071, p.length * 0.018);
  if (p.roofBeacon) {
    const at: V = [0, d.cy + d.h, d.z(mix(barrel, tail, 0.39))];
    a.add(
      "body.beacon",
      "Beacon",
      at,
      ["red"],
      (m) => {
        m.rod(
          "red",
          [0, at[1] - 0.1 * gauge, at[2]],
          [0, at[1] + 0.51 * gauge, at[2]],
          gauge * 0.53,
          lod(m, 12, 8, 5),
        );
      },
      1,
    );
  }
  for (let i = 0; i < p.roofAerials; i++) {
    const z = d.z(mix(barrel, tail, (i + 0.5) / p.roofAerials)),
      at: V = [0, d.cy + d.h, z];
    a.add(
      "body.aerial" + String(i),
      "Antenna",
      at,
      ["skin"],
      (m) => {
        m.beam(
          "skin",
          [0, at[1] - 0.25 * gauge, z],
          [0, at[1] + 1.36 * gauge, z - 0.81 * gauge],
          gauge * 0.23,
          gauge * 1.19,
        );
      },
      1,
    );
  }
}
