# Platform edge unit

[Transit fixtures](../README.md) · [Builder and presets](index.ts) · [Survey and surfaces](../construction/README.md) · [SDK](../../../packages/asset-sdk/README.md) · [Local tests](../../../tests/integration/assets/transit-fixtures.test.ts)

One modular edge, projecting nose, expansion joints and tactile strip. SDK operation `transit-fixtures:make.platform-edge`, output `transit-fixtures:kind.platform-edge`. This is a single static product, not a route or World generator.

![Four editable platform edge unit variations](presets.jpg)

## Geometry and boundaries

+X runs along the platform from the start splice to the end splice. The vertical face at +Z is trackside. The top projects beyond a shorter concrete wall. A continuous joint bed separates the courses; the exposed grid is built from individually pickable paving units. The front lip spans the larger of the projection plus 40 mm and the warning strip plus 55 mm. Warning studs use the smaller of row and column pitch to prevent intersection. Rows set to zero remove them entirely.

The four underside bearings are required. The outer corners at finished height and the boarding datum are optional survey points; none implies a gauge, track connection or train clearance. The grilles model face fittings rather than fluid passages. Studs and grille bars leave at Mid, drainage faces at Far. Painted strips and physical pavers survive.

The [shared drawing rules](../construction/README.md) define units, relative frames, material identity, physical limits, LOD omissions, port tolerances, replay and failure modes. World constraints still require a separate host. These examples use the same deterministic builder as unlisted combinations and do not require a random seed.

## Editable controls

The first row of the preset table below supplies the defaults. Ranges are inclusive, followed by their step and unit. Ratios are dimensionless. Colour fields accept integer sRGB values; hex notation is used here for the editor. Optional fittings keep their settings while absent. `lod` is a display demand, not a physical setting.

| Key          | Meaning                 | Range / step or choices | Default  |
| ------------ | ----------------------- | ----------------------- | -------- |
| `lod`        | Geometry detail         | near, mid, far          | near     |
| `length`     | Unit length along track | 1.4–7.5 / 0.01 m        | 3.6      |
| `depth`      | Walkable depth          | 0.95–3.5 / 0.01 m       | 1.65     |
| `height`     | Finished height         | 0.23–1.4 / 0.01 m       | 0.68     |
| `projection` | Trackside overhang      | 0.04–0.25 / 0.01 m      | 0.13     |
| `thickness`  | Nosing height           | 0.065–0.16 / 0.005 m    | 0.105    |
| `courses`    | Paving courses          | 1–6 / 1                 | 3        |
| `paving`     | Walking surface         | concrete, timber, steel | concrete |
| `blocks`     | Modules along length    | 1–10 / 1                | 5        |
| `joint`      | Expansion gap           | 0.002–0.024 / 0.001 m   | 0.012    |
| `belt`       | Contrasting edge width  | 0.09–0.25 / 0.01 m      | 0.17     |
| `rows`       | Tactile rows            | 0–3 / 1                 | 2        |
| `studs`      | Studs per row           | 5–36 / 1                | 22       |
| `radius`     | Stud diameter / pitch   | 0.25–0.86 / 0.01        | 0.5      |
| `drains`     | Face drains             | 0–8 / 1                 | 3        |
| `line`       | Secondary limit line    | off, on                 | on       |
| `timber`     | Deck stain              | sRGB8, #000000–#FFFFFF  | #936645  |
| `concrete`   | Concrete                | sRGB8, #000000–#FFFFFF  | #A5A29E  |
| `stripe`     | Contrast markings       | sRGB8, #000000–#FFFFFF  | #FFB32A  |
| `heading`    | Facing about vertical   | -180–180 / 1 °          | 0        |
| `steel`      | Frame coating           | sRGB8, #000000–#FFFFFF  | #35505E  |
| `alloy`      | Exposed hardware        | sRGB8, #000000–#FFFFFF  | #A6B6BD  |
| `wear`       | Surface weathering      | 0–1 / 0.01              | 0.12     |
| `polish`     | Metal polish            | 0–1 / 0.01              | 0.48     |

## Measurements and reproduction

Use `npm run dev`, open `/models.html?model=transit-fixtures%2Fplatform-edge`, choose the named preset and **Fit model**. The top sheet follows preset order, left to right, **near**, Day light at 1, grid off. The inspection sheet uses the first preset: front, back, left; right, mid perspective, far perspective. Frames are local **Save PNG** exports from Chromium/SwiftShader at a 1250 × 808 viewport, scaled and compressed for documentation. The test command is `npx vitest run tests/integration/assets/transit-fixtures.test.ts`.

| Editable preset  | Description                                   | Triangles N/M/F   | Position, normal and index bytes N/M/F | Draws N/M/F |
| ---------------- | --------------------------------------------- | ----------------- | -------------------------------------- | ----------- |
| City edge        | Precast units with studs and service drains.  | 4060 / 2016 / 240 | 177960 / 61632 / 12960                 | 4 / 3 / 3   |
| Timber stop      | Low planked boarding slab with simple stripe. | 1920 / 1536 / 192 | 50688 / 42624 / 10368                  | 4 / 4 / 4   |
| Rapid boarding   | Deep steel surface with three raised rows.    | 6996 / 3132 / 348 | 332856 / 97704 / 18792                 | 4 / 3 / 3   |
| Weathered siding | Narrow short coping in muted oxide.           | 2064 / 1044 / 132 | 83808 / 35064 / 7128                   | 4 / 3 / 3   |

The default has 87 prepared parts including groups, 4 required supports, 3 optional markers and 18 solid proxies. Counts above exclude transient staging, metadata and rendering overhead. No phone performance claim is made.

![Four sides and two lower-detail views of platform edge unit](inspection.jpg)

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Platform edge unit · City edge**

![Platform edge unit, City edge, rendered in the asset inspector](../previews/hd/platform-edge.jpg)
