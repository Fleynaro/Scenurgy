# Platform screen doors

[Transit fixtures](../README.md) · [Builder and presets](index.ts) · [Survey and surfaces](../construction/README.md) · [SDK](../../../packages/asset-sdk/README.md) · [Local tests](../../../tests/integration/assets/transit-fixtures.test.ts)

A single screen section with sliding leaves, fixed returns and measurable opening. SDK operation `transit-fixtures:make.platform-screen`, output `transit-fixtures:kind.platform-screen`. The signed product is static; Models offers local controls.

![Four editable platform screen doors variations](presets.jpg)

## Geometry and boundaries

+X follows the platform. Fixed return panes and moving leaves occupy parallel tracks 156 mm apart. Each return is half a doorway plus the specified extra width. Each leaf is translated by half the opening times the travel fraction, so the centre clears exactly opening × travel. Distinct leaves retain separate part IDs, glass slots and pickable frames when they overlap a fixed return. The kick plate fraction sets the lower infill and the stripe position is measured in the glass above it.

Outer splices, handle datums when fitted and threshold are optional markers. The two bearing pads stay under the fixed returns, not the leaves. Fasteners are Near only; handles leave at Far but their logical locations stay available. No motor simulation, train alignment or access policy is implied.

The [shared drawing rules](../construction/README.md) define units, relative frames, material identity, physical limits, LOD omissions, port tolerances, replay and failure modes. World constraints still require a separate host. These examples use the same deterministic builder as unlisted combinations and do not require a random seed.

## Models controls

Under **Interact**, the screen pair travels continuously from closed to
parked on the parallel tracks. Stripes, pulls and hardware move with their own
leaf. Only installed header lamps offer power controls.

These are live [Gallery controls](../../../apps/client/gallery/interactions/README.md), not changes to the signed fixture, colliders or access in a World.

## Editable controls

The first row of the preset table below supplies the defaults. Ranges are inclusive, followed by their step and unit. Ratios are dimensionless. Colour fields accept integer sRGB values; hex notation is used here for the editor. Optional fittings keep their settings while absent. `lod` is a display demand, not a physical setting.

| Key            | Meaning                 | Range / step or choices | Default |
| -------------- | ----------------------- | ----------------------- | ------- |
| `lod`          | Geometry detail         | near, mid, far          | near    |
| `opening`      | Doorway width           | 1.1–3 / 0.01 m          | 1.8     |
| `height`       | Clear opening height    | 1.85–2.75 / 0.01 m      | 2.12    |
| `wing`         | Extra screen each side  | 0.09–1.1 / 0.01 m       | 0.26    |
| `gauge`        | Frame section           | 0.038–0.084 / 0.001 m   | 0.062   |
| `header`       | Motor cover height      | 0.17–0.53 / 0.01 m      | 0.27    |
| `travel`       | Leaf retraction         | 0–1 / 0.01              | 0.18    |
| `kick`         | Kick plate / height     | 0.08–0.6 / 0.01         | 0.22    |
| `waist`        | Stripe above kick plate | 0.15–0.81 / 0.01        | 0.42    |
| `stripes`      | Warning stripes         | 0–4 / 1                 | 2       |
| `guides`       | Mullions per fixed pane | 0–4 / 1                 | 1       |
| `lamps`        | Head lamps              | 0–7 / 1                 | 3       |
| `pull`         | Leaf pulls              | off, on                 | on      |
| `rubber`       | Elastomer               | sRGB8, #000000–#FFFFFF  | #262E35 |
| `heading`      | Facing about vertical   | -180–180 / 1 °          | 0       |
| `steel`        | Frame coating           | sRGB8, #000000–#FFFFFF  | #35505E |
| `alloy`        | Exposed hardware        | sRGB8, #000000–#FFFFFF  | #A6B6BD |
| `wear`         | Surface weathering      | 0–1 / 0.01              | 0.12    |
| `polish`       | Metal polish            | 0–1 / 0.01              | 0.48    |
| `glass`        | Glass tint              | sRGB8, #000000–#FFFFFF  | #85BEC9 |
| `transmission` | Visible transmission    | 0.2–0.9 / 0.01          | 0.66    |
| `lamp`         | Signal lens             | sRGB8, #000000–#FFFFFF  | #53EFD4 |
| `emission`     | Lens self-light         | 0–3 / 0.01 ×            | 0.62    |
| `stripe`       | Contrast markings       | sRGB8, #000000–#FFFFFF  | #FFB32A |

## Measurements and reproduction

Use `npm run dev`, open `/models.html?model=transit-fixtures%2Fplatform-screen`, choose the named preset and **Fit model**. The top sheet follows preset order, left to right, **near**, Day light at 1, grid off. The inspection sheet uses the first preset: front, back, left; right, mid perspective, far perspective. Frames are local **Save PNG** exports from Chromium/SwiftShader at a 1250 × 808 viewport, scaled and compressed for documentation. The test command is `npx vitest run tests/integration/assets/transit-fixtures.test.ts`.

| Editable preset | Description                                      | Triangles N/M/F   | Position, normal and index bytes N/M/F | Draws N/M/F |
| --------------- | ------------------------------------------------ | ----------------- | -------------------------------------- | ----------- |
| Glass barrier   | Partially retracted double leaves.               | 3020 / 1164 / 408 | 104712 / 42696 / 22032                 | 6 / 6 / 6   |
| Open platform   | Full travel, lane clear and overhead indication. | 3020 / 1164 / 408 | 104712 / 42696 / 22032                 | 6 / 6 / 6   |
| Closed screen   | Higher base panels and narrow glass returns.     | 3068 / 1212 / 456 | 107304 / 45288 / 24624                 | 6 / 6 / 6   |
| Atrium leaves   | Wide fixed panes and subtle sightline.           | 2324 / 852 / 360  | 85560 / 31608 / 19440                  | 6 / 6 / 6   |

The default has 63 prepared parts including groups, 2 required supports, 5 optional markers and 23 solid proxies. Counts above exclude transient staging, metadata and rendering overhead. No phone performance claim is made.

![Four sides and two lower-detail views of platform screen doors](inspection.jpg)

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Platform screen doors · Glass barrier**

![Platform screen doors, Glass barrier, rendered in the asset inspector](../previews/hd/platform-screen.jpg)
