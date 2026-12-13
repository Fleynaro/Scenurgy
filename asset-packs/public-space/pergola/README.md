# Open pergola

[Public Space](../README.md) · [Local builder](index.ts) · [SDK construction and LOD policy](../workshop/README.md) · [Tests](../../../tests/integration/assets/public-space.test.ts)

An open post-and-beam trellis with a variable ridge, two independent directional grids and optional rear lattice. Provider `public-space:make.pergola` returns one `public-space:kind.pergola` at a local origin on the support plane. Units are metres, Y up, +Z towards the front. See [pack requirements](../AGENTS.md).

## Construction and limits

X spans each transverse post pair. Z spans the repeated bays and longitudinal beams; the optional spaced rear lattice is on negative Z. Independent rafter and lath counts define a two-directional open shade grid. Crown elevation falls linearly from ridge to outer eave. Rafter thickness is measured normal to its slope. Each wing has a bearing exactly as high as the crown at the inner support line, and a ridge purlin fills the square-cut notch. Flat profiles require neither spacer. End caps and socket collars disappear at distance. Supports occur at each post and the ridge is an optional reference. This is openwork, not an enclosed waiting shelter or weatherproof roof.

Representative surface addresses (when enabled): `pier1.0.post`, `roof.beam.1`, `rafter0.bearing.1`, `rafter0.wing.1`, `shade.lath.0`. Every displayed occurrence maps to its own surface slot even when a draw binds many siblings. The default preparation declares 133 logical nodes, 89 static proxies, 6 required ground contacts and 1 optional reference port. The [workshop](../workshop/README.md) explains physical approximations, optical bindings, bounds, failure cases, deterministic replay and the absence of damage rules.

## Actual Models previews

![Four generated Open pergola variants, in preset order](examples.jpg)

Run `npm run dev` from the repository root. Open `/models.html?model=public-space%2Fpergola`, select near detail, Day, Grid off and the default perspective, then Save PNG. Tiles are native browser renders in row-major order, cropped and reduced; set `&preset=Garden%20oak` to select the first. Presets edit ordinary controls. There is no hidden style selector or random scene seed.

- **Garden oak**: Twin bays and open lathing.
- **Portico**: Wide arches and a rear screen.
- **Sun blades**: Long steel colonnade with an open sky.
- **Weathered arbor**: Shallow sparse trellis over a narrow span.

## Measured cost

Triangles and actual position, normal and index bytes for the default preset. Draws are batched by used appearance, not by part.

| LOD  | Triangles |  Bytes | Draws |
| ---- | --------: | -----: | ----: |
| Near |      5616 | 241488 |     3 |
| Mid  |      3744 | 162864 |     3 |
| Far  |      1424 |  64080 |     2 |

## Complete controls

Ranges are inclusive; the quantum is measured from the minimum. Packed colours are sRGB. The editor requires all values. A new SDK request may omit stock settings; a stored recipe must contain every setting except presentation-only `lod`. Optional parts retain their settings when disabled.

| Key        | Meaning                    | Domain / step            | Default   |
| ---------- | -------------------------- | ------------------------ | --------- |
| `lod`      | Geometry detail            | near, mid, far           | `near`    |
| `span`     | Transverse post spacing    | 1.8 … 6 m / 0.01         | `3.6`     |
| `depth`    | End frame spacing          | 1.6 … 10 m / 0.01        | `4.4`     |
| `bays`     | Longitudinal bays          | 1 … 4 / 1                | `2`       |
| `height`   | Beam underside             | 1.95 … 4.6 m / 0.01      | `2.42`    |
| `post`     | Post width                 | 0.08 … 0.25 m / 0.005    | `0.155`   |
| `turned`   | Round posts                | false, true              | `false`   |
| `brace`    | Knee fraction of half span | 0 … 0.72 / 0.01          | `0.47`    |
| `beam`     | Beam depth                 | 0.11 … 0.34 m / 0.01     | `0.22`    |
| `eaves`    | Roof overhang              | 0.08 … 0.9 m / 0.01      | `0.36`    |
| `rafters`  | Transverse rafters         | 3 … 24 / 1               | `11`      |
| `arch`     | Rafter crown rise          | 0 … 1.15 m / 0.01        | `0.25`    |
| `laths`    | Shade laths                | 0 … 32 / 1               | `15`      |
| `shade`    | Lath fill fraction         | 0.12 … 0.94 / 0.01       | `0.56`    |
| `screen`   | Rear screen uprights       | 0 … 19 / 1               | `0`       |
| `lower`    | Screen bottom clearance    | 0.15 … 0.95 m / 0.01     | `0.36`    |
| `supports` | Post material              | timber, metal            | `timber`  |
| `roofing`  | Roof material              | timber, metal, trim      | `timber`  |
| `trimEnds` | Decorative end shoes       | false, true              | `true`    |
| `timber`   | Timber stain               | sRGB8 #000000 to #FFFFFF | `#9A6036` |
| `wear`     | Weathering                 | 0 … 1 / 0.01             | `0.11`    |
| `polish`   | Polish                     | 0 … 1 / 0.01             | `0.41`    |
| `metal`    | Frame enamel               | sRGB8 #000000 to #FFFFFF | `#29494C` |
| `trim`     | Anodized fittings          | sRGB8 #000000 to #FFFFFF | `#CE9849` |

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Open pergola · Garden oak**

![Open pergola, Garden oak, rendered in the asset inspector](../previews/hd/pergola.jpg)
