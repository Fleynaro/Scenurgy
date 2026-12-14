# Plinth and spire

[Public Space](../README.md) · [Local builder](index.ts) · [SDK construction and LOD policy](../workshop/README.md) · [Tests](../../../tests/integration/assets/public-space.test.ts)

Stepped stone or metal monument. Turn the shaft, trim the point and add radial fluting independently. Provider `public-space:make.memorial` returns one `public-space:kind.memorial` at a local origin on the support plane. Units are metres, Y up, +Z towards the front. See [pack requirements](../AGENTS.md).

## Construction and limits

A stepped plinth centred at grade carries a pedestal, shaft and optional terminal. Inset is spread over the course count. A square pedestal on a round base reduces its half-size by √2 for corner clearance. Radial ribs intersect either the unit circle or a square via the reciprocal maximum direction component. The plate is a blank mounting surface, not generated lettering. The host reads an apex datum even without the terminal. Bolts are near-only; fluting disappears at distance. This is architectural stock, not a generated statue or an assembly of several monuments.

Representative surface addresses (when enabled): `base.step.0`, `base.body`, `base.plate`, `spire.body`, `spire.tip`. Every displayed occurrence maps to its own surface slot even when a draw binds many siblings. The default preparation declares 20 logical nodes, 9 static proxies, 1 required ground contact and 1 optional reference port. The [workshop](../workshop/README.md) explains physical approximations, optical bindings, bounds, failure cases, deterministic replay and the absence of damage rules.

## After building in Models

When **Luminous rings** is enabled and bands exist, one **Shaft rings**
switch powers their surveyed surfaces. Its source follows the shaft taper.
A dark initial intensity keeps the circuit available; blank stone or trim
has no switch. No glow is painted onto the shaft or pavement.

## Actual Models previews

![Four generated Plinth and spire variants, in preset order](examples.jpg)

Run `npm run dev` from the repository root. Open `/models.html?model=public-space%2Fmemorial`, select near detail, Day, Grid off and the default perspective, then Save PNG. Tiles are native browser renders in row-major order, cropped and reduced; set `&preset=Obelisk` to select the first. Presets edit ordinary controls. There is no hidden style selector or random scene seed.

- **Obelisk**: Square courses and a narrow golden terminal.
- **Colonnade**: Round fluted shaft with a flat collar.
- **Iron marker**: Low weathered memorial with dark ribs.
- **Polar beacon**: Needle of steel and illuminated rings.

## Measured cost

Triangles and actual position, normal and index bytes for the default preset. Draws are batched by used appearance, not by part.

| LOD  | Triangles | Bytes | Draws |
| ---- | --------: | ----: | ----: |
| Near |       752 | 30864 |     3 |
| Mid  |       416 | 18096 |     2 |
| Far  |       176 |  7920 |     2 |

## Complete controls

Ranges are inclusive; the quantum is measured from the minimum. Packed colours are sRGB. The editor requires all values. A new SDK request may omit stock settings; a stored recipe must contain every setting except presentation-only `lod`. Optional parts retain their settings when disabled.

| Key           | Meaning                       | Domain / step            | Default   |
| ------------- | ----------------------------- | ------------------------ | --------- |
| `lod`         | Geometry detail               | near, mid, far           | `near`    |
| `width`       | Lowest plinth width           | 1.2 … 5 m / 0.01         | `2.24`    |
| `steps`       | Plinth courses                | 1 … 7 / 1                | `3`       |
| `step`        | Rise per course               | 0.07 … 0.28 m / 0.01     | `0.14`    |
| `inset`       | Total edge retreat            | 0.06 … 0.38 / 0.01       | `0.24`    |
| `round`       | Circular plinth               | false, true              | `false`   |
| `drum`        | Pedestal height               | 0.44 … 2.5 m / 0.01      | `1.1`     |
| `pedestal`    | Pedestal width / upper course | 0.5 … 0.9 / 0.01         | `0.73`    |
| `height`      | Shaft height                  | 0.65 … 7 m / 0.01        | `3.85`    |
| `widthRatio`  | Shaft / pedestal width        | 0.45 … 0.89 / 0.01       | `0.72`    |
| `taper`       | Head / shaft width            | 0.24 … 1 / 0.01          | `0.62`    |
| `turned`      | Turned shaft                  | false, true              | `false`   |
| `tip`         | Terminal height               | 0 … 2 m / 0.01           | `0.72`    |
| `terminal`    | Terminal top / base           | 0.03 … 0.99 / 0.01       | `0.08`    |
| `flutes`      | Standing ribs                 | 0 … 20 / 1               | `0`       |
| `plaque`      | Blank dedication plate        | false, true              | `true`    |
| `studs`       | Corner fasteners              | false, true              | `true`    |
| `bands`       | Shaft rings                   | 0 … 5 / 1                | `2`       |
| `base`        | Pedestal material             | stone, metal             | `stone`   |
| `core`        | Shaft material                | stone, metal, trim       | `stone`   |
| `illuminated` | Luminous rings                | false, true              | `false`   |
| `light`       | Luminescent inlays            | sRGB8 #000000 to #FFFFFF | `#80DFED` |
| `emission`    | Inlay emission                | 0 … 3 × / 0.05           | `0.75`    |
| `stone`       | Stone                         | sRGB8 #000000 to #FFFFFF | `#D5BD9A` |
| `wear`        | Weathering                    | 0 … 1 / 0.01             | `0.11`    |
| `polish`      | Polish                        | 0 … 1 / 0.01             | `0.41`    |
| `metal`       | Frame enamel                  | sRGB8 #000000 to #FFFFFF | `#29494C` |
| `trim`        | Anodized fittings             | sRGB8 #000000 to #FFFFFF | `#CE9849` |

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Plinth and spire · Obelisk**

![Plinth and spire, Obelisk, rendered in the asset inspector](../previews/hd/memorial.jpg)
