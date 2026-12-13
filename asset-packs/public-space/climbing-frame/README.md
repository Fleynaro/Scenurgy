# Climbing frame

[Public Space](../README.md) · [Local builder](index.ts) · [SDK construction and LOD policy](../workshop/README.md) · [Tests](../../../tests/integration/assets/public-space.test.ts)

Open triangulated climbing dome, tapered climbing tower or twisted frame. Control the ring phase and meridian. Provider `public-space:make.climbing-frame` returns one `public-space:kind.climbing-frame` at a local origin on the support plane. Units are metres, Y up, +Z towards the front. See [pack requirements](../AGENTS.md).

## Construction and limits

A shared station function samples an addressable sequence of regular polygons in XZ. The meridian interpolates a linear cone and a cosine arc with matching endpoints. Signed twist is measured in bay widths per tier, so lateral branches and diagonals use the same phase. The opposite diagonal reverses for negative winding. Sockets contact the ground below the first belt; an attachment datum is located on the last ring. Joint sleeves are absent at far detail. Optional crown spokes converge at their own hub. No player traversal, load certification or climbing motion is implied.

Representative surface addresses (when enabled): `belt0.0.shoe`, `belt0.0.rail`, `belt0.0.strut`, `belt0.0.diagonal`, `crown.hub`. Every displayed occurrence maps to its own surface slot even when a draw binds many siblings. The default preparation declares 208 logical nodes, 151 static proxies, 10 required ground contacts and 1 optional reference port. The [workshop](../workshop/README.md) explains physical approximations, optical bindings, bounds, failure cases, deterministic replay and the absence of damage rules.

## Actual Models previews

![Four generated Climbing frame variants, in preset order](examples.jpg)

Run `npm run dev` from the repository root. Open `/models.html?model=public-space%2Fclimbing-frame`, select near detail, Day, Grid off and the default perspective, then Save PNG. Tiles are native browser renders in row-major order, cropped and reduced; set `&preset=Sun%20dome` to select the first. Presets edit ordinary controls. There is no hidden style selector or random scene seed.

- **Sun dome**: Twisted triangular belts with sleeve joints.
- **Rope tower**: Open vertical bays and timber climbing bars.
- **Spiral**: Blue half-turn lattice with a wide open crown.
- **Low pyramid**: Five ribs rise from a broad pentagonal footing.

## Measured cost

Triangles and actual position, normal and index bytes for the default preset. Draws are batched by used appearance, not by part.

| LOD  | Triangles |  Bytes | Draws |
| ---- | --------: | -----: | ----: |
| Near |     12864 | 395568 |     3 |
| Mid  |      8040 | 250848 |     3 |
| Far  |      3624 | 115968 |     3 |

## Complete controls

Ranges are inclusive; the quantum is measured from the minimum. Packed colours are sRGB. The editor requires all values. A new SDK request may omit stock settings; a stored recipe must contain every setting except presentation-only `lod`. Optional parts retain their settings when disabled.

| Key           | Meaning                   | Domain / step            | Default   |
| ------------- | ------------------------- | ------------------------ | --------- |
| `lod`         | Geometry detail           | near, mid, far           | `near`    |
| `radius`      | Base radius               | 0.9 … 3.6 m / 0.01       | `1.95`    |
| `height`      | Crown height              | 1.1 … 3.7 m / 0.01       | `1.98`    |
| `sides`       | Struts per belt           | 5 … 16 / 1               | `10`      |
| `tiers`       | Stacked belts             | 2 … 6 / 1                | `4`       |
| `taper`       | Crown / base radius       | 0.09 … 0.8 / 0.01        | `0.21`    |
| `convexity`   | Meridian fullness         | 0 … 1 / 0.01             | `0.73`    |
| `twist`       | Offset per belt (in bays) | -0.5 … 0.5 / 0.01        | `0.5`     |
| `radiusBar`   | Tube radius               | 0.015 … 0.047 m / 0.001  | `0.026`   |
| `joint`       | Hub / tube radius         | 1.15 … 2.34 / 0.01       | `1.67`    |
| `triangulate` | Second diagonal           | false, true              | `true`    |
| `footRing`    | Lower rail                | false, true              | `true`    |
| `spokes`      | Crown spokes              | false, true              | `true`    |
| `alternate`   | Alternate belt colours    | false, true              | `true`    |
| `frame`       | Strut material            | metal, timber            | `metal`   |
| `pad`         | Joint sleeves             | sRGB8 #000000 to #FFFFFF | `#DEE8DF` |
| `timber`      | Timber stain              | sRGB8 #000000 to #FFFFFF | `#9A6036` |
| `wear`        | Weathering                | 0 … 1 / 0.01             | `0.11`    |
| `polish`      | Polish                    | 0 … 1 / 0.01             | `0.41`    |
| `metal`       | Frame enamel              | sRGB8 #000000 to #FFFFFF | `#29494C` |
| `trim`        | Anodized fittings         | sRGB8 #000000 to #FFFFFF | `#CE9849` |

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Climbing frame · Sun dome**

![Climbing frame, Sun dome, rendered in the asset inspector](../previews/hd/climbing-frame.jpg)
