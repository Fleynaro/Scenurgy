# Water stand

[Utilities](../README.md) · [Builder](index.ts) · [Shared SDK, LOD and contact contracts](../construction/README.md)

Exterior tap pedestal, optional opposing spout, relief ribs and open catch bowls.

A tapered base and trim support a round, hexagonal or square post. For each rib the builder intersects a radial ray with the actual cross-section: circular radius, square face or hexagonal apothem. This seats the ribs instead of leaving them floating. `column=body` selects the steel coating; the stone option uses the concrete substrate. The independent opposite spout mirrors the local Z station. A disk below an annular wall forms a real recessed catch basin with a separately addressable drain.

If a requested basin leaves insufficient clearance below the spout, preparation refuses rather than moving either component. `datum.front` and the optional rear datum face down from the lip. Disabling bowls also removes their brackets. Mid reduces profile sampling, far omits flutes, handles and ornamental bands but retains the post, spouts, basins and permanent supports. Dry exterior only; no fluid simulation.

## After building in Models

Front and optional rear crossheads turn independently around their own stems.
A short stand-off limits the sweep to protect the column. The delivery arm,
spout and basin remain fixed. Far detail has no handles and therefore no
control. Turning a handle does not simulate running water.

## Editable examples

![Four Models presets](examples.jpg)

- **Garden brass**: Fluted green post with a single gold spout.
- **Stone courtyard**: Hexagonal column and twin catch bowls.
- **Rural standpipe**: Single spout, weathered column and no basin.
- **Concourse post**: Square alloy pedestal and polished outlets.

## Parameter contract

Full Models values; SDK operation `utilities:make.water-stand` accepts sparse controls except `lod`, which is a separate build demand. Ratios are dimensionless, angle fields use degrees and colour values are packed sRGB integers. All intervals include their endpoints.

| Key           | Meaning                | Allowed values            | Default    |
| ------------- | ---------------------- | ------------------------- | ---------- |
| `lod`         | Geometry detail        | near, mid, far            | `near`     |
| `height`      | Pedestal height        | 0.81…1.94 m, step 0.01    | `1.29`     |
| `radius`      | Column radius          | 0.075…0.21 m, step 0.001  | `0.112`    |
| `column`      | Column stock           | body, stone               | `body`     |
| `sides`       | Column section         | round, hex, box           | `round`    |
| `shoe`        | Plinth / column radius | 1.25…2.32, step 0.01      | `1.55`     |
| `mouldings`   | Foot mouldings         | 0…5, step 1               | `3`        |
| `flutes`      | Vertical ribs          | 0…20, step 1              | `12`       |
| `cap`         | Top taper              | 0.18…1, step 0.01         | `0.45`     |
| `dual`        | Opposite outlet        | false, true               | `false`    |
| `tapHeight`   | Tap station / height   | 0.68…0.85, step 0.01      | `0.76`     |
| `reach`       | Stand-off past post    | 0.15…0.43 m, step 0.005   | `0.235`    |
| `drop`        | Spout drop             | 0.045…0.13 m, step 0.005  | `0.075`    |
| `tapSize`     | Spout radius           | 0.012…0.036 m, step 0.001 | `0.022`    |
| `bowls`       | Recessed catch basins  | false, true               | `true`     |
| `basinHeight` | Basin / height         | 0.22…0.47, step 0.01      | `0.34`     |
| `basin`       | Basin radius / reach   | 0.65…1, step 0.01         | `0.88`     |
| `braces`      | Basin bracket          | false, true               | `true`     |
| `stone`       | Cast stone tint        | 0x000000…0xffffff         | `0xb7afa2` |
| `body`        | Body coating           | 0x000000…0xffffff         | `0x317068` |
| `trim`        | Edge hardware          | 0x000000…0xffffff         | `0xd9b66c` |
| `inset`       | Recess finish          | 0x000000…0xffffff         | `0x262d32` |
| `wear`        | Weathering             | 0…1, step 0.01            | `0.2`      |
| `gloss`       | Polish                 | 0…1, step 0.01            | `0.42`     |

## Capture and cost

Run `npm run dev`; open `/models.html?model=utilities%2Fwater-stand`, choose **Garden brass**, turn Grid off, choose Day and use Save PNG. The strip shows front, back, left, right and then the fitted near, mid and far perspective views. [Focused geometry and replay tests](../../../tests/integration/assets/utilities.test.ts) run separately from rendering.

![Orthographic and LOD inspection](inspection.jpg)

Default rig-free recipe: 35 hierarchy records, 1 support(s), 2 reference port(s), 10 conservative structural collider(s). Measured typed geometry only, not GPU memory or device FPS.

| LOD  | Triangles | Buffer bytes | Draws |
| ---- | --------: | -----------: | ----: |
| Near |      3200 |       147984 |     4 |
| Mid  |      1728 |        80016 |     4 |
| Far  |       432 |        20832 |     4 |

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Water stand · Garden brass**

![Water stand, Garden brass, rendered in the asset inspector](../previews/hd/water-stand.jpg)
