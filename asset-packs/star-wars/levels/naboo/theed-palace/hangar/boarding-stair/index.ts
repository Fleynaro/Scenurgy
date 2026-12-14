import type { Vec3 } from "@scenurgy/contracts";
import { frame, type Masonry } from "../surface";

/** @param w - Active assembly. @param id - Stair occurrence. @param datum -
 * Floor projection of the *upper* sill. @param yaw - Direction down the
 * flight from +X, radians. The stair can therefore serve an unrelated door;
 * the ship's hatch coordinates live only in the assembly plan. */
export function boardingStair(w: Masonry, id: string, datum: Vec3, yaw = 0) {
  w.section = "stair";
  const c = w.c,
    H = c.stairHeight,
    W = c.stairWidth,
    L = c.landing,
    R = c.stairRun;
  const at = (x: number, y: number, z = 0) => frame(datum, yaw, x, y, z);
  const run = R / c.steps,
    rise = H / c.steps;
  w.box(id + ".landing", "gold", at(L / 2, H - 0.071), [L, 0.142, W], yaw, true);
  for (let i = 0; i < c.steps; i++) {
    // The final riser meets the floor, rather than ending one tread high.
    const x = L + (i + 0.5) * run,
      y = H - i * rise,
      key = id + ".tread." + String(i);
    w.box(key, "edge", at(x, y - 0.038), [run, 0.076, W], yaw, true);
    if (w.lod !== 2)
      w.box(key + ".mat", "collar", at(x, y + 0.004), [run * 0.78, 0.008, W * 0.84], yaw);
    if (w.lod === 0)
      for (const sign of [-1, 1])
        w.box(
          key + ".grip",
          "shaft",
          at(x + sign * run * 0.19, y + 0.01),
          [0.014, 0.004, W * 0.82],
          yaw,
        );
  }
  for (const sign of [-1, 1]) {
    const root = id + (sign === 1 ? ".right" : ".left"),
      z = sign * (W / 2 - 0.035);
    // A shear from the lower foot to the landing keeps both end cuts square.
    w.box(
      root + ".stringer",
      "gold",
      at(L + R / 2, H / 2, z),
      [run + 0.15, H, 0.075],
      yaw,
      true,
      -R,
    );
    w.box(root + ".base", "edge", at(L + R - 0.46, 0.06, z), [1.22, 0.12, 0.12], yaw, true);
    if (w.lod !== 2) {
      w.tube(
        root + ".strut",
        "shaft",
        at(L + R - 0.98, 0.12, z),
        at(L + 0.8 * R, 0.24 * H, z),
        0.054,
      );
      w.tube(
        root + ".brace",
        "gold",
        at(L + R - 0.98, 0.12, z),
        at(L + 0.48 * R, 0.5 * H, z),
        0.036,
      );
      for (let j = 0; j < 2; j++) {
        const x = L + R - 0.92 + j * 0.92;
        w.tube(
          root + ".roller." + String(j),
          "dark",
          at(x, 0.105, z - 0.073),
          at(x, 0.105, z + 0.073),
          0.105,
        );
      }
    }
    if (c.handrails) {
      const rail = root + ".rail";
      w.tube(rail, "gold", at(L, H + 0.89, z), at(L + R, 0.89, z), 0.046);
      w.tube(rail + ".landing", "gold", at(0, H + 0.89, z), at(L, H + 0.89, z), 0.046);
      for (const k of [0, 0.5, 1])
        w.tube(
          rail + ".post." + String(2 * k),
          "shaft",
          at(L + R * k, H * (1 - k), z),
          at(L + R * k, H * (1 - k) + 0.89, z),
          0.035,
        );
    }
  }
}
