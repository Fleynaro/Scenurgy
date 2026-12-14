# Twin-ended station pad

![Illuminated oval pad with two independent mounting points](station.jpg)

Models: `observation-station`. [All controls and ranges](../layout.ts) · [Deck and budgets](../README.md) · [Geometry](index.ts)

`padOffset` spaces the pads relative to the beam. `padLength` measures between pillar and console axes; `padRadius` sets the circular end radius. `wellDepth` cuts below the floor, while `padLift` measures the top above it. `padSlots` sets the number of light windows per end. Linear tangents connect the two semicircular ends without overlapping disks. Lens origins follow actual chord planes, so they do not disappear inside the casing.

The standalone card supplies the right-hand pedestal with its own pillar and terminal sockets. The room adds its mirrored peer and a separately recessed table. Choose Pillar and terminal pad or Raised island. Camera: (10.3, 4.6, −7.3) toward (6.25, 0, −1.2).

## Babylon HD inspection

![Terminal island and inset lamps](../../../review/observation-station.jpg)

1536 × 864 · [Camera and preset](../../../review.json) · [Lighting, materials and measured costs](../../../review/README.md)

## Optional walk-in access

![Station showing both 1.10 m entrance treads and their guide strips](access.jpg)

Pass `{ ...defaultDeckLayout, consoleAccess: true }` as the layout argument to `buildObservationDeck` or `buildDeckComponent("station", 0, {}, layout)`. The fitted quarters use this option; the original Models card and unmodified layout keep the uninterrupted rim. The console remains a separate prop.

The [entry builder](access.ts) cuts a 1.10 m opening in the **aft** (−Z) lip, well, lower skirt and pad riser before fitting two slate treads. It follows each existing polygon chord instead of approximating the curved lips with straight edges. Each rise is `padLift / 2` (130 mm by default, at most 180 mm). On both sides the cheeks close back to the uncut well. There is no old well floor below the treads, no lamp crossing the passage and no extra obstacle at the join to the console. Narrow light guides occupy their own riser faces. The physical tread tops and the individual 2,300 N game supports persist at all three LODs.

These views use the standalone right station in the same Chromium viewer as the deck. Cameras: (8.24, 2.93, −7.76) toward (6.25, −0.08, −2.06) and (7.06, 1.27, −6.42) toward (6.25, 0.10, −3.85). The tests sample indexed and contact triangles at five lateral positions on each approach and verify that the adjacent moat remains recessed.
