# Swing fare gate

[Transit fixtures](../README.md) · [Builder and presets](index.ts) · [Survey and surfaces](../construction/README.md) · [SDK](../../../packages/asset-sdk/README.md) · [Local tests](../../../tests/integration/assets/transit-fixtures.test.ts)

Two reader pedestals with independently framed paddle geometry. SDK operation `transit-fixtures:make.fare-gate`, output `transit-fixtures:kind.fare-gate`. The signed product is static; Models offers local controls.

![Four editable swing fare gate variations](presets.jpg)

## Geometry and boundaries

At zero heading, a passenger approaches from +Z. Nominal aisle width is measured between housings, not between the protruding hinge shafts. Two rigid leaves rotate by opposite angles about fixed vertical pivots. Each pivot is 31 mm inboard; each leaf spans half the aisle minus 40 mm, leaving a 9 mm allowance at each meeting edge before the seal. Positive swing parks the tips toward −Z. The resulting static clear opening, not an access-control state, is what the triangle and collider tests can assess.

Four floor contacts support the pedestals. Axis, approach and optional reader poses belong to this fixture only. The heel and head collars and emissive reader rings are omitted in Far, narrow vent details in Mid. The paddles, warning bands, seals and independently selectable transparent or painted stock remain. Ticket validation is not included.

The [shared drawing rules](../construction/README.md) define units, relative frames, material identity, physical limits, LOD omissions, port tolerances, replay and failure modes. World constraints still require a separate host. These examples use the same deterministic builder as unlisted combinations and do not require a random seed.

## Models controls

Choose **Interact → Gate paddles** to reverse the pair, centre them or
return to an authored partial swing. The seals and paint follow the leaves,
not the pedestal. Approach and exit indicators switch independently.

These are live [Gallery controls](../../../apps/client/gallery/interactions/README.md), not changes to the signed fixture, colliders or access in a World.

## Editable controls

The first row of the preset table below supplies the defaults. Ranges are inclusive, followed by their step and unit. Ratios are dimensionless. Colour fields accept integer sRGB values; hex notation is used here for the editor. Optional fittings keep their settings while absent. `lod` is a display demand, not a physical setting.

| Key            | Meaning                         | Range / step or choices | Default |
| -------------- | ------------------------------- | ----------------------- | ------- |
| `lod`          | Geometry detail                 | near, mid, far          | near    |
| `opening`      | Inside aisle width              | 0.56–1.55 / 0.01 m      | 0.88    |
| `height`       | Reader pedestal height          | 0.86–1.33 / 0.01 m      | 1       |
| `depth`        | Pedestal length                 | 0.6–1.6 / 0.01 m        | 1.02    |
| `width`        | Pedestal width                  | 0.16–0.4 / 0.01 m       | 0.22    |
| `bevel`        | Housing corner radius           | 0.005–0.07 / 0.001 m    | 0.042   |
| `drop`         | Paddle bottom clearance         | 0.1–0.32 / 0.01 m       | 0.24    |
| `cover`        | Paddle height / remaining space | 0.5–1 / 0.01            | 0.87    |
| `action`       | Paddle swing                    | -90–90 / 1 °            | 0       |
| `glazed`       | Transparent leaves              | off, on                 | on      |
| `reader`       | Ticket readers                  | off, on                 | on      |
| `ports`        | End intake slots                | 0–7 / 1                 | 4       |
| `rim`          | Top cap height                  | 0.06–0.15 / 0.01 m      | 0.11    |
| `rubber`       | Elastomer                       | sRGB8, #000000–#FFFFFF  | #262E35 |
| `display`      | Reader enamel                   | sRGB8, #000000–#FFFFFF  | #13212C |
| `heading`      | Facing about vertical           | -180–180 / 1 °          | 0       |
| `steel`        | Frame coating                   | sRGB8, #000000–#FFFFFF  | #35505E |
| `alloy`        | Exposed hardware                | sRGB8, #000000–#FFFFFF  | #A6B6BD |
| `wear`         | Surface weathering              | 0–1 / 0.01              | 0.12    |
| `polish`       | Metal polish                    | 0–1 / 0.01              | 0.48    |
| `glass`        | Glass tint                      | sRGB8, #000000–#FFFFFF  | #85BEC9 |
| `transmission` | Visible transmission            | 0.2–0.9 / 0.01          | 0.66    |
| `stripe`       | Contrast markings               | sRGB8, #000000–#FFFFFF  | #FFB32A |
| `lamp`         | Signal lens                     | sRGB8, #000000–#FFFFFF  | #53EFD4 |
| `emission`     | Lens self-light                 | 0–3 / 0.01 ×            | 0.62    |

## Measurements and reproduction

Use `npm run dev`, open `/models.html?model=transit-fixtures%2Ffare-gate`, choose the named preset and **Fit model**. The top sheet follows preset order, left to right, **near**, Day light at 1, grid off. The inspection sheet uses the first preset: front, back, left; right, mid perspective, far perspective. Frames are local **Save PNG** exports from Chromium/SwiftShader at a 1250 × 808 viewport, scaled and compressed for documentation. The test command is `npx vitest run tests/integration/assets/transit-fixtures.test.ts`.

| Editable preset | Description                                | Triangles N/M/F   | Position, normal and index bytes N/M/F | Draws N/M/F |
| --------------- | ------------------------------------------ | ----------------- | -------------------------------------- | ----------- |
| Metro pair      | Glass paddles on brushed reader housings.  | 5616 / 2448 / 304 | 188064 / 89568 / 17184                 | 7 / 7 / 7   |
| Accessible lane | Wide aisle with both leaves parked.        | 5616 / 2448 / 304 | 188064 / 89568 / 17184                 | 7 / 7 / 7   |
| Depot check     | Painted short paddles without electronics. | 3456 / 1632 / 256 | 108288 / 57024 / 14592                 | 5 / 5 / 5   |
| Exit only       | Taller leaves swung toward the viewer.     | 5712 / 2448 / 304 | 193248 / 89568 / 17184                 | 7 / 7 / 7   |

The default has 53 prepared parts including groups, 4 required supports, 7 optional markers and 10 solid proxies. Counts above exclude transient staging, metadata and rendering overhead. No phone performance claim is made.

![Four sides and two lower-detail views of swing fare gate](inspection.jpg)

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Swing fare gate · Metro pair**

![Swing fare gate, Metro pair, rendered in the asset inspector](../previews/hd/fare-gate.jpg)
