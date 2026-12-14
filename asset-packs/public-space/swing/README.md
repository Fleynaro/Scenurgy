# Suspended swing

[Public Space](../README.md) · [Local builder](index.ts) · [SDK construction and LOD policy](../workshop/README.md) · [Tests](../../../tests/integration/assets/public-space.test.ts)

An A-frame with one to four slatted seats, separate hangers, optional back rails and an editable static pose. Provider `public-space:make.swing` returns one `public-space:kind.swing` at a local origin on the support plane. Units are metres, Y up, +Z towards the front. See [pack requirements](../AGENTS.md).

## Construction and limits

The axle runs along X above two A frames with four independent ground contacts. Seat width plus free gap determines pitch and total frame length. Each hanger uses the same pendulum length as its matching seat: Z displacement is length × sine of the offset and downward projection is length × cosine. A pair of branches support each seat; transverse rails and optional stays retain the slats. A separate optional datum follows every seat top. End bosses drop out at distance. This is a static articulated pose, not a simulated pendulum, path clearance or rider support certification.

Representative surface addresses (when enabled): `frame.axle`, `end1.leg.1`, `seat0.1.rope`, `seat0.slat.0`, `seat0.back`. Every displayed occurrence maps to its own surface slot even when a draw binds many siblings. The default preparation declares 47 logical nodes, 27 static proxies, 4 required ground contacts and 2 optional reference ports. The [workshop](../workshop/README.md) explains physical approximations, optical bindings, bounds, failure cases, deterministic replay and the absence of damage rules.

## After building in Models

Each cradle has independent **Rear / Vertical / Forward** stops, plus the
authored angle when different. Movement turns the assembled seat, fork, back
and suspension as one rigid unit about X. The beam, sleeves, legs and adjacent
seats remain fixed. This differs intentionally from building another static
level-seat variant: live motion preserves the installed branch lengths and
does not recompute the seat. No rider or gravity simulation is installed.

## Actual Models previews

![Four generated Suspended swing variants, in preset order](examples.jpg)

Run `npm run dev` from the repository root. Open `/models.html?model=public-space%2Fswing`, select near detail, Day, Grid off and the default perspective, then Save PNG. Tiles are native browser renders in row-major order, cropped and reduced; set `&preset=Courtyard` to select the first. Presets edit ordinary controls. There is no hidden style selector or random scene seed.

- **Courtyard**: Paired rubber seats on tubular stock.
- **Porch**: Single wide slatted seat on timber framing.
- **Alternating**: Offset three seats on blue framing.
- **Old school**: Worn wood, ochre paint and a narrow seat.

## Measured cost

Triangles and actual position, normal and index bytes for the default preset. Draws are batched by used appearance, not by part.

| LOD  | Triangles | Bytes | Draws |
| ---- | --------: | ----: | ----: |
| Near |      1984 | 70704 |     3 |
| Mid  |      1320 | 47712 |     3 |
| Far  |       712 | 26304 |     3 |

## Complete controls

Ranges are inclusive; the quantum is measured from the minimum. Packed colours are sRGB. The editor requires all values. A new SDK request may omit stock settings; a stored recipe must contain every setting except presentation-only `lod`. Optional parts retain their settings when disabled.

| Key         | Meaning                 | Domain / step            | Default   |
| ----------- | ----------------------- | ------------------------ | --------- |
| `lod`       | Geometry detail         | near, mid, far           | `near`    |
| `seats`     | Seats on beam           | 1 … 4 / 1                | `2`       |
| `width`     | Seat width              | 0.38 … 1.34 m / 0.01     | `0.56`    |
| `depth`     | Seat depth              | 0.22 … 0.64 m / 0.01     | `0.34`    |
| `gap`       | Clear horizontal gap    | 0.35 … 1 m / 0.01        | `0.57`    |
| `clearance` | Rest height to seat top | 0.34 … 0.77 m / 0.01     | `0.53`    |
| `height`    | Axle height             | 1.95 … 3.6 m / 0.01      | `2.55`    |
| `spread`    | A-frame half span       | 0.7 … 1.65 m / 0.01      | `1`       |
| `girth`     | Stock radius            | 0.035 … 0.11 m / 0.001   | `0.067`   |
| `wire`      | Suspender radius        | 0.008 … 0.027 m / 0.001  | `0.012`   |
| `swing`     | Rest pose offset        | -35 … 35 ° / 1           | `0`       |
| `stagger`   | Reverse alternate seats | false, true              | `false`   |
| `planks`    | Seat slats              | 1 … 7 / 1                | `4`       |
| `back`      | Back height             | 0 … 0.58 m / 0.01        | `0`       |
| `brace`     | Low end ties            | false, true              | `true`    |
| `round`     | Round frame stock       | false, true              | `true`    |
| `frame`     | Frame material          | metal, timber            | `metal`   |
| `seatStock` | Seat material           | pad, timber, metal       | `pad`     |
| `pad`       | Seat rubber             | sRGB8 #000000 to #FFFFFF | `#C94D2C` |
| `timber`    | Timber stain            | sRGB8 #000000 to #FFFFFF | `#9A6036` |
| `wear`      | Weathering              | 0 … 1 / 0.01             | `0.11`    |
| `polish`    | Polish                  | 0 … 1 / 0.01             | `0.41`    |
| `metal`     | Frame enamel            | sRGB8 #000000 to #FFFFFF | `#29494C` |
| `trim`      | Anodized fittings       | sRGB8 #000000 to #FFFFFF | `#CE9849` |

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Suspended swing · Courtyard**

![Suspended swing, Courtyard, rendered in the asset inspector](../previews/hd/swing.jpg)
