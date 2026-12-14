# Stair entrance hood

[Transit fixtures](../README.md) · [Builder and presets](index.ts) · [Survey and surfaces](../construction/README.md) · [SDK](../../../packages/asset-sdk/README.md) · [Local tests](../../../tests/integration/assets/transit-fixtures.test.ts)

Barrel roof, visible stair void, glazing and independent guard rails. SDK operation `transit-fixtures:make.stair-hood`, output `transit-fixtures:kind.stair-hood`. The signed product is static; Models offers local controls.

![Four editable stair entrance hood variations](presets.jpg)

## Geometry and boundaries

The reference plane is pavement level, with +Z at the entrance. A clear rectangle between the side sills is left open for a future stair. Post centrelines overlap each sill by half the gauge, so both end posts remain on the landing at any bay count. The half-elliptical vault is hollow: the two radii of its inner section are scaled by one minus the liner ratio, not offset by a constant wall thickness. Its lip extends beyond both ends; separate ribs bear on the posts.

Switching off the rear guard leaves a line of sight through the whole assembly. The mouth and tail are surveyed ends of the void, not navigation permissions. Support demand is distributed along both parapets. Side lamps and the lintel glyph disappear in Far; post collars are Near only. The guards, casing, principal rails, glazing and opening remain. The hood does not cut pavement, create stairs or include a station.

The [shared drawing rules](../construction/README.md) define units, relative frames, material identity, physical limits, LOD omissions, port tolerances, replay and failure modes. World constraints still require a separate host. These examples use the same deterministic builder as unlisted combinations and do not require a random seed.

## Models controls

Use **Interact** to switch the two side banks separately. A bank only
exists when its strips are visible: zero strips, black lenses or Far detail
do not create inert controls. The lintel sign stays independent.

These are live [Gallery controls](../../../apps/client/gallery/interactions/README.md), not changes to the signed fixture, colliders or access in a World.

## Editable controls

The first row of the preset table below supplies the defaults. Ranges are inclusive, followed by their step and unit. Ratios are dimensionless. Colour fields accept integer sRGB values; hex notation is used here for the editor. Optional fittings keep their settings while absent. `lod` is a display demand, not a physical setting.

| Key            | Meaning                   | Range / step or choices | Default |
| -------------- | ------------------------- | ----------------------- | ------- |
| `lod`          | Geometry detail           | near, mid, far          | near    |
| `width`        | Clear throat              | 1.5–5 / 0.01 m          | 2.6     |
| `run`          | Covered opening           | 2–9 / 0.01 m            | 4.5     |
| `height`       | Springline                | 2.25–3.6 / 0.01 m       | 2.6     |
| `crown`        | Arch rise                 | 0.24–1.9 / 0.01 m       | 0.84    |
| `gauge`        | Post width                | 0.08–0.18 / 0.005 m     | 0.115   |
| `bays`         | Side bays                 | 1–7 / 1                 | 4       |
| `wall`         | Parapet height            | 0.22–1.1 / 0.01 m       | 0.6     |
| `panes`        | Side glazing              | off, on                 | on      |
| `skylight`     | Translucent roof          | off, on                 | on      |
| `rear`         | Rear guard                | off, on                 | on      |
| `rails`        | Side handrails            | 0–3 / 1                 | 2       |
| `fascia`       | Entrance lintel           | off, on                 | on      |
| `lights`       | Soffit lights             | 0–6 / 1                 | 2       |
| `lip`          | Roof overhang             | 0–0.6 / 0.01 m          | 0.26    |
| `liner`        | Vault wall / outer radius | 0.02–0.17 / 0.001       | 0.047   |
| `concrete`     | Concrete                  | sRGB8, #000000–#FFFFFF  | #A5A29E |
| `heading`      | Facing about vertical     | -180–180 / 1 °          | 0       |
| `steel`        | Frame coating             | sRGB8, #000000–#FFFFFF  | #35505E |
| `alloy`        | Exposed hardware          | sRGB8, #000000–#FFFFFF  | #A6B6BD |
| `wear`         | Surface weathering        | 0–1 / 0.01              | 0.12    |
| `polish`       | Metal polish              | 0–1 / 0.01              | 0.48    |
| `glass`        | Glass tint                | sRGB8, #000000–#FFFFFF  | #85BEC9 |
| `transmission` | Visible transmission      | 0.2–0.9 / 0.01          | 0.66    |
| `stripe`       | Contrast markings         | sRGB8, #000000–#FFFFFF  | #FFB32A |
| `lamp`         | Signal lens               | sRGB8, #000000–#FFFFFF  | #53EFD4 |
| `emission`     | Lens self-light           | 0–3 / 0.01 ×            | 0.62    |

## Measurements and reproduction

Use `npm run dev`, open `/models.html?model=transit-fixtures%2Fstair-hood`, choose the named preset and **Fit model**. The top sheet follows preset order, left to right, **near**, Day light at 1, grid off. The inspection sheet uses the first preset: front, back, left; right, mid perspective, far perspective. Frames are local **Save PNG** exports from Chromium/SwiftShader at a 1250 × 808 viewport, scaled and compressed for documentation. The test command is `npx vitest run tests/integration/assets/transit-fixtures.test.ts`.

| Editable preset | Description                                    | Triangles N/M/F    | Position, normal and index bytes N/M/F | Draws N/M/F |
| --------------- | ---------------------------------------------- | ------------------ | -------------------------------------- | ----------- |
| Glazed arcade   | High translucent shell and paired rails.       | 6984 / 2832 / 860  | 225072 / 106272 / 47976                | 6 / 6 / 5   |
| Foundry exit    | Low opaque canopy over a short open-sided cut. | 5392 / 2152 / 644  | 178272 / 82224 / 37080                 | 5 / 5 / 4   |
| Long pavilion   | Wide portico with a deep curved roof.          | 8768 / 3608 / 1092 | 284544 / 136656 / 60504                | 6 / 6 / 5   |
| Open transfer   | Unobstructed rear with an illuminated canopy.  | 6432 / 2568 / 760  | 202176 / 93744 / 41808                 | 5 / 5 / 4   |

The default has 60 prepared parts including groups, 10 required supports, 3 optional markers and 31 solid proxies. Counts above exclude transient staging, metadata and rendering overhead. No phone performance claim is made.

![Four sides and two lower-detail views of stair entrance hood](inspection.jpg)

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Stair entrance hood · Glazed arcade**

![Stair entrance hood, Glazed arcade, rendered in the asset inspector](../previews/hd/stair-hood.jpg)
