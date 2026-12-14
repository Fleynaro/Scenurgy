# Glasshouse

[Rural stock](../README.md) · [Construction](index.ts) · [Shared geometry](../workshop/README.md) · [Provider tests](../../../tests/integration/assets/rural-stock.test.ts)

Empty glazed gable with independent bay rhythm, door travel and missing sheets. The stable operation is `rural-stock:make.greenhouse`; its single output is `rural-stock:kind.greenhouse`.

![Four generated glasshouse configurations](examples.jpg)

## Models controls

Each entrance owns one pair of sliding leaves. Open **Interact → Front doors** and slide them together or apart. Set **Second entrance** before generation to operate the rear pair separately. The two stiles, rails, pane and handle move as a leaf. The track, posts and remaining glass do not follow. **Door travel** supplies only the starting pose.

[Travel checks and retained costs](../README.md#operate-the-installed-hardware)

## Construction and limits

The glazed bays run on Z and the entry faces +Z. Clear span, eaves and ridge rise place both inclined rafters and glass sheets; the gable panel tapers towards a real ridge. Length is `bays × pitch`, not a preset-specific footprint. One opaque knee sits below each clear wall. On each end, a jamb pair straddles the centre. Two leaves travel outwards on a raised track when `opening` increases. A second entrance replaces the rear centre wall, not the entire end.

Lost sheets use independent seed addresses per roof or side pane. A missing sheet has neither a ray surface nor a collider. The knee, end caps, sliding leaves and posts are retained. Glazing is transmissive, not an invisible hole. Ground bearings are at side-post stations; entrance and crown datums do not promise a navigable World path. The interior is empty and open to the host ground. The glass has conservative per-sheet boxes, including the tapered upper gables. Near shows bolts, mid keeps cresting and far drops both. Work grows with bays, rails, purlins and crest count.

The [pack contract](../README.md) defines local metres, bearings, semantic and optical identities, conservative collision, deterministic generation and unsupported gameplay. All four examples are edits to these same controls, not style selectors.

## Parameters

The first example is the default. The Gallery accepts a complete set. The SDK accepts sparse inputs without `lod`; select its representation separately at build time. Numeric steps are relative to the lower endpoint. Unitless fractional ranges are ratios; colours are integer sRGB values.

| Key        | Meaning                   | Domain and increment | Default    |
| ---------- | ------------------------- | -------------------- | ---------- |
| `lod`      | Geometry detail           | near, mid, far       | `near`     |
| `width`    | Gable span                | 2…5.2 by 0.01 m      | `2.9`      |
| `bays`     | Roof bays                 | 1…8 by 1             | `5`        |
| `pitch`    | Distance between rafters  | 0.6…1.6 by 0.01 m    | `0.85`     |
| `eaves`    | Eaves elevation           | 1.85…3.2 by 0.01 m   | `2.15`     |
| `rise`     | Ridge rise                | 0.3…1.9 by 0.01 m    | `0.93`     |
| `gauge`    | Frame thickness           | 0.04…0.11 by 0.005 m | `0.065`    |
| `base`     | Opaque knee height        | 0.1…0.85 by 0.01 m   | `0.34`     |
| `rails`    | Horizontal side rails     | 0…4 by 1             | `1`        |
| `purlins`  | Roof purlins per slope    | 0…3 by 1             | `1`        |
| `door`     | Entrance / span           | 0.3…0.56 by 0.01     | `0.38`     |
| `opening`  | Door travel               | 0…1 by 0.01          | `0.77`     |
| `rearDoor` | Second entrance           | false, true          | `false`    |
| `gutters`  | Gutters and downpipes     | false, true          | `true`     |
| `crest`    | Ridge spires              | 0…15 by 1            | `7`        |
| `frame`    | Frame stock               | metal, wood          | `metal`    |
| `skirt`    | Knee stock                | wood, metal, stone   | `wood`     |
| `missing`  | Lost side and roof panels | 0…1 by 0.01          | `0`        |
| `seed`     | Detail seed               | 0…65535 by 1         | `411`      |
| `wear`     | Weathering                | 0…1 by 0.01          | `0.24`     |
| `gloss`    | Coating gloss             | 0…1 by 0.01          | `0.32`     |
| `wood`     | Timber stain              | 0x000000…0xffffff    | `0x915531` |
| `metal`    | Frame coating             | 0x000000…0xffffff    | `0x395e59` |
| `trim`     | Hardware                  | 0x000000…0xffffff    | `0xc2914a` |
| `glass`    | Glazing                   | 0x000000…0xffffff    | `0x6ebac2` |
| `stone`    | Knee masonry              | 0x000000…0xffffff    | `0xbcad8e` |

## Gallery and measured builds

Run `npm run dev` at the repository root and open `/models.html?model=rural-stock%2Fgreenhouse`. Reproduce the sheet in reading order using **Day**, Grid off, Perspective, Fit model and Save PNG. Images are native near-level renders. Four orthographic sides and the two coarser perspective levels were also checked on the first example. The [focused tests](../../../tests/integration/assets/rural-stock.test.ts) exercise the same linked operations.

| Example           | Construction edits                        | Triangles near / mid / far | Near buffer bytes | Near draws |
| ----------------- | ----------------------------------------- | -------------------------: | ----------------: | ---------: |
| Orangery          | Patinated metal and ridge cresting.       |         6432 / 3760 / 1728 |            276144 |          4 |
| Timber cold house | Short, low-pitched and open at both ends. |         4272 / 2656 / 1328 |            183696 |          3 |
| Market span       | Long, closed and strongly framed.         |         7680 / 4512 / 2272 |            330144 |          3 |
| Winter ruin       | Lost panes on a high masonry knee.        |         4752 / 2768 / 1328 |            204096 |          4 |

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Glasshouse · Orangery**

![Glasshouse, Orangery, rendered in the asset inspector](../previews/hd/greenhouse.jpg)
