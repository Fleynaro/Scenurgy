import type { Draft, V } from "@scenurgy/buildings-pack/houses/draft";
import type { GalleryCameraLocation } from "@scenurgy/asset-sdk";
import { installSection } from "../interiors/install";
import type { Brezhnevka } from "./parameters";
import { liftSection, liftSectionWidth, liftEntryFace } from "./site";

/** @param p - Measured precast and balcony stock. @param front - Entry side.
 * @returns Full clearance to the inside face of the deepest return. The
 * landing's split light needs an extra 85 mm behind its precast reveal. */
export function lining(p: Brezhnevka, front: boolean) {
  const balcony =
    (front ? p.frontRate : p.backRate) > 0 && p.firstFloor <= p.floors
      ? p.inset * p.balconyDepth
      : 0;
  return Math.max(0.29 + balcony, front ? 0.36 - p.coreStep : 0.29, 0.36);
}

/** @param p - Physical recipe. @param i - Zero-based entrance.
 * @returns Chart with positive Z pointing inward from the weather lobby. */
function frame(p: Brezhnevka, i: number) {
  const width = liftSectionWidth(p),
    { x, z } = liftSection(p, i, width);
  const front = lining(p, true),
    back = lining(p, false);
  const at = (u: number, y: number, v: number): V => [
    x + u,
    p.plinth + y,
    z + p.depth / 2 - front - v,
  ];
  return { width, x, z, front, at, depth: p.depth - front - back };
}

/** @param d - Worker-owned schedule. @param p - Complete facade controls.
 * @param i - Stair axis, with stagger already resolved. @returns Entry port
 * on the outer face, independent of the width of the covered recess. */
export function occupy(d: Draft, p: Brezhnevka, i: number) {
  const id = "inside.s" + String(i),
    { at, width, x, z, depth, front } = frame(p, i);
  installSection(
    d,
    id,
    {
      width: width - 0.24,
      depth,
      core: p.coreWidth,
      rise: p.storeyHeight,
      floors: p.floors,
      use: (floor) => (!floor && p.annexDepth > 0 ? "shop" : "flat"),
      sample: (key) => d.random(id + "." + key),
    },
    at,
  );
  for (const side of [-1, 1]) {
    const span = (width - 0.24 - p.coreWidth) / 2;
    // The paint layer is separate from the bearing floor so a breach
    // releases both substrates without ever bridging the stair opening.
    for (let f = 0; f < p.floors; f++) {
      const shop = !f && p.annexDepth > 0;
      const extension = shop ? front + p.annexDepth - 0.29 : 0;
      d.box(
        id + ".finish" + String(f) + "." + String(side),
        "FloorSlab",
        shop ? "floor" : "brick",
        at((side * (p.coreWidth + span)) / 2, f * p.storeyHeight + 0.005, (depth - extension) / 2),
        [span, 0.01, depth + extension],
        { parent: "building" },
      );
    }
    if (p.annexDepth <= 0) continue;
    const run = front + p.annexDepth - 0.29;
    // The retail roof projects from the main facade. Continue its
    // underside in to the first residential slab, right up to both returns.
    d.box(
      id + ".shopCap" + String(side),
      "FloorSlab",
      "floor",
      at((side * (p.coreWidth + span)) / 2, p.storeyHeight - 0.08, -front / 2),
      [span, 0.16, front],
      { parent: "building", solid: true },
    );
    d.box(
      id + ".shopReturn" + String(side),
      "ExteriorWall",
      "wall",
      at(side * (width / 2 - 0.06), p.storeyHeight / 2, -run / 2),
      [0.12, p.storeyHeight, run],
      { parent: "building", solid: true },
    );
  }
  // Each staggered section owns its half of both party lines. At outer
  // ends the real pierced end panel already closes the room.
  for (const side of [-1, 1]) {
    if (i + side < 0 || i + side >= p.sections) continue;
    const height = p.floors * p.storeyHeight;
    d.box(
      id + ".party" + String(side),
      "Partition",
      "worn",
      [x + side * (width / 2 - 0.06), p.plinth + height / 2, z],
      [0.12, height, p.depth],
      { parent: "building", solid: true },
    );
  }
  return { id: id + ".threshold", position: at(0, 0, -front - liftEntryFace(p)), yaw: 0 };
}

/** @param p - Built recipe. @returns Threshold and apartment inspection poses. */
export function views(p: Brezhnevka): readonly GalleryCameraLocation[] {
  const { at } = frame(p, 0),
    x = p.coreWidth / 2 + (p.bays * p.bayWidth > 3.77 ? 1.94 : 0.63);
  return [
    {
      id: "stairs",
      label: "Entry landing",
      description: "Apartment doors and first flight",
      eye: at(0, 1.56, 0.04),
      target: at(-0.52, 1.48, 3.8),
      fov: 1.32,
      owners: ["inside.s0.f1.hall.step0"],
    },
    {
      id: "flat",
      label: "Upper flat",
      description: "View along the end bay",
      eye: at(x, p.storeyHeight + 1.55, 0.52),
      target: at(x + 1.3, p.storeyHeight + 1.29, 2.98),
      fov: 1.32,
      owners: ["inside.s0.f2.right.flat.entry.head"],
    },
  ];
}
