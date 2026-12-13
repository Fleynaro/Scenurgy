# Sports goal

[Public Space](../README.md) · [Local builder](index.ts) · [SDK construction and LOD policy](../workshop/README.md) · [Tests](../../../tests/integration/assets/public-space.test.ts)

A single open goal with independent return geometry, marks and a sagging, optically open net. Provider `public-space:make.sports-goal` returns one `public-space:kind.sports-goal` at a local origin on the support plane. Units are metres, Y up, +Z towards the front. See [pack requirements](../AGENTS.md).

## Construction and limits

The empty mouth faces +Z, with returns extending into −Z. The designated clear width and height exclude upright and crossbar radii. Four contacts support the frame and the mouth has an optional datum. Rear slack is a product of two linear hats so it vanishes on the boundary. Vertical and horizontal cords interpolate this same surface, including the return across the roof and sides. Odd strands disappear at middle detail and the remaining net at far detail. With the net disabled its parts are absent at all levels. No collision sheet fills the mouth; this is not cloth dynamics or score detection.

Representative surface addresses (when enabled): `upright1.leg`, `frame.crossbar`, `upright1.return`, `net.warp.1`, `net.weft.1`. Every displayed occurrence maps to its own surface slot even when a draw binds many siblings. The default preparation declares 63 logical nodes, 11 static proxies, 4 required ground contacts and 1 optional reference port. The [workshop](../workshop/README.md) explains physical approximations, optical bindings, bounds, failure cases, deterministic replay and the absence of damage rules.

## Actual Models previews

![Four generated Sports goal variants, in preset order](examples.jpg)

Run `npm run dev` from the repository root. Open `/models.html?model=public-space%2Fsports-goal`, select near detail, Day, Grid off and the default perspective, then Save PNG. Tiles are native browser renders in row-major order, cropped and reduced; set `&preset=Five-a-side` to select the first. Presets edit ordinary controls. There is no hidden style selector or random scene seed.

- **Five-a-side**: Shallow return with a white woven net.
- **Pitch**: Deep unmarked frame and broad mesh.
- **Indoor**: Square red-banded posts and blue net.
- **Training**: Unnetted portable timber frame.

## Measured cost

Triangles and actual position, normal and index bytes for the default preset. Draws are batched by used appearance, not by part.

| LOD  | Triangles |  Bytes | Draws |
| ---- | --------: | -----: | ----: |
| Near |      5280 | 165408 |     4 |
| Mid  |      2248 |  71328 |     4 |
| Far  |       456 |  14592 |     3 |

## Complete controls

Ranges are inclusive; the quantum is measured from the minimum. Packed colours are sRGB. The editor requires all values. A new SDK request may omit stock settings; a stored recipe must contain every setting except presentation-only `lod`. Optional parts retain their settings when disabled.

| Key        | Meaning                | Domain / step            | Default   |
| ---------- | ---------------------- | ------------------------ | --------- |
| `lod`      | Geometry detail        | near, mid, far           | `near`    |
| `width`    | Clear opening width    | 1.2 … 8 m / 0.01         | `5`       |
| `height`   | Clear opening height   | 0.8 … 3.2 m / 0.01       | `2.1`     |
| `depth`    | Ground depth           | 0.56 … 2.6 m / 0.01      | `1.48`    |
| `shoulder` | Top / base depth       | 0.12 … 1 / 0.01          | `0.49`    |
| `gauge`    | Post radius            | 0.023 … 0.09 m / 0.001   | `0.052`   |
| `brace`    | Rear / front gauge     | 0.39 … 1 / 0.01          | `0.61`    |
| `round`    | Tubular mouth          | false, true              | `true`    |
| `frame`    | Goal material          | metal, timber            | `metal`   |
| `markings` | Painted bands per post | 0 … 10 / 1               | `4`       |
| `roof`     | Rear upper bar         | false, true              | `true`    |
| `net`      | Net                    | false, true              | `true`    |
| `columns`  | Net bays across        | 4 … 42 / 1               | `25`      |
| `rows`     | Net bays high          | 3 … 20 / 1               | `11`      |
| `chambers` | Side and roof bays     | 2 … 12 / 1               | `6`       |
| `slack`    | Rear net sag / depth   | 0 … 0.4 / 0.01           | `0.16`    |
| `fibre`    | Cord radius            | 0.003 … 0.011 m / 0.001  | `0.005`   |
| `paint`    | Marker bands           | sRGB8 #000000 to #FFFFFF | `#BF332C` |
| `cord`     | Braided fibre          | sRGB8 #000000 to #FFFFFF | `#EEE9D5` |
| `timber`   | Timber stain           | sRGB8 #000000 to #FFFFFF | `#9A6036` |
| `wear`     | Weathering             | 0 … 1 / 0.01             | `0.11`    |
| `polish`   | Polish                 | 0 … 1 / 0.01             | `0.41`    |
| `metal`    | Goal frame             | sRGB8 #000000 to #FFFFFF | `#F3EEE5` |
| `trim`     | Anodized fittings      | sRGB8 #000000 to #FFFFFF | `#CE9849` |

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Sports goal · Five-a-side**

![Sports goal, Five-a-side, rendered in the asset inspector](../previews/hd/sports-goal.jpg)
