# Mooring cleat

[Transit fixtures](../README.md) · [Builder and presets](index.ts) · [Survey and surfaces](../construction/README.md) · [SDK](../../../packages/asset-sdk/README.md) · [Local tests](../../../tests/integration/assets/transit-fixtures.test.ts)

Twin necks, lifted horns and separate bolt groups with a real central opening. SDK operation `transit-fixtures:make.mooring-cleat`, output `transit-fixtures:kind.mooring-cleat`. This is a single static product, not a route or World generator.

![Four editable mooring cleat variations](presets.jpg)

## Geometry and boundaries

The nominal bar spans X above a deck at Y = 0. Two cylindrical necks leave a real central gap along Z. The horn axis uses cosine for horizontal projection and sine for rise: increasing angle raises both ends while shortening the projected footprint. The base length grows to retain a bolt land around widely spaced necks. Bolt pads are required contacts; the central fairlead marker is a fitting datum, not a rope or load rating.

The crossbar, necks, collars, rising horns, base and optional end caps survive all levels. Bolt heads leave at Mid; washers and narrow markings leave at Far. Horn caps can extend beyond the nominal length, and very tall horns are not a statement of marine suitability. There is no mooring solver or rope simulation.

The [shared drawing rules](../construction/README.md) define units, relative frames, material identity, physical limits, LOD omissions, port tolerances, replay and failure modes. World constraints still require a separate host. These examples use the same deterministic builder as unlisted combinations and do not require a random seed.

## Editable controls

The first row of the preset table below supplies the defaults. Ranges are inclusive, followed by their step and unit. Ratios are dimensionless. Colour fields accept integer sRGB values; hex notation is used here for the editor. Optional fittings keep their settings while absent. `lod` is a display demand, not a physical setting.

| Key       | Meaning                     | Range / step or choices | Default |
| --------- | --------------------------- | ----------------------- | ------- |
| `lod`     | Geometry detail             | near, mid, far          | near    |
| `length`  | Nominal crossbar length     | 0.24–1.7 / 0.01 m       | 0.68    |
| `beam`    | Base width / length         | 0.24–0.55 / 0.01        | 0.33    |
| `depth`   | Foot thickness / length     | 0.034–0.083 / 0.001     | 0.051   |
| `rise`    | Crossbar level / length     | 0.21–0.46 / 0.01        | 0.28    |
| `gauge`   | Bar diameter / length       | 0.08–0.18 / 0.01        | 0.12    |
| `spacing` | Neck offset / length        | 0.13–0.25 / 0.001       | 0.164   |
| `rim`     | Neck collar / neck diameter | 1.05–1.4 / 0.01         | 1.21    |
| `angle`   | Horn lift                   | 0–32 / 1 °              | 9       |
| `caps`    | Tip caps                    | off, on                 | on      |
| `warning` | Tip markings                | off, on                 | on      |
| `bolts`   | Bolt pairs                  | 2–5 / 1                 | 3       |
| `heading` | Facing about vertical       | -180–180 / 1 °          | 0       |
| `steel`   | Frame coating               | sRGB8, #000000–#FFFFFF  | #35505E |
| `alloy`   | Exposed hardware            | sRGB8, #000000–#FFFFFF  | #A6B6BD |
| `wear`    | Surface weathering          | 0–1 / 0.01              | 0.12    |
| `polish`  | Metal polish                | 0–1 / 0.01              | 0.48    |
| `stripe`  | Contrast markings           | sRGB8, #000000–#FFFFFF  | #FFB32A |

## Measurements and reproduction

Use `npm run dev`, open `/models.html?model=transit-fixtures%2Fmooring-cleat`, choose the named preset and **Fit model**. The top sheet follows preset order, left to right, **near**, Day light at 1, grid off. The inspection sheet uses the first preset: front, back, left; right, mid perspective, far perspective. Frames are local **Save PNG** exports from Chromium/SwiftShader at a 1250 × 808 viewport, scaled and compressed for documentation. The test command is `npx vitest run tests/integration/assets/transit-fixtures.test.ts`.

| Editable preset | Description                                        | Triangles N/M/F   | Position, normal and index bytes N/M/F | Draws N/M/F |
| --------------- | -------------------------------------------------- | ----------------- | -------------------------------------- | ----------- |
| Harbour cleat   | Raised horns and wide bolt pattern.                | 2124 / 924 / 300  | 131400 / 54504 / 19656                 | 3 / 3 / 2   |
| Brass fitting   | Slim polished fitting with straight uncapped tips. | 908 / 540 / 236   | 55752 / 31464 / 15432                  | 2 / 2 / 2   |
| Heavy mooring   | Broad high-contrast tips and long stud base.       | 2828 / 1052 / 300 | 169224 / 62952 / 19656                 | 3 / 3 / 2   |
| Painted horn    | Weathered short cleat with steep upward ends.      | 1356 / 732 / 300  | 85320 / 44136 / 19656                  | 2 / 2 / 2   |

The default has 29 prepared parts including groups, 6 required supports, 1 optional markers and 10 solid proxies. Counts above exclude transient staging, metadata and rendering overhead. No phone performance claim is made.

![Four sides and two lower-detail views of mooring cleat](inspection.jpg)

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Mooring cleat · Harbour cleat**

![Mooring cleat, Harbour cleat, rendered in the asset inspector](../previews/hd/mooring-cleat.jpg)
