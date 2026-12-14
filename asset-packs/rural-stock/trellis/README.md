# Fan trellis

[Rural stock](../README.md) · [Construction](index.ts) · [Shared geometry](../workshop/README.md) · [Provider tests](../../../tests/integration/assets/rural-stock.test.ts)

Plant support with flaring ribs, bowed rails and optional paired climbing faces. The stable operation is `rural-stock:make.trellis`; its single output is `rural-stock:kind.trellis`.

![Four generated fan trellis configurations](examples.jpg)

## Construction and limits

A climbing support, not an adjacent fence run. Fan station `u` spans −1 to 1. The top height is `height × (1 − (1 − shoulder) × u²)`; the foot width is the selected fraction of the crown span. Individual chords interpolate these ribs at equal height fractions, so a sloped crown does not force disconnected horizontal rows. Optional diagonal lacing alternates direction in consecutive cells. With a second face, feet spread in Z and the two fans meet at the ridge.

Gauge is an upper bound: each rib reserves 30% of its local base pitch for air. End ornaments follow the tips, with a central one when a rib exists there. Two shoes provide four bearing points. Tip datums are on the front face. Mid retains the diagonal lacing and tip details; far keeps the physical slats, battens and feet. Work grows as faces times ribs times tiers. No procedural vines, adjacent posts or planting policy.

The [pack contract](../README.md) defines local metres, bearings, semantic and optical identities, conservative collision, deterministic generation and unsupported gameplay. All four examples are edits to these same controls, not style selectors.

## Parameters

The first example is the default. The Gallery accepts a complete set. The SDK accepts sparse inputs without `lod`; select its representation separately at build time. Numeric steps are relative to the lower endpoint. Unitless fractional ranges are ratios; colours are integer sRGB values.

| Key        | Meaning           | Domain and increment | Default    |
| ---------- | ----------------- | -------------------- | ---------- |
| `lod`      | Geometry detail   | near, mid, far       | `near`     |
| `height`   | Centre height     | 0.85…3.6 by 0.01 m   | `2.15`     |
| `width`    | Crown span        | 0.6…3.4 by 0.01 m    | `1.72`     |
| `shoulder` | Shoulder / centre | 0.53…1 by 0.01       | `0.83`     |
| `base`     | Foot / crown span | 0.28…1 by 0.01       | `0.52`     |
| `bars`     | Fan ribs          | 3…15 by 1            | `9`        |
| `rows`     | Climbing tiers    | 1…11 by 1            | `6`        |
| `crossed`  | Diagonal lacing   | false, true          | `true`     |
| `foot`     | Bearing clearance | 0.07…0.25 by 0.01 m  | `0.15`     |
| `gauge`    | Maximum rib gauge | 0.02…0.06 by 0.005 m | `0.035`    |
| `round`    | Round rods        | false, true          | `false`    |
| `depth`    | Ground spread     | 0.32…1.18 by 0.01 m  | `0.56`     |
| `twin`     | Two sloping faces | false, true          | `false`    |
| `finials`  | End ornaments     | false, true          | `true`     |
| `frame`    | Rib stock         | wood, metal          | `wood`     |
| `lattice`  | Tier stock        | wood, metal, trim    | `wood`     |
| `wear`     | Weathering        | 0…1 by 0.01          | `0.24`     |
| `gloss`    | Coating gloss     | 0…1 by 0.01          | `0.32`     |
| `wood`     | Timber stain      | 0x000000…0xffffff    | `0x915531` |
| `metal`    | Frame coating     | 0x000000…0xffffff    | `0x395e59` |
| `trim`     | Hardware          | 0x000000…0xffffff    | `0xc2914a` |

## Gallery and measured builds

Run `npm run dev` at the repository root and open `/models.html?model=rural-stock%2Ftrellis`. Reproduce the sheet in reading order using **Day**, Grid off, Perspective, Fit model and Save PNG. Images are native near-level renders. Four orthographic sides and the two coarser perspective levels were also checked on the first example. The [focused tests](../../../tests/integration/assets/rural-stock.test.ts) exercise the same linked operations.

| Example         | Construction edits                         | Triangles near / mid / far | Near buffer bytes | Near draws |
| --------------- | ------------------------------------------ | -------------------------: | ----------------: | ---------: |
| Cottage fan     | Timber with diagonal lacing.               |          5424 / 3616 / 992 |            233232 |          2 |
| Bean frame      | Two sloping faces on a broad foot.         |          2880 / 1920 / 960 |            123840 |          2 |
| Copper espalier | Slim metal rods and flared shoulders.      |         8592 / 5728 / 1536 |            369456 |          2 |
| Vine ladder     | A weathered narrow rack for a single vine. |           1344 / 896 / 448 |             57792 |          1 |

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Fan trellis · Cottage fan**

![Fan trellis, Cottage fan, rendered in the asset inspector](../previews/hd/trellis.jpg)
