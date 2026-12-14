# Hay bale

[Rural stock](../README.md) · [Construction](index.ts) · [Shared geometry](../workshop/README.md) · [Provider tests](../../../tests/integration/assets/rural-stock.test.ts)

Layered pressed or rolled hay with bound pitch, split edges and exposed cut faces. The stable operation is `rural-stock:make.hay-bale`; its single output is `rural-stock:kind.hay-bale`.

![Four generated hay bale configurations](examples.jpg)

## Construction and limits

The compression axis is X. Layers are elliptical or dressed rectangular sections; their bottoms share the ground even at maximum split. Nominal flake recession is at most 4.5%. Bindings use independent lengthwise pitch and width, while a rolled bundle gets a winding spiral on each cut end. A pressed one uses horizontal seams instead. Zero ties or zero loose stalks is a valid explicit absence.

The seed addresses each layer and stalk separately. A loose tip starts just inside its own flake; stalk candidates under a binding are culled. The `loose` setting is therefore a count of candidates, not a guarantee of visible fibres. The stack datum is a nominal envelope, not stacking or load-bearing certification. Flake boxes provide conservative collision, including at round corners. Mid drops individual stalks; far drops end seams but keeps the core and straps. Work is linear in flakes, ties, stalk candidates and winding segments. No harvesting, loose-body dynamics or placement.

The [pack contract](../README.md) defines local metres, bearings, semantic and optical identities, conservative collision, deterministic generation and unsupported gameplay. All four examples are edits to these same controls, not style selectors.

## Parameters

The first example is the default. The Gallery accepts a complete set. The SDK accepts sparse inputs without `lod`; select its representation separately at build time. Numeric steps are relative to the lower endpoint. Unitless fractional ranges are ratios; colours are integer sRGB values.

| Key      | Meaning              | Domain and increment | Default    |
| -------- | -------------------- | -------------------- | ---------- |
| `lod`    | Geometry detail      | near, mid, far       | `near`     |
| `length` | Pressed length       | 0.48…2.6 by 0.01 m   | `1.45`     |
| `height` | Stack height         | 0.3…1.8 by 0.01 m    | `1.23`     |
| `depth`  | Cross depth          | 0.35…1.9 by 0.01 m   | `1.26`     |
| `roll`   | Rolled cross section | false, true          | `true`     |
| `flakes` | Pressed flakes       | 3…24 by 1            | `11`       |
| `split`  | Flake relief         | 0…1 by 0.01          | `0.36`     |
| `ties`   | Bindings             | 0…7 by 1             | `3`        |
| `band`   | Tape width / pitch   | 0.012…0.88 by 0.002  | `0.054`    |
| `turns`  | Visible end turns    | 1…6 by 1             | `4`        |
| `loose`  | Exposed stalks       | 0…190 by 1           | `112`      |
| `curl`   | Stray tips           | 0…1 by 0.01          | `0.42`     |
| `seed`   | Detail seed          | 0…65535 by 1         | `411`      |
| `wear`   | Weathering           | 0…1 by 0.01          | `0.24`     |
| `gloss`  | Coating gloss        | 0…1 by 0.01          | `0.32`     |
| `straw`  | Straw body           | 0x000000…0xffffff    | `0xc88d38` |
| `fibre`  | Dry edges            | 0x000000…0xffffff    | `0xf2ca68` |
| `rope`   | Binding colour       | 0x000000…0xffffff    | `0x6d4522` |

## Gallery and measured builds

Run `npm run dev` at the repository root and open `/models.html?model=rural-stock%2Fhay-bale`. Reproduce the sheet in reading order using **Day**, Grid off, Perspective, Fit model and Save PNG. Images are native near-level renders. Four orthographic sides and the two coarser perspective levels were also checked on the first example. The [focused tests](../../../tests/integration/assets/rural-stock.test.ts) exercise the same linked operations.

| Example       | Construction edits                                | Triangles near / mid / far | Near buffer bytes | Near draws |
| ------------- | ------------------------------------------------- | -------------------------: | ----------------: | ---------: |
| Honey roll    | Sun-dried cut ends and three twine bands.         |         12624 / 4768 / 448 |            542160 |          3 |
| Stable ration | Small densely pressed bale with red twine.        |           6480 / 864 / 272 |            278640 |          3 |
| Wide web      | Green broad binding on a pale cut.                |         11664 / 6864 / 480 |            500832 |          3 |
| Loose sheaf   | Unbound and weathered with irregular compression. |          10320 / 800 / 336 |            443760 |          2 |

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Hay bale · Honey roll**

![Hay bale, Honey roll, rendered in the asset inspector](../previews/hd/hay-bale.jpg)
