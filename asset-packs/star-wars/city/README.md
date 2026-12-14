# City · Star Wars

[Pack index](../README.md) · [Public exports](index.ts) · [Composition tests](../../../tests/integration/assets/coruscant.test.ts)

Choose **Models → Star Wars → City**. Each scale is a separate card.
A district is an arrangement, not a kind of mesh. This builder assembles
a static district; it is not a persistent World operation.

| Card                                                    | Reusable piece                                                                                   |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| [Coruscant · Senate District](coruscant/README.md)      | Authored lots, two civic landmarks, one Temple precinct and three light presets at a fixed view. |
| [Towers and arcologies](buildings/README.md)            | Ten profiles for spires, arcologies and service buildings.                                       |
| [Civic rotundas](rotundas/README.md)                    | One independent radial builder for the elevated Senate and low terraced forum.                   |
| [Terrain](terrain/README.md)                            | Bearing pads, retaining walls, sunken passages, crossings and service decks.                     |
| [Jedi Temple exterior](landmarks/jedi-temple/README.md) | A separate landmark with its own approach and interface to the interior.                         |

## Make another block

1. Assign each tower a stable address, a metric transform and an editable
   section using one of the [building recipes](buildings/recipes.ts) as a
   starting point. Y is up. Yaw is in degrees from +Z toward +X.
2. Reserve turned footprints as bearing pads; see [the survey](coruscant/plan.ts).
   Provide your own reservations when you do not want this district's Temple.
   The terrain accepts the elevations rather than independently guessing them.
3. Call `buildSkyline` for a batch of mounted towers and `buildCityTerrain`
   for the pads. A common phase powers the district. Both return transferable
   render data; no Babylon classes belong in a builder.

```ts
import { buildSkyline, spires, wiring } from "@scenurgy/star-wars-pack/city/buildings";

const section = { ...spires.lantern, width: 154, crown: 19, fins: 7 };
const meshes = buildSkyline(
  [{ id: "port", x: 280, y: 10, z: 140, yaw: 33, profile: section, detail: 0 }],
  wiring,
  0.52,
  0,
);
```
