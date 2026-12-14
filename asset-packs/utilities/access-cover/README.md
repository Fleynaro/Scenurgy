# Utility access cover

[Utilities](../README.md) · [Builder](index.ts) · [Shared SDK, LOD and contact contracts](../construction/README.md)

Circular lid, recessed seat, gasket and polar anti-slip relief.

The origin lies under the centre of the seat. Inward from its outer radius, `rim` sets the ring width and `gap` a recessed elastomer gasket. The solid plate is lowered independently, then the remaining radial interval is split into raised annuli. Clocking each tread about its own radial station leans the cast marks without rotating the stamping at the centre. Width is limited by the inner chord to avoid bunching at high counts. Two opposing foot contacts meet the ring; `datum.lid` is the unembossed disk centre.

Setting `badge` false removes the plaque but leaves the underlying casting. The near profile adds bolt heads and witness ticks, the middle keeps treads and annuli, and the far profile keeps the seat, plate, seal and hub. The SDK stock is seated. No road cut is created.

## After building in Models

**Inspection cover** moves the plate, hub, badge and tread together.
The first quarter lifts clear of the bolts, the middle half moves it
laterally and the final quarter lowers the underside to grade. The gasket,
ring and perimeter studs stay fixed. Reverse to seat it in the same frame.

## Editable examples

![Four Models presets](examples.jpg)

- **Civic bronze**: Inset hub with raised lugs and brass studs.
- **Old foundry**: Thick coarse casting with stripped studs.
- **Orbital hatch**: Pale concentric seal and large centre plaque.
- **Canal wheel**: Narrow polished ribs without a central plaque.

## Parameter contract

Full Models values; SDK operation `utilities:make.access-cover` accepts sparse controls except `lod`, which is a separate build demand. Ratios are dimensionless, angle fields use degrees and colour values are packed sRGB integers. All intervals include their endpoints.

| Key         | Meaning                   | Allowed values          | Default    |
| ----------- | ------------------------- | ----------------------- | ---------- |
| `lod`       | Geometry detail           | near, mid, far          | `near`     |
| `diameter`  | Overall diameter          | 0.34…1.65 m, step 0.01  | `0.76`     |
| `thickness` | Rim thickness             | 0.03…0.18 m, step 0.002 | `0.064`    |
| `rim`       | Frame / radius            | 0.07…0.24, step 0.01    | `0.12`     |
| `gap`       | Seal / radius             | 0.01…0.06, step 0.005   | `0.025`    |
| `recess`    | Lid drop / thickness      | 0…0.24, step 0.01       | `0.09`     |
| `hub`       | Centre plate / lid radius | 0.12…0.55, step 0.01    | `0.26`     |
| `rings`     | Raised annuli             | 0…5, step 1             | `2`        |
| `spokes`    | Radial tread blocks       | 0…36, step 1            | `18`       |
| `sweep`     | Tread lean                | -32…32 °, step 1        | `-12`      |
| `tread`     | Tread / cell width        | 0.18…0.84, step 0.01    | `0.56`     |
| `relief`    | Raised height / thickness | 0.05…0.3, step 0.01     | `0.12`     |
| `bolts`     | Perimeter studs           | 0…24, step 1            | `10`       |
| `badge`     | Raised centre plaque      | false, true             | `true`     |
| `notches`   | Inner witness ticks       | 0…12, step 1            | `6`        |
| `body`      | Body coating              | 0x000000…0xffffff       | `0x3e4a4e` |
| `trim`      | Edge hardware             | 0x000000…0xffffff       | `0xa99064` |
| `inset`     | Recess finish             | 0x000000…0xffffff       | `0x242a2d` |
| `wear`      | Weathering                | 0…1, step 0.01          | `0.2`      |
| `gloss`     | Polish                    | 0…1, step 0.01          | `0.42`     |

## Capture and cost

Run `npm run dev`; open `/models.html?model=utilities%2Faccess-cover`, choose **Civic bronze**, turn Grid off, choose Day and use Save PNG. The strip shows front, back, left, right and then the fitted near, mid and far perspective views. [Focused geometry and replay tests](../../../tests/integration/assets/utilities.test.ts) run separately from rendering.

![Orthographic and LOD inspection](inspection.jpg)

Default rig-free recipe: 46 hierarchy records, 2 support(s), 1 reference port(s), 2 conservative structural collider(s). Measured typed geometry only, not GPU memory or device FPS.

| LOD  | Triangles | Buffer bytes | Draws |
| ---- | --------: | -----------: | ----: |
| Near |      2824 |       135696 |     4 |
| Mid  |      1304 |        63408 |     4 |
| Far  |       248 |        12816 |     4 |

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Utility access cover · Civic bronze**

![Utility access cover, Civic bronze, rendered in the asset inspector](../previews/hd/access-cover.jpg)
