# Invisible Hand · Landing pad

[Main hangar deck](../README.md) · [Limits and defaults](../layout.ts) · [Geometry](index.ts)

## Babylon HD inspection

![Pad ring and four keys](../../../review/main-hangar-pad.jpg)

1536 × 864 · [Camera and preset](../../../review.json) · [Lighting, materials and measured costs](../../../review/README.md)

![Four keys: slate surround, amber outer band and keyed enamel ring](keys.jpg)

Models → Star Wars → **Invisible Hand · Landing pad** (`/models.html?model=star-wars%2Fmain-hangar-pad`). Select **Four keys**, **Swept bronze** or **Pale service marker**. A single fit can use different key counts, skew, finish and aspect ratios without loading a ship or room.

```ts
import { buildHangarPiece } from "@scenurgy/star-wars-pack/levels/invisible-hand/main-hangar-deck";

const tile = await buildHangarPiece("pad", 0, { keyCount: 6, keySweep: -0.65 }, 22, 19);
const site = tile.mounts[0];
```

The rectangle spans 4–36 m along X and 4–54 m along Z at Y=0. Origin is the finished centre, +Y up. Two outward `star-wars:apron.tileEnd` v1 seams at Z=±depth/2 accept [equal-width stock](../lane/README.md). The centre `star-wars:hand.deckMount` v1 socket faces −Z and has a conservative `clearRadius`. It reserves a location, not a specific vehicle. `appendRoundel` writes a single cell into an `ApronStock` job if a larger host owns the support surface.

## Parameters

- `padFill` sets diameter as a fraction of the shorter dimension. `bandWidth`, `gapWidth`, `hubRatio` and `pinWidth` set outer stripe, slate channel, hub radius and fine trim as fractions of radius.
- `keyCount` is the number of equally spaced indices (2–10). `keyWidth` sets a fraction of their angular pitch. `keyReach` controls radial penetration into the available annulus; it cannot overwrite the collar.
- `rotation` is the angular phase in degrees from +X toward +Z. Signed `keySweep` skews the inner ends of the keys without rotating the outer edge.
- `slateColor`, `amberColor`, `lineColor`, `rimColor` and `coreColor` are independent steel, band, border and enamel channels. `finishGloss`, `scuff` and `panelSeed` control polish and wear. See [finish conventions](../README.md#parameters).

![Swept bronze: six indexed notches, reversed sweep and a rectangular fit](bronze.jpg)

Each angular fan includes the rectangle's corner directions and both limits of every tooth. Following each ray outward to the nearer stock edge closes the corners. The rings share boundary vertices in position; no circles float above a backing sheet. For optical picks, keys, hub, meander, return, track, band and surround carry separate owner/material ranges. Only the underlying physical rectangle is shared across landing marks.

![Four keys near, middle and far](lod.jpg)

The base fan drops from 64 to 36 to 20 intervals before the extra angular events. The middle tier removes outer fine returns; the distant tier also removes inner hairlines. Default triangles: **1,368 / 720 / 352**. Matched eye (0.8, 13.9, −13.4), target (0, 0, −1.5), FOV 0.96 rad. [Inspection setup, budgets and tests](../README.md#geometry-semantics-and-cost).
