import type { Vec3 } from "@scenurgy/contracts";
import { bow } from "../cruiser/mesh";
import { hangar, skin } from "./layout";
import { mb2Dock } from "./hangar-mounts";
import type { ImperialMesh } from "./mesh";

/** Replace one half of the old solid end-wall with four non-overlapping strips.
 * Each strip terminates exactly on the clear opening; the lower edge uses the
 * existing diamond keel rather than a rectangular insert exposed below the ship.
 * @param m - Registered shipyard writer. @param sign - Port/starboard half of the wall. */
export function cutHangarWall(m: ImperialMesh, sign: number): void {
  const { centerX, halfWidth, floor, clearHeight, z } = mb2Dock;
  const edge = centerX - halfWidth,
    end = centerX + halfWidth,
    head = floor + clearHeight;
  const point = (u: number, y: number): Vec3 => [sign * u, y, z];
  const solid = (left: number, right: number, low: number, high: number) => {
    m.face(
      "steel",
      bow,
      point(left, low),
      point(right, low),
      point(right, high),
      point(left, high),
    );
  };
  m.use("bay");
  m.face(
    "steel",
    bow,
    point(0, -skin(0, z)),
    point(hangar.half, -skin(hangar.half, z)),
    point(hangar.half, floor),
    point(0, floor),
  );
  solid(0, hangar.half, head, hangar.ceiling);
  solid(0, edge, floor, head);
  solid(end, hangar.half, floor, head);
}

/** Build only the visible collar and projecting access apron, not a second
 * decorative door surface. Its four edges leave the 30 by 12 m portal open.
 * @param m - Current coating/owner writer. @param sign - Port/starboard room. */
export function hangarCollar(m: ImperialMesh, sign: number): void {
  const d = mb2Dock,
    x = sign * d.centerX,
    z = d.z,
    f = d.floor,
    h = f + d.clearHeight,
    w = d.halfWidth;
  m.use("bay");
  // An uninterrupted shallow apron on the common wall reads as one quay beneath
  // both rooms; deck top and original Levels floor coincide at the plane Z=aft.
  m.block("ash", [(sign * hangar.half) / 2, f - 1.0, z + 2.25], [hangar.half, 2, 4.5]);
  m.block("slate", [(sign * hangar.half) / 2, f - 2.6, z + 1.3], [hangar.half, 1.15, 2.6]);
  for (const direction of [-1, 1]) {
    const j = x + direction * (w + 1.55);
    m.block("ash", [j, (h + f) / 2, z + 0.9], [3.1, h - f + 4.0, 1.8]);
    if (m.level < 2)
      m.block("slate", [j + direction * 0.68, (h + f) / 2, z + 1.04], [0.92, h - f + 0.7, 1.25]);
  }
  m.block("ash", [x, h + 1.2, z + 0.9], [2 * w + 5.8, 2.4, 1.8]);
  m.block("slate", [x, h + 3.1, z + 0.56], [2 * w + 9.4, 1.4, 1.12]);
  // One outward-facing bank per threshold. Running lights are an independent
  // powered circuit; the surround never inherits their emissive material.
  const owner = sign < 0 ? "portLamps" : "starboardLamps";
  for (const height of [h + 2.5, f - 1.55])
    for (let i = 0; i < 4; i++) {
      const u = x + (i - 1.5) * 6.7;
      m.use("bay");
      m.block("dark", [u, height, z + 2.05], [2.65, 0.99, 0.48]);
      m.use(owner);
      m.block("window", [u, height, z + 2.36], [1.76, 0.49, 0.18]);
    }
  // Never leave the lens owner active: the next, forward wall is ordinary steel
  // even when the Far representation omits all side-column detail.
  m.use("bay");
  if (m.level === 2) return;
  // Two short, stepped stacks beside each portal break up the planar wall;
  // their farthest edge stays outside the jamb: no projecting corner snags entry.
  for (const direction of [-1, 1]) {
    const column = x + direction * (w + 5.9);
    for (let i = 0; i < 4; i++)
      m.block(i % 2 ? "steel" : "slate", [column, f + 2.0 + i * 2.35, z + 0.75], [3.8, 0.82, 1.5]);
  }
}
