# Parking wheel stop

[Transit fixtures](../README.md) · [Builder and presets](index.ts) · [Survey and surfaces](../construction/README.md) · [SDK](../../../packages/asset-sdk/README.md) · [Local tests](../../../tests/integration/assets/transit-fixtures.test.ts)

Trapezoidal curb, replaceable reflectors and surveyed floor anchors. SDK operation `transit-fixtures:make.wheel-stop`, output `transit-fixtures:kind.wheel-stop`. This is a single static product, not a route or World generator.

![Four editable parking wheel stop variations](presets.jpg)

## Geometry and boundaries

The curb spans X. Its top closes to a fraction of the base width instead of approximating a slope with a rectangular block. The rise is the total height minus the shoe, the horizontal run is half the difference between base and top widths. Reflectors follow the true slant height and shift by half their thickness along the face normal to avoid z-fighting. The +Z face has an alignment marker.

Each surveyed pad sits under an anchor. The shoe, core, optional end caps and markings survive every LOD. Bolt heads and washers leave at Mid and Far respectively. The body collider encloses the slopes rather than simulating tyre contact. No parking space, road or vehicle is generated.

The [shared drawing rules](../construction/README.md) define units, relative frames, material identity, physical limits, LOD omissions, port tolerances, replay and failure modes. World constraints still require a separate host. These examples use the same deterministic builder as unlisted combinations and do not require a random seed.

## Editable controls

The first row of the preset table below supplies the defaults. Ranges are inclusive, followed by their step and unit. Ratios are dimensionless. Colour fields accept integer sRGB values; hex notation is used here for the editor. Optional fittings keep their settings while absent. `lod` is a display demand, not a physical setting.

| Key         | Meaning                 | Range / step or choices | Default |
| ----------- | ----------------------- | ----------------------- | ------- |
| `lod`       | Geometry detail         | near, mid, far          | near    |
| `length`    | Overall length          | 0.55–3.2 / 0.01 m       | 1.85    |
| `depth`     | Base width              | 0.15–0.44 / 0.01 m      | 0.23    |
| `height`    | Total height            | 0.09–0.28 / 0.01 m      | 0.16    |
| `crown`     | Crown / base            | 0.28–0.82 / 0.01        | 0.46    |
| `shoe`      | Bottom pad              | 0.01–0.04 / 0.001 m     | 0.024   |
| `substrate` | Main stock              | rubber, concrete, steel | rubber  |
| `tiles`     | Reflectors per face     | 0–13 / 1                | 5       |
| `fill`      | Reflector width / pitch | 0.14–0.9 / 0.01         | 0.51    |
| `cover`     | Reflector face coverage | 0.28–0.9 / 0.01         | 0.72    |
| `reverse`   | Rear reflectors         | off, on                 | on      |
| `anchors`   | Anchor count            | 1–5 / 1                 | 2       |
| `caps`      | Contrasting end caps    | off, on                 | on      |
| `concrete`  | Concrete                | sRGB8, #000000–#FFFFFF  | #A5A29E |
| `rubber`    | Elastomer               | sRGB8, #000000–#FFFFFF  | #262E35 |
| `heading`   | Facing about vertical   | -180–180 / 1 °          | 0       |
| `steel`     | Frame coating           | sRGB8, #000000–#FFFFFF  | #35505E |
| `alloy`     | Exposed hardware        | sRGB8, #000000–#FFFFFF  | #A6B6BD |
| `wear`      | Surface weathering      | 0–1 / 0.01              | 0.12    |
| `polish`    | Metal polish            | 0–1 / 0.01              | 0.48    |
| `stripe`    | Contrast markings       | sRGB8, #000000–#FFFFFF  | #FFB32A |

## Measurements and reproduction

Use `npm run dev`, open `/models.html?model=transit-fixtures%2Fwheel-stop`, choose the named preset and **Fit model**. The top sheet follows preset order, left to right, **near**, Day light at 1, grid off. The inspection sheet uses the first preset: front, back, left; right, mid perspective, far perspective. Frames are local **Save PNG** exports from Chromium/SwiftShader at a 1250 × 808 viewport, scaled and compressed for documentation. The test command is `npx vitest run tests/integration/assets/transit-fixtures.test.ts`.

| Editable preset | Description                               | Triangles N/M/F | Position, normal and index bytes N/M/F | Draws N/M/F |
| --------------- | ----------------------------------------- | --------------- | -------------------------------------- | ----------- |
| Rubber curb     | Segmented amber reflectors on both sides. | 584 / 328 / 168 | 23856 / 15600 / 9072                   | 4 / 3 / 2   |
| Precast stop    | Wide pale block with two red rectangles.  | 488 / 232 / 72  | 18672 / 10416 / 3888                   | 5 / 4 / 3   |
| Short bay       | Compact single wheel chock.               | 500 / 244 / 84  | 19320 / 11064 / 4536                   | 4 / 3 / 2   |
| Depot steel     | Long bolted curb with cyan reflectors.    | 808 / 488 / 264 | 37488 / 25008 / 14256                  | 4 / 3 / 3   |

The default has 23 prepared parts including groups, 2 required supports, 1 optional markers and 4 solid proxies. Counts above exclude transient staging, metadata and rendering overhead. No phone performance claim is made.

![Four sides and two lower-detail views of parking wheel stop](inspection.jpg)

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Parking wheel stop · Rubber curb**

![Parking wheel stop, Rubber curb, rendered in the asset inspector](../previews/hd/wheel-stop.jpg)
