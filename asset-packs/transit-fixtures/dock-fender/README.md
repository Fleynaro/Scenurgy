# Quay fender

[Transit fixtures](../README.md) · [Builder and presets](index.ts) · [Survey and surfaces](../construction/README.md) · [SDK](../../../packages/asset-sdk/README.md) · [Local tests](../../../tests/integration/assets/transit-fixtures.test.ts)

A hollow rubber sleeve with separate ribs, fasteners and backing plate. SDK operation `transit-fixtures:make.dock-fender`, output `transit-fixtures:kind.dock-fender`. This is a single static product, not a route or World generator.

![Four editable quay fender variations](presets.jpg)

## Geometry and boundaries

The XY mounting face is at Z = 0; +Z is outboard. The roller axis is +X. The backplate and saddle stay behind the cylindrical bore. Outer ribs and optional end rings are annuli, never disks across the opening. Rib pitch divides the length into the requested number of bands plus two reserved end lands. Changing end colours or disabling rings does not redistribute the interior ribs.

The service points are the axis and midspan outboard contact. Required rear support locations follow both bolt rows; unlike floor-mounted fixtures these require a wall. Fastener heads disappear at Mid, washers at Far. The hollow core and all installed wear rings remain visible. The physical box approximates the outside of the core and does not certify an accessible passage through the bore. No deformation, vessel, dock or berthing force model is supplied.

The [shared drawing rules](../construction/README.md) define units, relative frames, material identity, physical limits, LOD omissions, port tolerances, replay and failure modes. World constraints still require a separate host. These examples use the same deterministic builder as unlisted combinations and do not require a random seed.

## Editable controls

The first row of the preset table below supplies the defaults. Ranges are inclusive, followed by their step and unit. Ratios are dimensionless. Colour fields accept integer sRGB values; hex notation is used here for the editor. Optional fittings keep their settings while absent. `lod` is a display demand, not a physical setting.

| Key          | Meaning                  | Range / step or choices | Default |
| ------------ | ------------------------ | ----------------------- | ------- |
| `lod`        | Geometry detail          | near, mid, far          | near    |
| `length`     | Roller length            | 0.48–3.6 / 0.01 m       | 1.35    |
| `diameter`   | Rubber diameter          | 0.2–1.3 / 0.01 m        | 0.49    |
| `bore`       | Through-bore / diameter  | 0.18–0.72 / 0.01        | 0.39    |
| `flange`     | Mount overrun / diameter | 0.15–0.5 / 0.01         | 0.25    |
| `thickness`  | Backing plate            | 0.014–0.085 / 0.001 m   | 0.031   |
| `projection` | Rib rise / radius        | 0.04–0.21 / 0.01        | 0.11    |
| `bands`      | Protective ribs          | 0–11 / 1                | 5       |
| `fill`       | Rib width / pitch        | 0.1–0.76 / 0.01         | 0.35    |
| `rings`      | Coloured end rings       | off, on                 | on      |
| `bolts`      | Fixings per flange       | 1–7 / 1                 | 3       |
| `rubber`     | Elastomer                | sRGB8, #000000–#FFFFFF  | #262E35 |
| `heading`    | Facing about vertical    | -180–180 / 1 °          | 0       |
| `steel`      | Frame coating            | sRGB8, #000000–#FFFFFF  | #35505E |
| `alloy`      | Exposed hardware         | sRGB8, #000000–#FFFFFF  | #A6B6BD |
| `wear`       | Surface weathering       | 0–1 / 0.01              | 0.12    |
| `polish`     | Metal polish             | 0–1 / 0.01              | 0.48    |
| `stripe`     | Contrast markings        | sRGB8, #000000–#FFFFFF  | #FFB32A |

## Measurements and reproduction

Use `npm run dev`, open `/models.html?model=transit-fixtures%2Fdock-fender`, choose the named preset and **Fit model**. The top sheet follows preset order, left to right, **near**, Day light at 1, grid off. The inspection sheet uses the first preset: front, back, left; right, mid perspective, far perspective. Frames are local **Save PNG** exports from Chromium/SwiftShader at a 1250 × 808 viewport, scaled and compressed for documentation. The test command is `npx vitest run tests/integration/assets/transit-fixtures.test.ts`.

| Editable preset | Description                           | Triangles N/M/F   | Position, normal and index bytes N/M/F | Draws N/M/F |
| --------------- | ------------------------------------- | ----------------- | -------------------------------------- | ----------- |
| Ferry berth     | Sleeve with a deep axial bore.        | 2904 / 1176 / 536 | 147600 / 60048 / 28944                 | 4 / 4 / 3   |
| Plain buffer    | Unmarked short rubber tube.           | 1304 / 440 / 88   | 58128 / 19536 / 4752                   | 3 / 3 / 2   |
| Long rub rail   | Slim sleeve with tightly spaced ribs. | 4440 / 1752 / 792 | 239760 / 93456 / 42768                 | 4 / 4 / 3   |
| Heavy berth     | Large sleeve with high-contrast ends. | 2776 / 1048 / 408 | 143760 / 53904 / 22032                 | 4 / 4 / 3   |

The default has 27 prepared parts including groups, 6 required supports, 2 optional markers and 3 solid proxies. Counts above exclude transient staging, metadata and rendering overhead. No phone performance claim is made.

![Four sides and two lower-detail views of quay fender](inspection.jpg)

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Quay fender · Ferry berth**

![Quay fender, Ferry berth, rendered in the asset inspector](../previews/hd/dock-fender.jpg)
