import type { Vec3 } from "@scenurgy/contracts";
import { fraction } from "../plan/search";
import { epsilon, offset, tau } from "../plan/spatial";
import type { Cell } from "../plan/spatial";
import { customWindow, windowBay } from "./window";
import { opening } from "./opening";
import { serviceBay, lamp } from "./services";
import { shift, sub, up } from "./surface";
import type { Skin, Paint } from "./surface";

/** @param skin - Owning module. @param id - Bay occurrence. @param a - Start
 * on edge. @param yaw - Tangent. @param w - Chord length. @param h - Clear
 * room height. @returns Wall with an actual aperture and separate glazing.
 * Edges are ordered in increasing XZ angle, so +lateral is inward. */
function wall(skin: Skin, id: string, a: Vec3, yaw: number, w: number, h: number, index: number) {
  const f = skin.style;
  const p = (x: number, y: number, z = 0) => offset(a, yaw, x * w, z, y * h);
  const plate = (name: string, paint: Paint, x: number, y: number, X: number, Y: number) => {
    skin.quad(id + "." + name, paint, p(x, y), p(X, y), p(X, Y), p(x, Y), true);
  };
  const glass = fraction(skin.seed, skin.prefix + id + "glass") < f.windows && w > 0.34;
  const adapted = glass && customWindow(f);
  if (adapted) windowBay(skin, id, index, p, [0, 1], w, h);
  else if (glass) {
    plate("sill", "wall", 0, 0, 1, 0.24);
    plate("lintel", "wall", 0, 0.8, 1, 1);
    plate("left", "wall", 0, 0.24, 0.1, 0.8);
    plate("right", "wall", 0.9, 0.24, 1, 0.8);
    plate("pane", "glass", 0.1, 0.24, 0.9, 0.8);
    if (skin.lod < 2)
      for (const [i, v] of [0.24, 0.8].entries())
        skin.box(id + ".frame." + String(i), "rib", p(0.5, v, 0.05), yaw, w, 0.106, 0.095);
  } else {
    plate("lining", "wall", 0, 0, 1, 1);
    if (w > 0.38)
      serviceBay(skin, id, p(0, 0.125), p(1, 0.125), p(1, 0.84), p(0, 0.84), yaw, -1, false);
  }
  if (skin.lod < 2) {
    skin.box(id + ".skirt", "rib", p(0.5, 0.048, 0.04), yaw, w, 0.085, h * 0.096);
    skin.box(id + ".header", "rib", p(0.5, 0.928, 0.04), yaw, w, 0.095, h * 0.144);
    if (f.guidance > 0)
      skin.box(id + ".guide", "light", p(0.5, 0.08, 0.09), yaw, w * f.guidance, 0.014, 0.03);
    if (f.ribs > 0 && w > 0.3 && !adapted) {
      skin.box(
        id + ".stanchion",
        "rib",
        p(0.05, 0.5, 0.07),
        yaw,
        Math.min(w * 0.17, f.trim * 1.6),
        f.trim * 2,
        h,
      );
      if (
        skin.lod === 0 &&
        f.lamps > 0 &&
        fraction(skin.seed, skin.prefix + id + "wallLight") >= f.damage
      )
        skin.box(
          id + ".beacon",
          "light",
          p(0.05, 0.654, 0.078 + f.trim),
          yaw,
          Math.min(w * 0.054, 0.049),
          0.02,
          Math.min(1.4, h * 0.31),
        );
    }
    if (skin.lod === 0) {
      for (let j = 0; j < f.overhead; j++) {
        const y = 0.875 + (j * 0.105) / Math.max(1, f.overhead - 1);
        skin.pipe(
          id + ".headerPipe." + String(j),
          j % 2 ? "steel" : "pipe",
          p(0, y, 0.17),
          p(1, y, 0.17),
          Math.min(f.radius, (h * 0.055) / Math.max(1, f.overhead)),
          6,
        );
      }
      if (f.stone > 0 && !glass)
        for (let k = 0; k < 7; k++) {
          const bump = 0.05 + 0.14 * f.stone * fraction(skin.seed, id + String(k));
          skin.box(
            id + ".ashlar." + String(k),
            "wall",
            p(0.53, 0.173 + k * 0.097, bump * 0.5),
            yaw,
            w * 0.88,
            bump,
            h * 0.09,
          );
        }
    }
  }
}
/** @param s - Writer. @param id - Circular fixture. @param center -
 * Horizontal centre at target elevation. @param r - Radius. @param w -
 * Rim width. @param paint - Finish. @param gap - Missing fraction per
 * segment. @returns Horizontal annular trim. */
function annulus(s: Skin, id: string, center: Vec3, r: number, w: number, paint: Paint, gap = 0) {
  const n = [64, 32, 16][s.lod] ?? 16;
  for (let i = 0; i < n; i++) {
    const a = (i * tau) / n,
      b = ((i + 1 - gap) * tau) / n;
    s.quad(
      id,
      paint,
      offset(center, a, r),
      offset(center, b, r),
      offset(center, b, r - w),
      offset(center, a, r - w),
    );
  }
}
/** @param skin - Material and address scope. @param c - Fitted convex room.
 * @returns Exact floor/roof fan, clipped portal surrounds, wall panels
 * and concentric built-in illumination. No loose props or furniture. */
export function chamber(skin: Skin, c: Cell) {
  const f = skin.style,
    h = c.height,
    roof = shift(c.at, up, h),
    edges = c.outline;
  let radius = Infinity;
  for (const [i, [x, z]] of edges.entries()) {
    const q = edges[(i + 1) % edges.length];
    if (!q) throw new RangeError("Open room");
    const a: Vec3 = [x, c.at[1], z],
      b: Vec3 = [q[0], c.at[1], q[1]],
      yaw = Math.atan2(q[1] - z, q[0] - x);
    const A = shift(a, up, h),
      B = shift(b, up, h),
      len = Math.hypot(...sub(a, b));
    skin.tri("floor", "deck", c.at, b, a, true);
    skin.tri("ceiling", "wall", roof, A, B, true);
    const sep = (p: Vec3) => Math.cos(yaw) * (p[2] - z) - Math.sin(yaw) * (p[0] - x);
    radius = Math.min(radius, sep(c.at));
    const port = c.ports.find(
      (p) => Math.abs(sep(p.at)) < epsilon && Math.abs(Math.cos(yaw - p.yaw)) < epsilon,
    );
    if (port) {
      opening(skin, port, a, b, h);
      continue;
    }
    const n = Math.max(1, Math.ceil(len / f.bay));
    for (let j = 0; j < n; j++)
      wall(
        skin,
        "face." + String(i) + ".bay." + String(j),
        offset(a, yaw, (j * len) / n),
        yaw,
        len / n,
        h,
        i + j,
      );
    if (skin.lod < 2 && len > 0.45) {
      const centre = offset(a, yaw, len / 2, 0.41, 0.006);
      skin.box("face." + String(i) + ".track", "rib", centre, yaw, len * 0.92, 0.11, 0.009);
      if (f.guidance > 0)
        skin.box(
          "face." + String(i) + ".wayfinding",
          "light",
          shift(centre, up, 0.006),
          yaw,
          len * 0.9 * f.guidance,
          0.026,
          0.004,
        );
    }
  }
  if (!Number.isFinite(radius) || radius < 0.7) throw new RangeError("No hub clearance");
  const n = f.rings;
  for (let i = 0; i < n; i++) {
    const r = radius * (0.24 + (0.58 * (i + 1)) / n),
      id = "halo." + String(i);
    annulus(skin, id + ".channel", shift(roof, up, -0.066), r, Math.min(0.31, r * 0.14), "rib");
    annulus(
      skin,
      id + ".emitter",
      shift(roof, up, -0.077),
      r * 0.969,
      Math.min(0.09, r * 0.047),
      "light",
      0.075,
    );
    if (skin.lod < 2) {
      annulus(skin, id + ".floorSeam", shift(c.at, up, 0.008), r, Math.min(0.12, r * 0.06), "rib");
      if (f.guidance > 0)
        annulus(
          skin,
          id + ".inlay",
          shift(c.at, up, 0.009),
          r - 0.02,
          Math.min(0.033, r * 0.021),
          i % 2 ? "accent" : "light",
          0.12,
        );
    }
  }
  const count = f.lamps * Math.max(2, Math.ceil((tau * radius) / f.bay / 3));
  for (let i = 0; i < count; i++) {
    const yaw = (tau * i) / count;
    lamp(
      skin,
      "lamp." + String(i),
      offset(roof, yaw, radius * 0.61, 0, -0.127),
      yaw,
      radius * 0.28,
      Math.min(0.6, 0.7 * f.lightWidth, (radius * 2.4) / count),
    );
  }
  if (skin.lod === 0) {
    const n = Math.max(6, Math.floor((tau * radius) / (f.bay * 0.75)));
    for (let i = 0; i < n; i++) {
      const yaw = (tau * i) / n;
      skin.box(
        "radial." + String(i),
        "rib",
        offset(c.at, yaw, radius * 0.565, 0, 0.003),
        yaw,
        radius * 0.7,
        0.016,
        0.004,
      );
    }
  }
}
