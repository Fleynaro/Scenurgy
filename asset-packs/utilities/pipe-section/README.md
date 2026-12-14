# Pipe section

[Utilities](../README.md) · [Builder](index.ts) · [Shared SDK, LOD and contact contracts](../construction/README.md)

Through-bored shell with independent end collars, blank plates and support saddles.

The length runs along Z. The two face datums `datum.rear` and `datum.front` have outward-facing local +Y axes at −length/2 and +length/2. They are pose references only: no neighbour is sought or altered. Each end chooses a bell, flange, blank cap or plain tube independently. A bell expands outside a constant bore; only a cap inserts a physical disk into the bore. Bolt controls apply to flanges and caps, with extra clocking only on the positive end.

Diameters and ribs are derived from `radius`; `wall` is the solid fraction of radius. Two feet are spaced by `pads × length`. Their height includes the largest end or band and a small trim allowance. Bolts can project beyond the nominal planes. Contact boxes deliberately reserve the tube volume even where an optical ray sees through. Mid approximates circular stock with fewer sectors and far removes bolt heads, straps and ribs while preserving open versus capped mouths. No networks or flow mechanics.

## Editable examples

![Four Models presets](examples.jpg)

- **Pier span**: Open bell and bolted face on two concrete saddles.
- **Kiln clay**: Slim coated span with one simple flared joint.
- **Cold return**: A closed rear and close-spaced bands.
- **Dock blank**: Single capped termination with a wider orange face.

## Parameter contract

Full Models values; SDK operation `utilities:make.pipe-section` accepts sparse controls except `lod`, which is a separate build demand. Ratios are dimensionless, angle fields use degrees and colour values are packed sRGB integers. All intervals include their endpoints.

| Key          | Meaning                      | Allowed values           | Default    |
| ------------ | ---------------------------- | ------------------------ | ---------- |
| `lod`        | Geometry detail              | near, mid, far           | `near`     |
| `length`     | Face-to-face length          | 0.8…6 m, step 0.05       | `2.35`     |
| `radius`     | Outside radius               | 0.075…0.6 m, step 0.005  | `0.245`    |
| `wall`       | Wall / radius                | 0.06…0.4, step 0.01      | `0.13`     |
| `rear`       | Negative Z fitting           | bell, plain, flange, cap | `bell`     |
| `front`      | Positive Z fitting           | flange, plain, bell, cap | `flange`   |
| `rearLip`    | Rear collar / radius         | 1.12…1.62, step 0.01     | `1.28`     |
| `frontLip`   | Front collar / radius        | 1.12…1.62, step 0.01     | `1.43`     |
| `rearBolts`  | Rear bolt count              | 0…16, step 1             | `6`        |
| `frontBolts` | Front bolt count             | 0…16, step 1             | `10`       |
| `clock`      | Front bolt clock             | -180…180 °, step 1       | `0`        |
| `bands`      | Stiffening ribs              | 0…12, step 1             | `3`        |
| `ridge`      | Rib height / radius          | 0.02…0.17, step 0.01     | `0.08`     |
| `rise`       | Space beneath largest collar | 0.03…0.63 m, step 0.01   | `0.09`     |
| `pads`       | Support spacing / length     | 0.41…0.63, step 0.01     | `0.57`     |
| `keeper`     | Saddle straps                | false, true              | `true`     |
| `stone`      | Bearer concrete              | 0x000000…0xffffff        | `0xb6ad9b` |
| `body`       | Body coating                 | 0x000000…0xffffff        | `0x678481` |
| `trim`       | Edge hardware                | 0x000000…0xffffff        | `0xd3ac6d` |
| `inset`      | Recess finish                | 0x000000…0xffffff        | `0x262d32` |
| `wear`       | Weathering                   | 0…1, step 0.01           | `0.2`      |
| `gloss`      | Polish                       | 0…1, step 0.01           | `0.42`     |

## Capture and cost

Run `npm run dev`; open `/models.html?model=utilities%2Fpipe-section`, choose **Pier span**, turn Grid off, choose Day and use Save PNG. The strip shows front, back, left, right and then the fitted near, mid and far perspective views. [Focused geometry and replay tests](../../../tests/integration/assets/utilities.test.ts) run separately from rendering.

![Orthographic and LOD inspection](inspection.jpg)

Default rig-free recipe: 27 hierarchy records, 2 support(s), 2 reference port(s), 5 conservative structural collider(s). Measured typed geometry only, not GPU memory or device FPS.

| LOD  | Triangles | Buffer bytes | Draws |
| ---- | --------: | -----------: | ----: |
| Near |      2640 |       139104 |     4 |
| Mid  |      1456 |        75552 |     4 |
| Far  |       288 |        15264 |     4 |

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Pipe section · Pier span**

![Pipe section, Pier span, rendered in the asset inspector](../previews/hd/pipe-section.jpg)
