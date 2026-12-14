# Storm drain grate

[Utilities](../README.md) · [Builder](index.ts) · [Shared SDK, LOD and contact contracts](../construction/README.md)

Open slats and cross-ties, recessed wear strips and hinge ears.

An open rectangular casting surrounds orthogonal sets of bars. Each long bar occupies `fill` of its own cell and sits above the cross-ties; `crown` narrows the independent top wearing strip. A quarter turn swaps the rack and tie directions **inside** the same frame. The rear ears define the pin axis for Models when present. The two support contacts lie on opposing rails and `datum.top` is at the frame centre at rim height. The perimeter uses a deliberately solid conservative foot-contact box: a vertical optical probe can still pass between bars. No ground cut is made.

`missing` is a 1-based occurrence index, or 0 to keep all slats. An index greater than `bars` is rejected; other bar IDs do not shift. The near level includes edge studs, mid retains the wearing strips and hinges, and far retains the actual slats, ties and open frame.

## After building in Models

With hinge ears, the casting and complete grating tip up on the surveyed
rear pin. Otherwise the rack and optional ties lift out of a stationary frame
and settle beside it. Their lowest **present** member rests on grade, even
when the ties or a slat were omitted. No underground installation is created.

## Editable examples

![Four Models presets](examples.jpg)

- **Quayside**: Long slats with two transverse ties.
- **Broken iron**: A single missing crossbar and heavy oxidation.
- **Promenade**: Narrow stainless trench cover with warm brass edges.
- **Intake grid**: Open lattice in a deep perimeter.

## Parameter contract

Full Models values; SDK operation `utilities:make.drain-grate` accepts sparse controls except `lod`, which is a separate build demand. Ratios are dimensionless, angle fields use degrees and colour values are packed sRGB integers. All intervals include their endpoints.

| Key          | Meaning                        | Allowed values           | Default    |
| ------------ | ------------------------------ | ------------------------ | ---------- |
| `lod`        | Geometry detail                | near, mid, far           | `near`     |
| `width`      | Outside width                  | 0.32…2.8 m, step 0.01    | `0.88`     |
| `depth`      | Outside depth                  | 0.28…1.7 m, step 0.01    | `0.52`     |
| `height`     | Casting depth                  | 0.035…0.16 m, step 0.005 | `0.075`    |
| `opening`    | Inner / outer span             | 0.68…0.94, step 0.01     | `0.86`     |
| `bars`       | Longitudinal bars              | 2…26, step 1             | `10`       |
| `cross`      | Underslung ties                | 0…9, step 1              | `2`        |
| `transverse` | Swap slat direction            | false, true              | `false`    |
| `fill`       | Bar / cell width               | 0.14…0.84, step 0.01     | `0.47`     |
| `tieFill`    | Tie / cell width               | 0.08…0.49, step 0.01     | `0.19`     |
| `recess`     | Bar drop / frame depth         | 0…0.22, step 0.01        | `0.08`     |
| `crown`      | Top / base bar width           | 0.6…1, step 0.01         | `0.82`     |
| `missing`    | First broken slat (0 = intact) | 0…26, step 1             | `0`        |
| `lugs`       | Edge hinge ears                | false, true              | `true`     |
| `studs`      | Studs per long edge            | 0…12, step 1             | `4`        |
| `body`       | Body coating                   | 0x000000…0xffffff        | `0x555f63` |
| `trim`       | Edge hardware                  | 0x000000…0xffffff        | `0x967956` |
| `inset`      | Recess finish                  | 0x000000…0xffffff        | `0x262d32` |
| `wear`       | Weathering                     | 0…1, step 0.01           | `0.2`      |
| `gloss`      | Polish                         | 0…1, step 0.01           | `0.42`     |

## Capture and cost

Run `npm run dev`; open `/models.html?model=utilities%2Fdrain-grate`, choose **Quayside**, turn Grid off, choose Day and use Save PNG. The strip shows front, back, left, right and then the fitted near, mid and far perspective views. [Focused geometry and replay tests](../../../tests/integration/assets/utilities.test.ts) run separately from rendering.

![Orthographic and LOD inspection](inspection.jpg)

Default rig-free recipe: 42 hierarchy records, 2 support(s), 1 reference port(s), 11 conservative structural collider(s). Measured typed geometry only, not GPU memory or device FPS.

| LOD  | Triangles | Buffer bytes | Draws |
| ---- | --------: | -----------: | ----: |
| Near |      1536 |        67296 |     3 |
| Mid  |       896 |        39648 |     3 |
| Far  |       224 |        10368 |     2 |

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Storm drain grate · Quayside**

![Storm drain grate, Quayside, rendered in the asset inspector](../previews/hd/drain-grate.jpg)
