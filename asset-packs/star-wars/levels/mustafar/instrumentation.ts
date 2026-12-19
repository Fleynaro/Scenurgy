import {
  type Frame,
  dir,
  scale,
  shift,
  beam,
  sides,
  rightAngle,
  Y,
  type Shop,
  type Vec3,
  type Coat,
} from "./craft";
import type { Settings } from "./recipe";

/** Projection surfaces consist of emitting marks, not the lamp's light
 * painted onto the wall. Each scan line is one quad in the same draw as
 * every other trace of that colour. Datums are normalised to the housing. */
export function chart(w: Shop, id: string, f: Frame, width: number, height: number, blue = false) {
  const sx = dir(f.yaw),
    normal = dir(f.yaw + rightAngle);
  const p = (x: number, y: number, d: number) => f.at(width * x, height * y, d);
  const ink = blue ? "blue" : "warm";
  const line = (
    label: string,
    coat: Coat,
    x: number,
    y: number,
    u: number,
    v: number,
    d = 0.011,
  ) => {
    w.panel(
      id + label,
      "screen",
      coat,
      p(x, y, d),
      scale(sx, (width * u) / 2),
      scale(Y, (height * v) / 2),
      normal,
    );
  };
  w.box(
    id,
    "frame",
    "alloy",
    f.at(0, 0, -0.061),
    [width + 0.129, height + 0.13, 0.108],
    false,
    f.yaw,
  );
  w.panel(
    id + ".face",
    "screen",
    "ink",
    f.origin,
    scale(sx, width / 2),
    scale(Y, height / 2),
    normal,
  );
  line(".header", ink, -0.167, 0.425, 0.603, 0.024);
  line(".footer", ink, 0, -0.43, 0.932, 0.019);
  const station = p(-0.11, -0.007, 0.018),
    rad = height * 0.316;
  const ring = (a: number, x: number, y: number, d: number) =>
    shift(shift(shift(station, sx, rad * x * Math.cos(a)), Y, rad * y * Math.sin(a)), normal, d);
  const n = [32, 20, 12][w.lod] ?? 12;
  for (let i = 0; i < n; i++) {
    const a = (2 * Math.PI * i) / n,
      b = (2 * Math.PI * (i + 1)) / n;
    // The chart centre is retained even at Far. Its flattened paths and
    // instrument legend only exist when their separation is resolvable.
    for (let j = 0; j <= (w.lod ? 1 : 3); j++) {
      const x = j === 1 ? 0.43 : 1,
        y = j === 2 ? 0.38 : 1;
      const r = j === 3 ? 1.16 : 1;
      if (j === 3 && i % 4 === 0) continue;
      const pt = (a: number, k: number) => ring(a, x * (r + k), y * (r + k), j * 0.002);
      w.facet(
        id + ".dial." + String(j),
        "screen",
        j % 2 ? "accent" : ink,
        normal,
        pt(a, 0),
        pt(b, 0),
        pt(b, 0.039),
        pt(a, 0.039),
      );
    }
  }
  const nRows = [14, 7, 3][w.lod] ?? 3;
  for (let i = 0; i < nRows; i++) {
    const x = 0.049 + (0.117 * ((i * 31 + 7) % 13)) / 12,
      y = 0.331 - (i * 0.679) / nRows;
    line(".numbers", i % 4 ? ink : "accent", 0.407 - x / 2, y, x, 0.017);
    line(".status", i % 5 ? ink : "lamp", 0.443, y, 0.013, 0.019);
    if (!w.lod) line(".bars", i % 3 ? ink : "accent", -0.435, y, 0.037 + (i % 4) * 0.011, 0.026);
  }
  if (!w.lod)
    for (let i = 0; i < 26; i++) {
      const u = ((i * 13 + 3) % 29) / 29 - 0.5,
        v = ((i * 19 + 1) % 31) / 31 - 0.5;
      line(".stars", i % 3 ? ink : "lamp", u * 0.459 - 0.078, v * 0.689, 0.005, 0.015, 0.031);
    }
}

/** Upright service casings alternate between a front rail and a mechanism
 * recess. The profiles angle toward the window and never protrude more than
 * 39 cm inside the room. Cable runs keep the dry floor unobstructed. */
export function returns(w: Shop, id: string, f: Frame, c: Settings, width: number) {
  const normal = dir(f.yaw + rightAngle);
  const side = dir(f.yaw);
  const len = width / 2;
  w.box(id, "panel", "frame", f.at(0, 0.528, 0.13), [width, 1.06, 0.31], false, f.yaw);
  beam(
    w,
    id + ".chamfer",
    "plate",
    "alloy",
    f.at(0, 1.045, 0.194),
    scale(side, len),
    shift(scale(Y, 0.128), normal, -0.109),
    scale(normal, 0.066),
  );
  if (w.lod === 2) return;
  const count = Math.max(2, Math.floor((width / 2.1) * c.shellFins));
  for (let i = 0; i < count; i++) {
    const x = ((i - (count - 1) / 2) * width) / count,
      prefix = id + ".rib." + String(i);
    w.box(
      prefix,
      "frame",
      "wall",
      f.at(x, 0.504, 0.317),
      [(width / count) * 0.544, 0.865, 0.146],
      false,
      f.yaw,
    );
    if (!w.lod) {
      w.box(
        prefix + ".intake",
        "grille",
        "ink",
        f.at(x, 0.532, 0.391),
        [(width / count) * 0.347, 0.68, 0.034],
        false,
        f.yaw,
      );
      w.box(
        prefix + ".lamp",
        "light",
        i % 3 ? "warm" : "accent",
        f.at(x, 0.862, 0.415),
        [(width / count) * 0.19, 0.026, 0.021],
        false,
        f.yaw,
      );
    }
  }
}

/** Service piping follows the same shoulder as the arch, not a free-floating
 * line through the threshold. The envelope's removable ceiling owns it. */
export function loom(w: Shop, x: number, z: number, count: number) {
  if (w.lod === 2) return;
  for (const s of sides) {
    const id = s < 0 ? "roof.bundleLeft" : "roof.bundleRight";
    for (let j = 0; j < (w.lod ? 1 : 3); j++) {
      const u = s * (0.66 * x + 0.18 * j),
        y = 4.292 - 0.06 * Math.cos(j * 1.6);
      w.tube(
        id + ".run." + String(j),
        "pipe",
        j === 1 ? "alloy" : "frame",
        [u, y, -z],
        [u, y, z],
        j === 0 ? 0.114 : 0.063,
        w.lod ? 5 : 9,
      );
    }
    for (let i = 0; i < count; i++) {
      const v = ((i - (count - 1) / 2) * 2 * z) / count;
      w.box(
        id + ".shoe." + String(i),
        "frame",
        "alloy",
        [s * (0.66 * x + 0.136), 4.34, v],
        [0.69, 0.421, 0.093],
      );
    }
  }
}

/** Split gate wings are visually layered. The clear mechanical pocket
 * remains outside the walking aisle and the light is an actual aperture. */
export function hood(w: Shop, id: string, f: Frame, width: number, c: Settings) {
  const u = width / 2 + 0.177,
    h = 3.37;
  const sx = dir(f.yaw),
    nz = dir(f.yaw + rightAngle);
  for (const s of sides) {
    const label = id + (s > 0 ? ".east" : ".west");
    const boot = f.at(s * (u - 0.05), 0.907, 0),
      tip = f.at(s * (u + 0.42), h, 0);
    const v: Vec3 = scale(shift(tip, boot, -1), 0.5);
    const mid = scale(shift(boot, tip), 0.5);
    w.box(label, "frame", "frame", f.at(s * u, 0.56, 0), [0.56, 1.12, 0.96], false, f.yaw);
    beam(w, label + ".rake", "plate", "wall", mid, scale(sx, 0.235), v, scale(nz, 0.49));
    beam(
      w,
      label + ".line",
      "light",
      "warm",
      shift(mid, nz, 0.501),
      scale(sx, 0.052),
      scale(v, 0.925),
      scale(nz, 0.025),
    );
    if (!w.lod)
      for (let i = 0; i < c.shellFins; i++) {
        const at = shift(shift(mid, nz, 0.508), v, (2 * (i + 0.5)) / c.shellFins - 1);
        w.box(
          label + ".shutter." + String(i),
          "grille",
          "alloy",
          shift(at, sx, s * 0.143),
          [0.075, 0.112, 0.185],
          false,
          f.yaw,
        );
      }
  }
  w.box(
    id + ".beam",
    "frame",
    "frame",
    f.at(0, 3.594, 0),
    [width + 1.83, 0.48, 1.03],
    false,
    f.yaw,
  );
  w.box(
    id + ".emitter",
    "light",
    "warm",
    f.at(0, 3.34, 0),
    [width - 0.31, 0.07, 0.122],
    false,
    f.yaw,
  );
  if (!w.lod)
    for (let j = 0; j < 14; j++)
      w.box(
        id + ".slot." + String(j),
        "grille",
        "alloy",
        f.at(((j - 6.5) * width) / 15, 3.62, 0.543),
        [width / 23, 0.23, 0.114],
        false,
        f.yaw,
      );
}
