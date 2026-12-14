# Service cabinet

[Utilities](../README.md) · [Builder](index.ts) · [Shared SDK, LOD and contact contracts](../construction/README.md)

Closed weatherproof exterior with separately modelled leaves, vents and hardware.

The base is centred on the floor. With a nonzero plinth the body and doors rise together. Bay width is `width / bays`; border, hinges, handles, indicators and light shields use that local scale. Repeated vent banks have separate recessed panels and true tilted slats, not a texture suggesting cuts into the case. `datum.front` is the cover face at the vertical centre of the leaves. The near profile rounds corners, mid simplifies stock while retaining louvers and hardware, and far keeps the doors, visor, service stripe and grille backings.

Set either `slots` or `vents` to zero to omit the grilles. Indicators are opaque emissive geometry without scene lights. No functional electronics, hollow interior or placement is provided.

## After building in Models

Each protective cover opens separately over the **sealed backing**.
Its handle, stripe, indicator inserts and every fitted vent bank travel together.
The gasket, hinge blocks, visor and other bays stay still. Simplifying away a
visible hinge block does not move the bearing line. Each bay with indicator inserts
also has an independent live brightness target. It acts on those moving
inserts, not the surrounding door or a fixed point in space. Zero emission
starts an installed bank off (rated 0.7×); absent or black indicators and Far
LOD provide no action. This is not a simulation of the electronics.

## Editable examples

![Four Models presets](examples.jpg)

- **Verge cabinet**: Twin service leaves and a rain lip.
- **Weathered kiosk**: Tall, weathered enclosure with simple single door.
- **Depot bank**: Four bright, independently labelled service bays.
- **Relay vault**: Clean polished casing and cool indicator strips.

## Parameter contract

Full Models values; SDK operation `utilities:make.service-cabinet` accepts sparse controls except `lod`, which is a separate build demand. Ratios are dimensionless, angle fields use degrees and colour values are packed sRGB integers. All intervals include their endpoints.

| Key          | Meaning                       | Allowed values         | Default    |
| ------------ | ----------------------------- | ---------------------- | ---------- |
| `lod`        | Geometry detail               | near, mid, far         | `near`     |
| `width`      | Case width                    | 0.44…2.7 m, step 0.01  | `1.15`     |
| `depth`      | Case depth                    | 0.25…1.3 m, step 0.01  | `0.48`     |
| `height`     | Shell height                  | 0.64…2.35 m, step 0.01 | `1.31`     |
| `plinth`     | Concrete plinth               | 0…0.42 m, step 0.01    | `0.14`     |
| `bays`       | Doors                         | 1…4, step 1            | `2`        |
| `border`     | Door border / bay             | 0.025…0.09, step 0.005 | `0.045`    |
| `hood`       | Rain visor projection / depth | 0…0.42, step 0.01      | `0.14`     |
| `slope`      | Roof lip taper                | 0.75…1, step 0.01      | `0.91`     |
| `slots`      | Slats per grille              | 0…11, step 1           | `6`        |
| `vents`      | Grilles per door              | 0…2, step 1            | `2`        |
| `opening`    | Intake width / door           | 0.43…0.93, step 0.01   | `0.77`     |
| `shutter`    | Slat inclination              | 0…48 °, step 1         | `25`       |
| `grab`       | Raised handle                 | false, true            | `true`     |
| `hinge`      | Visible hinge blocks          | 0…5, step 1            | `3`        |
| `indicators` | Indicator lenses              | 0…4, step 1            | `2`        |
| `stripe`     | Painted service stripe        | false, true            | `true`     |
| `stone`      | Plinth                        | 0x000000…0xffffff      | `0x908e86` |
| `signal`     | Indicator colour              | 0x000000…0xffffff      | `0x80ebc0` |
| `emission`   | Lens self-light               | 0…3 ×, step 0.05       | `0.7`      |
| `body`       | Body coating                  | 0x000000…0xffffff      | `0x768b80` |
| `trim`       | Edge hardware                 | 0x000000…0xffffff      | `0xd6d8c2` |
| `inset`      | Recess finish                 | 0x000000…0xffffff      | `0x262d32` |
| `wear`       | Weathering                    | 0…1, step 0.01         | `0.2`      |
| `gloss`      | Polish                        | 0…1, step 0.01         | `0.42`     |

## Capture and cost

Run `npm run dev`; open `/models.html?model=utilities%2Fservice-cabinet`, choose **Verge cabinet**, turn Grid off, choose Day and use Save PNG. The strip shows front, back, left, right and then the fitted near, mid and far perspective views. [Focused geometry and replay tests](../../../tests/integration/assets/utilities.test.ts) run separately from rendering.

![Orthographic and LOD inspection](inspection.jpg)

Default rig-free recipe: 64 hierarchy records, 1 support(s), 1 reference port(s), 5 conservative structural collider(s). Measured typed geometry only, not GPU memory or device FPS.

| LOD  | Triangles | Buffer bytes | Draws |
| ---- | --------: | -----------: | ----: |
| Near |      2688 |       115584 |     6 |
| Mid  |      1792 |        77952 |     6 |
| Far  |       176 |         7920 |     4 |

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Service cabinet · Verge cabinet**

![Service cabinet, Verge cabinet, rendered in the asset inspector](../previews/hd/service-cabinet.jpg)
