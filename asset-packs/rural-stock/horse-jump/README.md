# Schooling jump

[Rural stock](../README.md) · [Construction](index.ts) · [Shared geometry](../workshop/README.md) · [Provider tests](../../../tests/integration/assets/rural-stock.test.ts)

Two wing standards and independently painted rails; one stationary obstacle. The stable operation is `rural-stock:make.horse-jump`; its single output is `rural-stock:kind.horse-jump`.

![Four generated schooling jump configurations](examples.jpg)

## Construction and limits

The jump lies across X; travellers would approach along Z. Each standard rests on a long transverse shoe and an outer post. Shorter outer posts change the wing rake; pickets terminate by evaluating the sloping top chord at their own station. With zero pickets the two structural chords remain. One top rail stays at the specified axis height. Larger pole counts spread downwards using the adjustable stack fraction, independently of the painted band rhythm.

The centreline of each saddle is an addressable datum. Stripes are separate pickable sleeves, not extra obstacles. Near adds adjustment studs, then the round and dressed sections simplify; pole spacing, coloured bands, actual plank versus rod section and optional pennants survive. Work grows as pickets plus poles times band count. This is a stationary visual object, not a rated design, animation, jump course or animal controller.

The [pack contract](../README.md) defines local metres, bearings, semantic and optical identities, conservative collision, deterministic generation and unsupported gameplay. All four examples are edits to these same controls, not style selectors.

## Parameters

The first example is the default. The Gallery accepts a complete set. The SDK accepts sparse inputs without `lod`; select its representation separately at build time. Numeric steps are relative to the lower endpoint. Unitless fractional ranges are ratios; colours are integer sRGB values.

| Key         | Meaning                     | Domain and increment   | Default    |
| ----------- | --------------------------- | ---------------------- | ---------- |
| `lod`       | Geometry detail             | near, mid, far         | `near`     |
| `span`      | Clear distance              | 1.2…4.8 by 0.01 m      | `2.85`     |
| `height`    | Top pole axis               | 0.65…1.8 by 0.01 m     | `1.12`     |
| `poleCount` | Jump poles                  | 1…4 by 1               | `3`        |
| `diameter`  | Pole diameter               | 0.055…0.105 by 0.005 m | `0.085`    |
| `spread`    | Stack reach                 | 0.5…0.85 by 0.01       | `0.7`      |
| `stripes`   | Paint bands per pole        | 0…13 by 1              | `5`        |
| `coverage`  | Band fraction               | 0.12…0.88 by 0.01      | `0.47`     |
| `square`    | Plank instead of round pole | false, true            | `false`    |
| `gauge`     | Standard width              | 0.08…0.16 by 0.01 m    | `0.11`     |
| `wing`      | Wing span                   | 0.23…0.9 by 0.01 m     | `0.48`     |
| `slats`     | Wing pickets                | 0…9 by 1               | `5`        |
| `rake`      | Wing fall                   | 0…0.65 by 0.01         | `0.35`     |
| `feet`      | Foot length                 | 0.54…1.36 by 0.01 m    | `0.86`     |
| `flags`     | Marker pennants             | false, true            | `true`     |
| `stock`     | Standard stock              | wood, metal            | `wood`     |
| `rail`      | Pole stock                  | metal, wood            | `metal`    |
| `wear`      | Weathering                  | 0…1 by 0.01            | `0.24`     |
| `gloss`     | Coating gloss               | 0…1 by 0.01            | `0.32`     |
| `wood`      | Timber stain                | 0x000000…0xffffff      | `0xe5dabe` |
| `metal`     | Frame coating               | 0x000000…0xffffff      | `0xb83732` |
| `trim`      | Hardware                    | 0x000000…0xffffff      | `0x263b55` |
| `stripe`    | Paint bands                 | 0x000000…0xffffff      | `0xfff4d7` |

## Gallery and measured builds

Run `npm run dev` at the repository root and open `/models.html?model=rural-stock%2Fhorse-jump`. Reproduce the sheet in reading order using **Day**, Grid off, Perspective, Fit model and Save PNG. Images are native near-level renders. Four orthographic sides and the two coarser perspective levels were also checked on the first example. The [focused tests](../../../tests/integration/assets/rural-stock.test.ts) exercise the same linked operations.

| Example      | Construction edits                                | Triangles near / mid / far | Near buffer bytes | Near draws |
| ------------ | ------------------------------------------------- | -------------------------: | ----------------: | ---------: |
| Show ring    | Raked white pickets and three banded poles.       |         4320 / 1888 / 1088 |            184896 |          4 |
| First pole   | Low plain timber with a single jump bar.          |           1824 / 496 / 256 |             78384 |          2 |
| Club wall    | Four striped planks and high standards.           |          3936 / 1920 / 960 |            169248 |          3 |
| Meadow rails | Alternating spruce and mustard under a long drop. |          3936 / 1632 / 960 |            168384 |          3 |

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Schooling jump · Show ring**

![Schooling jump, Show ring, rendered in the asset inspector](../previews/hd/horse-jump.jpg)
