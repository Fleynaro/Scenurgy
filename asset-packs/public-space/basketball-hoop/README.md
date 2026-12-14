# Basketball hoop

[Public Space](../README.md) · [Local builder](index.ts) · [SDK construction and LOD policy](../workshop/README.md) · [Tests](../../../tests/integration/assets/public-space.test.ts)

Independent raked support, open ring, optional glass backboard and a pair of woven helices at every net anchor. Provider `public-space:make.basketball-hoop` returns one `public-space:kind.basketball-hoop` at a local origin on the support plane. Units are metres, Y up, +Z towards the front. See [pack requirements](../AGENTS.md).

## Construction and limits

A base supports a mast raked along Z, with an arm and optional stays to a front-facing panel. Padding specifies vertical coverage and stops at the shoulder. A transparent panel is a distinct stock, not a hole. The ring is annular; its centre is an optional datum. Net attachment pairs follow opposite helices with radius falling quadratically toward a narrower outlet. Perimeter loops disappear at middle detail and net fibres at far detail. Setting the pair count to zero removes net geometry without changing the rim or its open centre. No ball physics or score sensor is supplied.

Representative surface addresses (when enabled): `stand.mast`, `target.panel`, `target.side.1`, `rim.ring`, `net.0.1`. Every displayed occurrence maps to its own surface slot even when a draw binds many siblings. The default preparation declares 58 logical nodes, 28 static proxies, 1 required ground contact and 1 optional reference port. The [workshop](../workshop/README.md) explains physical approximations, optical bindings, bounds, failure cases, deterministic replay and the absence of damage rules.

## Actual Models previews

![Four generated Basketball hoop variants, in preset order](examples.jpg)

Run `npm run dev` from the repository root. Open `/models.html?model=public-space%2Fbasketball-hoop`, select near detail, Day, Grid off and the default perspective, then Save PNG. Tiles are native browser renders in row-major order, cropped and reduced; set `&preset=Glass%20court` to select the first. Presets edit ordinary controls. There is no hidden style selector or random scene seed.

- **Glass court**: Padded mast, glazing and diamond net.
- **Schoolyard**: Short painted board and netless ring.
- **Timber panel**: Stained timber and narrow, steep net.
- **Midnight**: Open glass, offset steel upright and blue cords.

## Measured cost

Triangles and actual position, normal and index bytes for the default preset. Draws are batched by used appearance, not by part.

| LOD  | Triangles |  Bytes | Draws |
| ---- | --------: | -----: | ----: |
| Near |      5584 | 180960 |     6 |
| Mid  |      3776 | 124032 |     6 |
| Far  |       464 |  16800 |     5 |

## Complete controls

Ranges are inclusive; the quantum is measured from the minimum. Packed colours are sRGB. The editor requires all values. A new SDK request may omit stock settings; a stored recipe must contain every setting except presentation-only `lod`. Optional parts retain their settings when disabled.

| Key       | Meaning                 | Domain / step            | Default   |
| --------- | ----------------------- | ------------------------ | --------- |
| `lod`     | Geometry detail         | near, mid, far           | `near`    |
| `height`  | Top of rim              | 1.6 … 4.1 m / 0.01       | `3.05`    |
| `reach`   | Board front from mast   | 0.6 … 2.1 m / 0.01       | `1.29`    |
| `rake`    | Mast offset at shoulder | -0.38 … 0.58 m / 0.01    | `0.18`    |
| `mast`    | Mast radius             | 0.055 … 0.16 m / 0.005   | `0.105`   |
| `round`   | Tubular mast            | false, true              | `true`    |
| `brace`   | Diagonal board stays    | false, true              | `true`    |
| `padding` | Post padding height     | 0 … 1.5 m / 0.01         | `1.24`    |
| `width`   | Backboard width         | 0.97 … 2.3 m / 0.01      | `1.8`     |
| `depth`   | Board thickness         | 0.023 … 0.085 m / 0.001  | `0.041`   |
| `rise`    | Backboard height        | 0.6 … 1.45 m / 0.01      | `1.05`    |
| `glazing` | Backboard material      | glass, timber, metal     | `glass`   |
| `target`  | Target markings         | false, true              | `true`    |
| `radius`  | Clear rim radius        | 0.16 … 0.32 m / 0.005    | `0.225`   |
| `tube`    | Rim gauge               | 0.014 … 0.04 m / 0.001   | `0.022`   |
| `gap`     | Rim to board gap        | 0.08 … 0.36 m / 0.01     | `0.15`    |
| `cords`   | Paired suspension cords | 0 … 20 / 1               | `12`      |
| `length`  | Net drop                | 0.22 … 0.71 m / 0.01     | `0.44`    |
| `twist`   | Net twist               | 15 … 88 ° / 1            | `58`      |
| `outlet`  | Net outlet / rim radius | 0.41 … 0.95 / 0.01       | `0.66`    |
| `pad`     | Padding                 | sRGB8 #000000 to #FFFFFF | `#286689` |
| `glass`   | Glazing tint            | sRGB8 #000000 to #FFFFFF | `#A4C9D1` |
| `paint`   | Board marks             | sRGB8 #000000 to #FFFFFF | `#F5F2E9` |
| `timber`  | Timber stain            | sRGB8 #000000 to #FFFFFF | `#9A6036` |
| `cord`    | Braided fibre           | sRGB8 #000000 to #FFFFFF | `#EEE9D5` |
| `wear`    | Weathering              | 0 … 1 / 0.01             | `0.11`    |
| `polish`  | Polish                  | 0 … 1 / 0.01             | `0.41`    |
| `metal`   | Frame enamel            | sRGB8 #000000 to #FFFFFF | `#29494C` |
| `trim`    | Rim enamel              | sRGB8 #000000 to #FFFFFF | `#E75522` |

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Basketball hoop · Glass court**

![Basketball hoop, Glass court, rendered in the asset inspector](../previews/hd/basketball-hoop.jpg)
