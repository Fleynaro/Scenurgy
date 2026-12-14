# Utility pole

[Utilities](../README.md) · [Builder](index.ts) · [Shared SDK, LOD and contact contracts](../construction/README.md)

Tapered mast, graduated crossarms, gussets and individual glazed stud stacks.

A tapered shaft runs from the sole to `datum.tip` at the mast height, beneath the separate crown. The shaft and crossarms share the selected physical stock. `body` in this stock selector means coated steel, not a whole design. Each tier narrows towards the top, with a minimum half-span of 2.35 shaft radii so the pins always have room outside the centre. The neck and ceramic skirts fit the lesser of the local lateral pitch and vertical clearance. Opposing brace directions follow the actual tier rise and half-span.

The near profile bevels milled stock and samples the glaze, the middle reduces radial and corner stations, and the far profile retains the principal shaft, crossarms, necks and first skirts. This standalone mast ends at its individual studs: no wire spans, electrical model or network attachment.

## Editable examples

![Four Models presets](examples.jpg)

- **Timber line**: Two rows and sea-green ceramic skirts.
- **Bare spur**: Low unshod stock with one crossarm and plain pins.
- **Cast arcade**: Square concrete mast, stacked red-brown glazes.
- **Relay tower**: Slim alloy profile with four levels of glazed pins.

## Parameter contract

Full Models values; SDK operation `utilities:make.service-pole` accepts sparse controls except `lod`, which is a separate build demand. Ratios are dimensionless, angle fields use degrees and colour values are packed sRGB integers. All intervals include their endpoints.

| Key       | Meaning                   | Allowed values          | Default    |
| --------- | ------------------------- | ----------------------- | ---------- |
| `lod`     | Geometry detail           | near, mid, far          | `near`     |
| `height`  | Mast height               | 3.25…12 m, step 0.05    | `6.45`     |
| `radius`  | Lower mast radius         | 0.08…0.26 m, step 0.005 | `0.135`    |
| `taper`   | Top / bottom radius       | 0.38…1, step 0.01       | `0.62`     |
| `stock`   | Shaft stock               | wood, body, stone       | `wood`     |
| `squared` | Squared shaft             | false, true             | `false`    |
| `boot`    | Base boot height fraction | 0…0.32, step 0.005      | `0.115`    |
| `collars` | Mast ferrules             | 0…8, step 1             | `3`        |
| `levels`  | Crossarm rows             | 1…4, step 1             | `2`        |
| `span`    | Maximum crossarm span     | 1.45…5.5 m, step 0.05   | `2.65`     |
| `stagger` | Narrowing toward top      | 0…0.48, step 0.01       | `0.17`     |
| `spacing` | Row separation / height   | 0.065…0.14, step 0.005  | `0.095`    |
| `paired`  | Studs on each half arm    | 1…4, step 1             | `2`        |
| `reach`   | Stud row reaches end      | 0.66…0.95, step 0.01    | `0.88`     |
| `fins`    | Ceramic skirts per stud   | 1…5, step 1             | `3`        |
| `brace`   | Diagonal gussets          | false, true             | `true`     |
| `straps`  | Beam retaining straps     | false, true             | `true`     |
| `wood`    | Wood stain                | 0x000000…0xffffff       | `0x895330` |
| `stone`   | Masonry tint              | 0x000000…0xffffff       | `0x9d9d95` |
| `ceramic` | Stud glaze                | 0x000000…0xffffff       | `0x82b8b3` |
| `body`    | Body coating              | 0x000000…0xffffff       | `0x4a5962` |
| `trim`    | Edge hardware             | 0x000000…0xffffff       | `0xb29461` |
| `inset`   | Recess finish             | 0x000000…0xffffff       | `0x262d32` |
| `wear`    | Weathering                | 0…1, step 0.01          | `0.2`      |
| `gloss`   | Polish                    | 0…1, step 0.01          | `0.42`     |

## Capture and cost

Run `npm run dev`; open `/models.html?model=utilities%2Fservice-pole`, choose **Timber line**, turn Grid off, choose Day and use Save PNG. The strip shows front, back, left, right and then the fitted near, mid and far perspective views. [Focused geometry and replay tests](../../../tests/integration/assets/utilities.test.ts) run separately from rendering.

![Orthographic and LOD inspection](inspection.jpg)

Default rig-free recipe: 71 hierarchy records, 1 support(s), 1 reference port(s), 7 conservative structural collider(s). Measured typed geometry only, not GPU memory or device FPS.

| LOD  | Triangles | Buffer bytes | Draws |
| ---- | --------: | -----------: | ----: |
| Near |      3360 |       143760 |     5 |
| Mid  |      2048 |        88656 |     5 |
| Far  |       576 |        25296 |     4 |

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Utility pole · Timber line**

![Utility pole, Timber line, rendered in the asset inspector](../previews/hd/service-pole.jpg)
