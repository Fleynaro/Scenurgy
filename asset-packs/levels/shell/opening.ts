import type { MechanismControl } from "@scenurgy/asset-sdk/mechanisms";
import { buildGalleryGate } from "./gate-mechanism";
import type { Vec3 } from "@scenurgy/contracts";
import type { Door } from "../plan/spec";
import type { Socket } from "../plan/spatial";
import { offset } from "../plan/spatial";
import { relief } from "./relief";
import { section, shoulder, rim, band } from "./section";
import { mix, shift, up } from "./surface";
import type { Skin } from "./surface";

/** @param skin - Room writer. @param port - Outward socket.
 * @param start - Actual clipped edge start. @param end - Edge end.
 * @param height - Ceiling. @returns Side jambs, transom and profile
 * spandrels. No hidden wall or collider crosses the free aperture. */
export function opening(skin: Skin, port: Socket, start: Vec3, end: Vec3, height: number) {
  const id = "socket." + port.via,
    { yaw, at, width: w, height: h } = port;
  const p = (x: number, y: number) => offset(at, yaw, 0, x, y);
  const L = p(-w / 2, 0),
    R = p(w / 2, 0),
    lo = shift(start, up, height),
    hi = shift(end, up, height);
  skin.quad(id + ".jamb.left", "wall", start, lo, p(-w / 2, height), L, true);
  skin.quad(id + ".jamb.right", "wall", R, p(w / 2, height), hi, end, true);
  // A cut opening through unworked rock should not expose a machined
  // flat panel above the door. Preserve both sides of its seam exactly.
  if (skin.style.erosion) {
    relief(
      skin,
      id + ".transom",
      (u, v, depth = 0) => offset(at, yaw, -depth, w * (u - 0.5), h + v * (height - h)),
      [0, 1],
      w,
      height - h,
      true,
    );
  } else
    skin.quad(
      id + ".transom",
      "wall",
      p(-w / 2, h),
      p(-w / 2, height),
      p(w / 2, height),
      p(w / 2, h),
      true,
    );
  const profile = section(port),
    points = profile.map(([x, y]) => p(x, y));
  const outside = profile.map(([x, y]) => p((Math.sign(x) * w) / 2, y));
  band(skin, id + ".spandrel", "wall", outside, points, true);
  if (skin.style.ribs || !skin.style.erosion) rim(skin, id, at, yaw, points, h, w, true);
}
/** @param skin - Passage. @param shape - Entry aperture. @param kind -
 * Partition rule. @param open - Static state. @param flush - A single
 * party wall has no corridor behind it; close that *exact* plane. A
 * normal sweep keeps its historical 14 mm setback into the jamb.
 * @returns A door with a physical control pad and independent optical owners.
 * Leaves retract into
 * unmodelled pockets. No hidden opaque geometry when open. */
export function gate(
  skin: Skin,
  shape: Socket,
  kind: Door,
  open: boolean,
  flush = false,
  /** When supplied, build a movable Gallery edition with this occurrence path. */
  galleryPath?: readonly string[],
): MechanismControl | undefined {
  if (kind === "none") return;
  const { width: w, height: h, at, yaw } = shape;
  const p = (x: number, y: number, s = 0) => offset(at, yaw, s, x, y);
  const plane = flush ? 0 : 0.014;
  const points = section(shape).map(([x, y]) => p(x, y, plane)),
    center = p(0, h * 0.5, plane);
  const mechanism = galleryPath
    ? buildGalleryGate(skin, shape, kind, open, galleryPath)
    : undefined;
  if (!galleryPath && !open) {
    for (let i = 0; i < points.length; i++) {
      const a = points[i],
        b = points[(i + 1) % points.length];
      if (!a || !b) continue;
      const leaf =
        kind === "iris" ? Math.floor(i / 3) : kind === "split" ? (i <= shoulder ? 0 : 1) : 0;
      const owner = "door." + kind + "." + String(leaf);
      skin.tri(owner, kind === "iris" && leaf % 2 ? "rib" : "wall", center, a, b, true);
      if (kind === "iris" && i % 3 === 0 && skin.lod < 2)
        skin.pipe(owner + ".gasket", "cavity", center, a, 0.016, 4);
      if (skin.lod === 0)
        for (const side of [-1, 1])
          skin.pipe(
            "door.bead",
            "steel",
            offset(mix(center, a, 0.79), yaw, 0.022 * side),
            offset(mix(center, b, 0.79), yaw, 0.022 * side),
            0.014,
            4,
          );
    }
    const mark = "door." + kind;
    if (kind === "split") {
      skin.box(mark + ".joint", "cavity", p(0, h / 2, plane), yaw, 0.056, 0.04, h);
      for (const side of [-1, 1])
        skin.box(
          mark + ".warning." + String(side),
          "accent",
          p(side * 0.085, h / 2, plane),
          yaw,
          0.06,
          0.055,
          h * 0.32,
        );
    } else if (kind === "shutter") {
      const lines = section(shape);
      for (let i = 1; i < shoulder; i++) {
        const a = lines[i];
        if (a)
          skin.box(
            mark + ".slat." + String(i),
            "rib",
            p(0, a[1], plane),
            yaw,
            0.048,
            Math.abs(2 * a[0]),
            0.04,
          );
      }
    } else if (kind === "iris")
      skin.pipe(mark + ".lock", "accent", p(0, h / 2, -0.045), p(0, h / 2, 0.06), w * 0.074, 12);
    else {
      skin.box(mark + ".handle", "steel", p(w * 0.24, 1.1, plane), yaw, 0.18, 0.05, 0.36);
      for (const i of [0, 1])
        skin.box(
          mark + ".hinge." + String(i),
          "rib",
          p(-w * 0.375, h * (i ? 0.73 : 0.27), plane),
          yaw,
          0.12,
          0.09,
          0.26,
        );
    }
  }
  // Two optical button faces remain labelled independently of housings.
  for (const side of [-1, 1]) {
    const id = "control." + String(side),
      x = 0.5 * w + 0.092,
      y = Math.min(1.24, h * 0.48);
    skin.box(id + ".housing", "rib", p(x, y, side * 0.048), yaw, 0.095, 0.17, 0.31);
    skin.box(id + ".button", "button", p(x, y, side * 0.105), yaw, 0.025, 0.118, 0.128);
    if (skin.lod < 2)
      for (let i = 0; i < 3; i++)
        skin.box(
          id + ".indicator." + String(i),
          open && !galleryPath ? "light" : "accent",
          p(x + 0.04 * (i - 1), y + 0.106, side * 0.099),
          yaw,
          0.013,
          0.026,
          0.016,
        );
  }
  return mechanism;
}
