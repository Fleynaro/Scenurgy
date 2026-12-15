import { sides, X, Z } from "../workshop/stock";
import { variation } from "../workshop/settings";
import type { Frame } from "./frame";
import { ruralAccess } from "./profile";

/** @param f - One occupied exterior. The long ridge runs down the plot,
 * not along the lane. A lateral cross-passage faces the yard, not the
 * neighbour. The stable has a lower roof and a wider divided door.
 * Neither shut leaf claims a playable room behind it. */
export function hall(f: Frame) {
  const p = f.p,
    shed = p.kind === "byre";
  const wall = p.width / 2 - 0.49,
    end = p.depth / 2 - 0.36,
    run = p.width / 2 - 0.16;
  const access = ruralAccess(p),
    near = p.doorRight ? 1 : -1;
  const h = p.eaves,
    high = h + p.rise,
    bearing = high - (p.rise * wall) / run - 0.055;
  const board = p.boarded ? "rail" : "lime";
  const detail = p.detail;
  f.box("sole.wall", "sole", [0, 0.215, 0], [2 * wall + 0.09, 0.43, 2 * end + 0.09]);
  f.box("room.wall", board, [0, (bearing + 0.43) / 2, 0], [2 * wall, bearing - 0.43, 2 * end]);
  f.member("gable.infill", board, [0, bearing - 0.01, 0], [0, high - 0.035, 0], 2 * wall, 2 * end, {
    end: [0.045, 2 * end],
  });
  f.box(
    "ridge.weather",
    p.snow > 0.5 ? "snow" : "straw",
    [0, high + 0.085, 0],
    [0.38, 0.24, p.depth - 0.06],
  );
  for (const k of sides) {
    const side = k > 0 ? "right" : "left",
      x = wall * k,
      z = k * end;
    f.member("thatch." + side, "thatch", [0, high, 0], [k * run, h, 0], p.depth - 0.11, 0.25, {
      across: Z,
    });
    f.box(
      "eave." + side,
      "thatch",
      [k * (run - 0.095), h - 0.054, 0],
      [0.22, 0.24, p.depth - 0.14],
    );
    f.box("plate." + side, "post", [x, h - 0.16, 0], [0.15, 0.19, 2 * end + 0.14]);
    f.box("tie." + side, "post", [0, h - 0.135, z], [2 * wall + 0.15, 0.19, 0.14]);
    f.box("king." + side, "post", [0, h + p.rise * 0.48, z], [0.14, p.rise, 0.14]);
    for (const sign of sides) {
      const id = side + (sign === 1 ? ".east" : ".west");
      f.box("corner." + id, "post", [sign * wall, h * 0.5, z], [0.16, h, 0.16]);
      f.member(
        "cruck." + id,
        "post",
        [sign * wall, bearing - 0.01, z + k * 0.041],
        [0, high - 0.05, z + k * 0.041],
        0.13,
        0.14,
        { across: Z },
      );
      if (detail > 0.18) {
        f.member(
          "strut." + id,
          "rail",
          [sign * wall * 0.81, h - 0.12, z + k * 0.03],
          [sign * wall * 0.35, h + 0.48 * p.rise, z + k * 0.03],
          0.095,
          0.095,
          { across: Z, last: 1 },
        );
        f.member(
          "brace." + id,
          "post",
          [sign * wall, h * 0.34, z],
          [sign * wall * 0.53, h - 0.18, z],
          0.11,
          0.11,
          { across: Z, last: 1 },
        );
      }
    }
    // A row of small shuttered apertures, never glazed shop fronts.
    const bays = shed ? 2 : Math.max(3, Math.floor(p.depth / 2.85));
    for (let i = 1; i < bays; i++) {
      const s = end * ((2 * i) / bays - 1);
      if (k === near && Math.abs(s) < access.width / 2 + 0.25) continue;
      f.box(side + ".stud." + String(i), "post", [x, h * 0.5, s], [0.11, h, 0.12], { last: 1 });
    }
    for (const a of sides) {
      const target = side + (a < 0 ? ".rear" : ".front"),
        along = a * end * 0.57;
      if (shed && a === -1) continue;
      const centre = h * 0.66,
        span = shed ? 0.49 : 0.78,
        win = shed ? 0.36 : 0.73;
      f.box("slit." + target, "shutter", [x + k * 0.058, centre, along], [0.06, win, span]);
      for (const sign of sides)
        f.box(
          "casement." + target + "." + (sign > 0 ? "above" : "below"),
          "willow",
          [x + k * 0.093, centre + sign * win * 0.5, along],
          [0.1, 0.076, span + 0.17],
          { last: 1 },
        );
      if (!shed && detail > 0) {
        f.box("mullion." + target, "willow", [x + k * 0.102, centre, along], [0.06, win, 0.072], {
          last: 1,
        });
        f.box(
          "open." + target,
          "rail",
          [x + k * 0.092, centre, along + a * (span * 0.76 + 0.054)],
          [0.065, win, 0.46 * span],
          { last: 1 },
        );
      }
    }
    f.box(
      "gable.vent." + side,
      "shutter",
      [0, h * 0.65, z + k * 0.075],
      [shed ? 0.49 : 0.64, 0.54, 0.055],
    );
    if (detail > 0) {
      f.box(
        "gable.ledge." + side,
        "rail",
        [0, h * 0.65 - 0.28, z + k * 0.098],
        [0.85, 0.073, 0.17],
        { last: 1 },
      );
      for (let i = 0; i < 3; i++)
        f.box(
          "gable.bars." + side + "." + String(i),
          "willow",
          [(i - 1) * 0.19, h * 0.65, z + k * 0.111],
          [0.04, 0.55, 0.04],
          { last: 0 },
        );
      const n = Math.round(p.depth * 0.78);
      for (let i = 0; i < n; i++) {
        const from = (i + 0.5) / n - 0.5;
        const dark = variation(p.layoutSeed, side + String(i)) < 0.35;
        f.box(
          "bind." + side + "." + String(i),
          dark ? "thatch" : "straw",
          [k * (run - 0.1), h - 0.153, from * (p.depth - 0.23)],
          [
            0.18,
            0.072 + 0.084 * variation(p.layoutSeed, "tip" + String(i)),
            ((p.depth - 0.25) / n) * 0.92,
          ],
          { last: 0 },
        );
      }
      // Wattle roof lashings and thatch seams follow the rake on both sides.
      for (let i = 1; i <= 3; i++) {
        const t = i * 0.24;
        f.box(
          "course." + side + "." + String(i),
          p.snow > 0.42 ? "snow" : "straw",
          [k * (run * t + 0.061), high - t * p.rise + 0.097, 0],
          [0.084, 0.091, p.depth - 0.15],
          { last: 1 },
        );
      }
    }
  }
  const aperture = access.width,
    doorH = Math.min(h - 0.255, 1.91),
    doorX = access.entrance.x;
  f.box("entry.closed", "shutter", [doorX, doorH / 2, 0], [0.095, doorH, aperture]);
  for (const k of sides) {
    const tag = k > 0 ? "front" : "back";
    f.box(
      "entry.jamb." + tag,
      "post",
      [doorX, doorH / 2, k * (aperture / 2 + 0.065)],
      [0.16, doorH, 0.135],
    );
    f.box(
      "entry.hinge." + tag,
      "willow",
      [doorX + near * 0.065, doorH * (k > 0 ? 0.81 : 0.23), 0],
      [0.06, 0.09, aperture],
      { last: 1 },
    );
  }
  f.box("entry.lintel", "post", [doorX, doorH + 0.063, 0], [0.175, 0.145, aperture + 0.38]);
  if (detail > 0) {
    const n = shed ? 8 : 5;
    for (let i = 0; i < n; i++)
      f.box(
        "entry.leaf." + String(i),
        "rail",
        [doorX + near * 0.045, doorH / 2, ((i + 0.5) / n - 0.5) * aperture],
        [0.026, doorH - 0.012, aperture / n - 0.016],
        { last: 0 },
      );
    if (!shed)
      f.member(
        "entry.diagonal",
        "willow",
        [doorX + near * 0.061, 0.48, -aperture * 0.42],
        [doorX + near * 0.061, doorH * 0.79, aperture * 0.42],
        0.065,
        0.12,
        { across: X, last: 1 },
      );
    else
      f.box("entry.rebate", "post", [doorX + near * 0.067, doorH / 2, 0], [0.06, doorH, 0.084], {
        last: 1,
      });
  }
}
