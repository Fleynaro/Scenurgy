import type { Kind } from "./pockets";

/** @param span - Width remaining after both gate exclusions.
 * @param wood - Regionally typical paling or masonry with railings.
 * @param low - Lower wall where residents have preserved a view.
 * @returns A fitted run. The opening is a physical omission, not a
 * transparent or collision-bearing "open" panel across a path. */
export function gardenWall(span: number, wood: boolean, low: boolean): Kind {
  const bays = Math.min(5, Math.max(1, Math.ceil((span - 0.31) / 3.5)));
  const pitch = Math.min(3.8, Math.floor(((span - 0.31) * 20) / bays) / 20);
  return {
    classId: "fence",
    params: {
      survey: "[]",
      corner: 0,
      rise: 0,
      gate: false,
      opening: 0,
      bays,
      pitch,
      height: low ? 0.79 : 1.1,
      postStock: wood ? "wood" : "stone",
      picketStock: wood ? "wood" : "metal",
      railStock: wood ? "wood" : "metal",
      plinth: wood ? 0.1 : low ? 0.29 : 0.43,
      courses: wood ? 1 : 2,
      blocks: 3,
      pointed: 0,
      arch: 0,
      pickets: wood ? 9 : 7,
      fill: wood ? 0.48 : 0.19,
      trimRings: false,
      medallions: 0,
      damage: 0,
      braces: false,
    },
  };
}

/** @param span - Real room between one side of an open gate and the parcel edge.
 * @param wood - A weathered paling or a continuous painted sheet.
 * @param finish - Street supplier, not the individual fence side.
 * @returns Stock for a single run. Keep the same construction layout and
 * coat on both sides of an entrance. The outer upright sits within the
 * approved parcel; the inner upright is never placed in the path. */
export function villageWall(span: number, wood: boolean, finish: number): Kind {
  const stock = gardenWall(span, wood, false);
  const cool = finish < 0.34;
  return {
    ...stock,
    params: {
      ...stock.params,
      post: 0.12,
      postRound: false,
      postStock: wood ? "wood" : "metal",
      height: wood ? 1.27 : 1.65,
      capRise: 0,
      plinth: 0,
      rails: 2,
      // Limit the number of vertical profiles per bay. Steel reads as
      // broad sheets, unlike cast-iron pedestrian rails along a square.
      pickets: wood ? 8 : 2,
      fill: wood ? 0.79 : 0.99,
      variation: wood ? 0.11 : 0,
      wood: cool ? 0x6d8375 : 0x946945,
      metal: cool ? 0x586f79 : finish < 0.68 ? 0x5a6c54 : 0x7e4b42,
    },
  };
}
