import type { BuildingSurvey } from "@scenurgy/buildings-pack/architecture";
import type { Draft, V } from "@scenurgy/buildings-pack/houses/draft";
import type { GalleryCameraLocation } from "@scenurgy/asset-sdk";
import { installSection } from "../interiors/install";
import type { Block } from "./parameters";
import { walkUpAxis, walkUpEntrySide, walkUpGrocery, walkUpSectionWidth } from "./site";

/** @param p - Resolved frontage. @param section - Zero-based street axis.
 * @returns Inward chart, with the origin on the inner face of the threshold. */
function frame(p: Block, section: number) {
  const sign = walkUpEntrySide(p) === "front" ? 1 : -1;
  const axis = walkUpAxis(p, section, walkUpSectionWidth(p));
  const at = (x: number, y: number, z: number): V => [
    axis + sign * x,
    p.plinth + y,
    sign * (p.depth / 2 - 0.29 - z),
  ];
  return { at, sign };
}

/** @param d - One detail schedule. @param p - Complete walk-up controls.
 * @param signal - Worker cancellation, checked between sections.
 * @returns Residential threshold poses in metres, outward yaw in radians. */
export function installWalkUp(d: Draft, p: Block, signal?: AbortSignal): BuildingSurvey["entries"] {
  const step = walkUpSectionWidth(p),
    shop = walkUpGrocery(p);
  return Array.from({ length: p.sections }, (_, i) => {
    signal?.throwIfAborted();
    const id = "inside.s" + String(i),
      { sign, at } = frame(p, i);
    // Half a party wall on each side or the thicker end wall. Carry any
    // leftover floor width right up to the neighbouring section's slab.
    installSection(
      d,
      id,
      {
        width: step - 0.56,
        depth: p.depth - 0.58,
        core: p.coreWidth,
        rise: p.storeyHeight,
        floors: p.floors,
        use: (f, hand) =>
          !f && shop?.section === i && shop.hand === hand * sign ? "shop" : "flat",
        sample: (key) => d.random(id + "." + key),
      },
      at,
    );
    // A thin finish over the structural concrete leaves the stair pitch
    // and stair opening untouched. Split by wing to avoid bridging the well.
    const span = (step - 0.56 - p.coreWidth) / 2;
    for (let f = 0; f < p.floors; f++)
      for (const hand of [-1, 1]) {
        const parent = id + ".f" + String(f + 1) + ".hall";
        d.box(
          parent + (hand < 0 ? ".westFinish" : ".eastFinish"),
          "FloorSlab",
          "brick",
          at((hand * (p.coreWidth + span)) / 2, f * p.storeyHeight + 0.006, p.depth / 2 - 0.29),
          [span, 0.012, p.depth - 0.58],
          { parent },
        );
      }
    if (i + 1 < p.sections) {
      const x = walkUpAxis(p, i, step) + step / 2,
        height = p.storeyHeight * p.floors;
      d.box(
        id + ".party",
        "Partition",
        "worn",
        [x, p.plinth + height / 2, 0],
        [0.56, height, p.depth - 0.58],
        { parent: "building", solid: true },
      );
    }
    return { id: id + ".threshold", position: at(0, 0, -0.29), yaw: sign > 0 ? 0 : Math.PI };
  });
}

/** @param p - Installed recipe. @returns Eye-height views aimed along real walking routes. */
export function walkUpViews(p: Block): readonly GalleryCameraLocation[] {
  const { at } = frame(p, 0);
  return [
    {
      id: "stairs",
      label: "Entrance landing",
      description: "First flight and apartment entrances",
      eye: at(-0.15, 1.56, 0.08),
      target: at(-0.55, 1.46, 3.8),
      fov: 1.32,
      owners: ["inside.s0.f1.hall.step0"],
    },
    {
      id: "flat",
      label: "Upstairs apartment",
      description: "First room looking along the apartment",
      eye: at(p.coreWidth / 2 + 0.7, p.storeyHeight + 1.54, 0.55),
      target: at(p.coreWidth / 2 + 1.15, p.storeyHeight + 1.25, 4.2),
      fov: 1.29,
      owners: ["inside.s0.f2.right.flat.entry.head"],
    },
  ];
}
