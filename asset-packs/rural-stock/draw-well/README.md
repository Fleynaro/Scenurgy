# Draw well

[Rural stock](../README.md) · [Construction](index.ts) · [Shared geometry](../workshop/README.md) · [Provider tests](../../../tests/integration/assets/rural-stock.test.ts)

Open masonry shaft with independently optional roof, hand drum and bucket. The stable operation is `rural-stock:make.draw-well`; its single output is `rural-stock:kind.draw-well`.

![Four generated draw well configurations](examples.jpg)

## Models controls

Change **Interact → Bucket drop** to turn the crank and drum, pay out rope and lower the pail with both bands and the bail. At 0% the pail is raised. At 100% its base stays 120 mm above local zero. Only the free rope span stretches, about its upper end; length changes by exactly the movement of the bail. With no bucket you can still turn the crank. The bare curb has no control.

[Travel checks and retained costs](../README.md#operate-the-installed-hardware)

## Construction and limits

A real polygonal opening in XZ. Each block uses distinct inner and outer chord widths derived from the same angular interval. Staggering alternate courses by half a block breaks vertical seams. The cap extends outwards only. The bore is the guaranteed diameter between parallel supporting lines, not the diameter across corners. Every bottom segment supplies a ground bearing. The seed controls mixed stone finishes.

The mouth datum does not cut terrain. Removing both canopy and drum leaves only the open curb. Either can keep the posts independently. Roof rise, overhang and overlapping courses determine the canopy. When fitted, a wound drum carries an optional open staved pail and bail whose lowest setting stays above zero. Metal bands on the posts retire at far, and bevels and turned sections simplify. Work grows as masonry courses times blocks, plus covering rows, rope wraps and fixed bucket wedges. No water source, load simulation or terrain shaft is created.

The [pack contract](../README.md) defines local metres, bearings, semantic and optical identities, conservative collision, deterministic generation and unsupported gameplay. All four examples are edits to these same controls, not style selectors.

## Parameters

The first example is the default. The Gallery accepts a complete set. The SDK accepts sparse inputs without `lod`; select its representation separately at build time. Numeric steps are relative to the lower endpoint. Unitless fractional ranges are ratios; colours are integer sRGB values.

| Key        | Meaning               | Domain and increment | Default    |
| ---------- | --------------------- | -------------------- | ---------- |
| `lod`      | Geometry detail       | near, mid, far       | `near`     |
| `bore`     | Clear shaft diameter  | 0.74…2.16 by 0.01 m  | `1.24`     |
| `wall`     | Stone depth           | 0.16…0.4 by 0.01 m   | `0.23`     |
| `courses`  | Masonry courses       | 2…8 by 1             | `5`        |
| `blocks`   | Blocks per course     | 8…24 by 1            | `14`       |
| `height`   | Curb elevation        | 0.51…1.35 by 0.01 m  | `0.88`     |
| `coping`   | Cap thickness         | 0.06…0.16 by 0.01 m  | `0.11`     |
| `mix`      | Dark block fraction   | 0…1 by 0.01          | `0.34`     |
| `seed`     | Detail seed           | 0…65535 by 1         | `411`      |
| `stock`    | Head frame            | wood, metal          | `wood`     |
| `windlass` | Windlass assembly     | false, true          | `true`     |
| `lift`     | Curb to axle          | 0.74…1.32 by 0.01 m  | `0.92`     |
| `coils`    | Rope wraps            | 1…16 by 1            | `8`        |
| `bucket`   | Suspended pail        | false, true          | `true`     |
| `drop`     | Bucket drop           | 0…1 by 0.01          | `0.27`     |
| `canopy`   | Pitched canopy        | false, true          | `true`     |
| `overhang` | Canopy extension      | 0.1…0.52 by 0.01 m   | `0.23`     |
| `rise`     | Roof rise             | 0.25…0.96 by 0.01 m  | `0.53`     |
| `cover`    | Roof covering         | tile, wood, metal    | `tile`     |
| `shingles` | Roof courses per side | 1…9 by 1             | `5`        |
| `wear`     | Weathering            | 0…1 by 0.01          | `0.24`     |
| `gloss`    | Coating gloss         | 0…1 by 0.01          | `0.32`     |
| `wood`     | Timber stain          | 0x000000…0xffffff    | `0x915531` |
| `metal`    | Frame coating         | 0x000000…0xffffff    | `0x395e59` |
| `trim`     | Hardware              | 0x000000…0xffffff    | `0xc2914a` |
| `stone`    | Pale block            | 0x000000…0xffffff    | `0xbcae96` |
| `ashlar`   | Dark block            | 0x000000…0xffffff    | `0x897669` |
| `tile`     | Clay cover            | 0x000000…0xffffff    | `0xa9432f` |
| `rope`     | Cord                  | 0x000000…0xffffff    | `0x6e4b34` |

## Gallery and measured builds

Run `npm run dev` at the repository root and open `/models.html?model=rural-stock%2Fdraw-well`. Reproduce the sheet in reading order using **Day**, Grid off, Perspective, Fit model and Save PNG. Images are native near-level renders. Four orthographic sides and the two coarser perspective levels were also checked on the first example. The [focused tests](../../../tests/integration/assets/rural-stock.test.ts) exercise the same linked operations.

| Example       | Construction edits                        | Triangles near / mid / far | Near buffer bytes | Near draws |
| ------------- | ----------------------------------------- | -------------------------: | ----------------: | ---------: |
| Tile canopy   | Staggered stone courses and a hand winch. |         8352 / 5392 / 2720 |            358608 |          7 |
| Bare curb     | A broad low opening without posts.        |         3456 / 2304 / 1152 |            148608 |          2 |
| Open windlass | Heavy timber, raised pail and no cover.   |         6720 / 4224 / 2176 |            288192 |          6 |
| Estate head   | Blue folded roof and narrow stone joints. |         9840 / 6400 / 3216 |            422640 |          4 |

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Draw well · Tile canopy**

![Draw well, Tile canopy, rendered in the asset inspector](../previews/hd/draw-well.jpg)
