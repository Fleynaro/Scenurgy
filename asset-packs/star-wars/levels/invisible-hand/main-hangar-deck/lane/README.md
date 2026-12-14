# Invisible Hand · Apron lane

[Main hangar deck](../README.md) · [Limits and defaults](../layout.ts) · [Geometry](index.ts)

## Babylon HD inspection

![Service lane markings](../../../review/main-hangar-lane.jpg)

1536 × 864 · [Camera and preset](../../../review.json) · [Lighting, materials and measured costs](../../../review/README.md)

![Paired stripes: amber centre panels, ivory returns and a service spine](paired.jpg)

Models → Star Wars → **Invisible Hand · Apron lane** (`/models.html?model=star-wars%2Fmain-hangar-lane`). **Paired stripes**, **Compact spine** and **Broad service strip** are editable starting points. The example below builds an isolated tile. Set an equal width for a [landing pad](../pad/README.md) to extend the same footprint.

```ts
import { buildHangarPiece } from "@scenurgy/star-wars-pack/levels/invisible-hand/main-hangar-deck";

const strip = await buildHangarPiece("lane", 0, { railRows: 3, repeatBias: 0.6 }, 12, 26);
```

The origin is the centre of the finished plate, +Y up. Width 4–36 m spans X and depth 4–54 m spans Z. The two `star-wars:apron.tileEnd` v1 ports are centred at the −Z and +Z ends, with opposite outward normals. For example, a 26 m strip followed by an 18 m pad has centre spacing 22 m. Check equal transverse width, coincident centres at the seam, opposite normals and common up before joining. The component has its own flat two-face contact and no prop reservations. In a larger surface, `appendLanePair`, `appendLane` and `appendCrossing` write into an `ApronStock` job without a second substrate.

## Parameters

- `tilePitch` sets nominal longitudinal pitch in metres. The actual pitch divides the depth evenly. `railRows` is the number of adjacent plates per side, not the number of berths.
- `whiteShare` sets the fraction of the usable length taken by **each** porcelain end. `laneSplit` sets the total central grey spine fraction. `inkWidth` is a fraction of one half-width.
- `panelGap` sets frame width relative to the short side. `corner` controls the circular return, limited by the available enamel. `repeatBias` controls how often a small extra return interrupts a bay. `panelSeed` shifts this deterministic sequence.
- `slateColor`, `amberColor`, `whiteColor`, `lineColor`, `finishGloss` and `scuff` set steel, markings, frame, polish and wear. See [shared finish conventions](../README.md#parameters).

![Broad service strip with three plates across each stripe and closer doublets](broad.jpg)

The near recipe samples the circular corners, then subdivides at each paint change. The middle level keeps the tangent points. The far level removes frames and secondary tags but keeps the major stripes and ink edge. Index ranges distinguish heads and tails, e.g. `taxi.R.b1.0.endA` versus `taxi.R.b1.0.endB`. Batching never turns individual painted cells into a generic semantic floor.

![Paired stripes near, middle and far](lod.jpg)

Default triangle counts: **1,102 / 802 / 134**. Matched eye (−18, 15, −7.4), target (0, 0, 0), FOV 0.84 rad. [Inspection setup, budgets and focused tests](../README.md#geometry-semantics-and-cost).
