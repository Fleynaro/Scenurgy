import type { GalleryCameraLocation } from "@scenurgy/asset-sdk";
import type { Draft } from "@scenurgy/buildings-pack/houses/draft";
import type { Historic } from "../historic/parameters";
import { installSection } from "./install";

/** Measured common building outline above any podium. */
type Bar = Pick<
  Historic,
  | "bays"
  | "bayWidth"
  | "depth"
  | "floors"
  | "plinth"
  | "groundHeight"
  | "storeyHeight"
  | "streetUse"
  | "upperUse"
>;

/** @param d - Worker drawing. @param p - Measured upper bar, street on +Z.
 * @returns Nothing. Keep the two flights on one axis across all setbacks.
 * Doors at either end of the facade share the same clear circulation strip. */
export function publicRooms(d: Draft, p: Bar) {
  const width = p.bays * p.bayWidth - 0.56;
  installSection(
    d,
    "inside",
    {
      width,
      depth: p.depth - 0.56,
      core: 3.2,
      gallery: true,
      publicHall: true,
      rise: p.storeyHeight,
      groundRise: p.groundHeight,
      floors: p.floors,
      sample: (key) => d.random("inside." + key),
      use: (f) => {
        const use = f ? p.upperUse : p.streetUse;
        if (use === "retail" || (use === "civic" && f === 0)) return "shop";
        return use === "residential" || use === "hotel" ? "flat" : "office";
      },
    },
    (x, y, z) => [x, p.plinth + y, p.depth / 2 - 0.28 - z],
  );
}

/** @param p - Constructed dimensions. @returns Lobby and gallery views inside the clear strip. */
export function publicViews(p: Bar): readonly GalleryCameraLocation[] {
  const y = p.plinth + 1.57,
    z = p.depth / 2 - 0.28;
  const upper = y + (p.floors > 1 ? p.groundHeight : 0);
  return [
    {
      id: "lobby",
      label: "Street lobby",
      description: "Approach from the interior arcade",
      eye: [0.36, y, z - 0.19],
      target: [-0.82, y + 0.15, z - 4],
      fov: 1.28,
      owners: [p.floors > 1 ? "inside.f1.hall.step0" : "main.grade"],
    },
    {
      id: "gallery",
      label: "Cross gallery",
      description: "Walk along the facade to the stair",
      eye: [Math.min(7, (p.bays * p.bayWidth) / 2 - 0.68), upper, z - 0.62],
      target: [0, upper - 0.25, z - 1.42],
      fov: 1.31,
      owners: [p.floors > 1 ? "inside.f2.hall.front" : "main.grade"],
    },
  ];
}
