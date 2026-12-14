# Street clock

[Public Space](../README.md) · [Local builder](index.ts) · [SDK construction and LOD policy](../workshop/README.md) · [Tests](../../../tests/integration/assets/public-space.test.ts)

A freestanding pedestal clock with a true rear dial, user-set display time and independent dial furniture. Provider `public-space:make.street-clock` returns one `public-space:kind.street-clock` at a local origin on the support plane. Units are metres, Y up, +Z towards the front. See [pack requirements](../AGENTS.md).

## Construction and limits

The case is a Z-axis drum with an annular bezel. X reverses on the optional rear face so both dials read clockwise. The hour hand includes the fractional hour, and the two hands occupy separate depth planes. Minor ticks are near-only, while hour marks and hands survive all levels. Backlight installs luminous face stock. One support at the socket and a front hub datum are provided. The provider always reproduces the authored time, never the system clock.

Representative surface addresses (when enabled): `column.foot`, `case.drum`, `front.dial`, `front.tick.0`, `front.minute`, `rear.hour`. Every displayed occurrence maps to its own surface slot even when a draw binds many siblings. The default preparation declares 143 logical nodes, 5 static proxies, 1 required ground contact and 1 optional reference port. The [workshop](../workshop/README.md) explains physical approximations, optical bindings, bounds, failure cases, deterministic replay and the absence of damage rules.

## After building in Models

The **Set clock** control drives both hands at a 12:1 ratio from the supplied
hour and minute, including the optional mirrored dial. Choose quarter hours,
11:59 or the exact original minute. Backlit editions expose independent front
and rear power; a painted dial has no fictitious switch. This is an adjustable
display, not a wall-clock service.

## Actual Models previews

![Four generated Street clock variants, in preset order](examples.jpg)

Run `npm run dev` from the repository root. Open `/models.html?model=public-space%2Fstreet-clock`, select near detail, Day, Grid off and the default perspective, then Save PNG. Tiles are native browser renders in row-major order, cropped and reduced; set `&preset=Brass%20dial` to select the first. Presets edit ordinary controls. There is no hidden style selector or random scene seed.

- **Brass dial**: Turned column and brass rim.
- **White enamel**: Broad minimalist single face.
- **After dark**: Backlit dial and cool metal.
- **Stone base**: Tall column with aged fittings.

## Measured cost

Triangles and actual position, normal and index bytes for the default preset. Draws are batched by used appearance, not by part.

| LOD  | Triangles |  Bytes | Draws |
| ---- | --------: | -----: | ----: |
| Near |      8000 | 317952 |     3 |
| Mid  |      2240 |  79872 |     3 |
| Far  |      1080 |  39552 |     3 |

## Complete controls

Ranges are inclusive; the quantum is measured from the minimum. Packed colours are sRGB. The editor requires all values. A new SDK request may omit stock settings; a stored recipe must contain every setting except presentation-only `lod`. Optional parts retain their settings when disabled.

| Key         | Meaning                | Domain / step            | Default   |
| ----------- | ---------------------- | ------------------------ | --------- |
| `lod`       | Geometry detail        | near, mid, far           | `near`    |
| `clearance` | Clearance beneath case | 1.3 … 4.5 m / 0.01       | `2.25`    |
| `radius`    | Clock radius           | 0.28 … 1.35 m / 0.01     | `0.64`    |
| `depth`     | Case depth             | 0.09 … 0.42 m / 0.01     | `0.21`    |
| `post`      | Post radius            | 0.045 … 0.16 m / 0.005   | `0.095`   |
| `plinth`    | Foot height            | 0.14 … 0.72 m / 0.01     | `0.36`    |
| `shoulder`  | Post taper             | 0.45 … 1 / 0.01          | `0.68`    |
| `bands`     | Column bands           | 0 … 8 / 1                | `3`       |
| `bezel`     | Bezel width / radius   | 0.045 … 0.18 / 0.001     | `0.088`   |
| `turned`    | Turned column          | false, true              | `true`    |
| `twin`      | Second dial on reverse | false, true              | `true`    |
| `ticks`     | Marks per hour         | 1 … 5 / 1                | `5`       |
| `hours`     | Hour                   | 0 … 11 / 1               | `10`      |
| `minutes`   | Minute                 | 0 … 59 / 1               | `8`       |
| `hand`      | Minute hand reach      | 0.56 … 0.85 / 0.01       | `0.74`    |
| `finial`    | Finial rise            | 0 … 0.7 m / 0.01         | `0.27`    |
| `stand`     | Post stock             | metal, stone, trim       | `metal`   |
| `glow`      | Backlit dial           | false, true              | `false`   |
| `paint`     | Dial enamel            | sRGB8 #000000 to #FFFFFF | `#F3E7CC` |
| `light`     | Luminescent inlays     | sRGB8 #000000 to #FFFFFF | `#80DFED` |
| `emission`  | Inlay emission         | 0 … 3 × / 0.05           | `0.75`    |
| `stone`     | Stone                  | sRGB8 #000000 to #FFFFFF | `#D5BD9A` |
| `wear`      | Weathering             | 0 … 1 / 0.01             | `0.11`    |
| `polish`    | Polish                 | 0 … 1 / 0.01             | `0.41`    |
| `metal`     | Frame enamel           | sRGB8 #000000 to #FFFFFF | `#29494C` |
| `trim`      | Anodized fittings      | sRGB8 #000000 to #FFFFFF | `#CE9849` |

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Street clock · Brass dial**

![Street clock, Brass dial, rendered in the asset inspector](../previews/hd/street-clock.jpg)
