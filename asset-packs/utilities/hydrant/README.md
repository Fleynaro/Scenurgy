# Hydrant casting

[Utilities](../README.md) · [Builder](index.ts) · [Shared SDK, LOD and contact contracts](../construction/README.md)

Decorative sealed casting with clocked branches, bonnet, bolted base and keeper.

The concentric foot, skirt, cylinder, collar and tapered bonnet meet at normalized height stations. An individual outlet turns its own local axis around the central stem; `spread` is the total arc when there is more than one stub. Stub radius is limited to 8.3% of casting height to preserve room around the bonnet. `datum.crown` is the top of the external silhouette. Each `datum.stub.N` records a closed cap face with outward local +Y, not an operational connection.

A static U-shaped chain uses equally sized, independently pickable bored links. The count follows available clearance and stations come from inverting the arc length of the drape, so links do not shrink at the bottom of the loop. Near adds the chain and flange studs. Middle retains skirt ribs and cap hardware. Far retains the cast body and sealed branches. The casing remains sealed; no hydraulic behaviour is exposed.

## After building in Models

Near and mid expose **Cap** indexing on each visible external hex fitting.
The cover and hex head turn together about their own surveyed radial axis,
without moving the keeper links, collar, other outlets or bonnet. The far
representation has no indexed hardware. Nothing detaches, and the model
has no valve, water service or fluid behaviour.

## Editable examples

![Four Models presets](examples.jpg)

- **Dock red**: Scarlet post with brass caps and draped keeper.
- **Old brass**: A single short cast neck with dark patina.
- **Industrial yellow**: Broad two-branch shell with contrasting cap faces.
- **Polar marker**: Tall four-way white exterior with copper bands.

## Parameter contract

Full Models values; SDK operation `utilities:make.hydrant` accepts sparse controls except `lod`, which is a separate build demand. Ratios are dimensionless, angle fields use degrees and colour values are packed sRGB integers. All intervals include their endpoints.

| Key         | Meaning                  | Allowed values         | Default    |
| ----------- | ------------------------ | ---------------------- | ---------- |
| `lod`       | Geometry detail          | near, mid, far         | `near`     |
| `height`    | Casting height           | 0.53…1.49 m, step 0.01 | `0.91`     |
| `radius`    | Barrel radius            | 0.07…0.2 m, step 0.002 | `0.116`    |
| `flare`     | Foot / barrel radius     | 1.15…1.9, step 0.01    | `1.46`     |
| `shoe`      | Skirt fraction           | 0.1…0.34, step 0.01    | `0.19`     |
| `shoulder`  | Outlets / casting height | 0.49…0.65, step 0.01   | `0.59`     |
| `crown`     | Crown fraction           | 0.12…0.22, step 0.01   | `0.17`     |
| `tip`       | Crown top / base         | 0.28…0.87, step 0.01   | `0.46`     |
| `branches`  | Capped stubs             | 1…4, step 1            | `3`        |
| `spread`    | Outlet arc               | 115…270 °, step 1      | `206`      |
| `stub`      | Outlet radius / body     | 0.21…0.53, step 0.01   | `0.39`     |
| `extension` | Projection / radius      | 0.38…1.25, step 0.01   | `0.82`     |
| `bolts`     | Flange bolts             | 0…16, step 1           | `8`        |
| `ribs`      | Skirt ribs               | 0…20, step 1           | `10`       |
| `collars`   | Raised bands             | 0…4, step 1            | `2`        |
| `chain`     | Decorative keeper chain  | false, true            | `true`     |
| `chainDrop` | Keeper drop / barrel     | 0.1…0.27, step 0.01    | `0.21`     |
| `body`      | Body coating             | 0x000000…0xffffff      | `0xc24031` |
| `trim`      | Edge hardware            | 0x000000…0xffffff      | `0xe1ac56` |
| `inset`     | Recess finish            | 0x000000…0xffffff      | `0x40484d` |
| `wear`      | Weathering               | 0…1, step 0.01         | `0.2`      |
| `gloss`     | Polish                   | 0…1, step 0.01         | `0.42`     |

## Capture and cost

Run `npm run dev`; open `/models.html?model=utilities%2Fhydrant`, choose **Dock red**, turn Grid off, choose Day and use Save PNG. The strip shows front, back, left, right and then the fitted near, mid and far perspective views. [Focused geometry and replay tests](../../../tests/integration/assets/utilities.test.ts) run separately from rendering.

![Orthographic and LOD inspection](inspection.jpg)

Default rig-free recipe: 65 hierarchy records, 1 support(s), 4 reference port(s), 15 conservative structural collider(s). Measured typed geometry only, not GPU memory or device FPS.

| LOD  | Triangles | Buffer bytes | Draws |
| ---- | --------: | -----------: | ----: |
| Near |      4640 |       218592 |     3 |
| Mid  |      1440 |        61920 |     3 |
| Far  |       472 |        20544 |     3 |

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Hydrant casting · Dock red**

![Hydrant casting, Dock red, rendered in the asset inspector](../previews/hd/hydrant.jpg)
