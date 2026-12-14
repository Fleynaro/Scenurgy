# Broadside · banded canisters

![Broadside · banded canisters · Apron row · Babylon HD, deck](hd.jpg)

Check the repeated caps across the two ranks. The red material terminates at the lip of each cylinder rather than tinting its neighbours.

[Reproduce this view and compare LOD costs](../../../README.md#native-gallery-review).

Striped storage cases in stacks, rows or individually resting on the floor. This [set dressing provider](../README.md) is a local component of the [assembled deck](../../../../levels/invisible-hand/broadside-gun-deck/README.md).

![Three complete editable examples](examples.jpg)

The provider constructs an XZ lattice. Each visible object owns a stable row/column/tier key, with separate labels for the two end rings, shoulder, bands, inlays and stripe details. Vertical rows use the full diameter plus clearance; rested cases use the actual length instead. A quarter-turn moves the decorative end rings onto the deck and keeps the contact recipe separate from the visual facets. Only ground-level objects require floor support, with two independent touches per rested case. No hovering secondary rows are allowed: `horizontal` requires `tiers=1`; total count must not exceed 24 per occurrence. The host reserves four transformed footprint corners, so it may reject a bank that works in isolation.

Use `buildBroadsideProp("canisters", lod, overrides)` through the [public API](../README.md). The [source](index.ts) groups construction by component and finish. Detail reduction preserves local anchors and silhouette; only visible triangle ranges can be picked.

![Default near, mid, far; front, left, back; right and two edited presets](views.jpg)

Reproduce with `/models.html?model=star-wars%2Finvisible-hand-broadside-canisters` in the running editor. The first row holds the direct comparison at the default recipe, the next four images are front/left/back/right and the final two are the other named recipes. Studio light and a uniform 800 × 640 frame were used. [Shared testing and interpretation](../README.md#broadside-set-dressing).

### Presets and controls

Models → Star Wars → **Broadside · banded canisters** (`star-wars/invisible-hand-broadside-canisters`). All bundled examples are edits to these same fields; there is no theme switch.

- **Apron row**: Two ranks with red collars and grey stripes.
- **Stepped stock**: Short double stack with narrow amber rims.
- **Side case**: A separate case lying on its two end rings.

Numbers are metres where marked. The value in parentheses is the accepted step; colour numbers are 24-bit RGB, not RGBA. The Models `lod` selector maps to numeric 0/1/2 on the local API.

| Key          |    Default | Allowed            | Meaning             |
| ------------ | ---------: | ------------------ | ------------------- |
| `lod`        |     `near` | near, mid, far     | Detail level        |
| `columns`    |        `5` | 1…8 (1)            | Cases across        |
| `rows`       |        `2` | 1…3 (1)            | Rows on deck        |
| `tiers`      |        `1` | 1…3 (1)            | Vertical layers     |
| `radius`     |    `0.302` | 0.18…0.45 (0.001)  | Case radius (m)     |
| `height`     |     `1.78` | 0.93…2.5 (0.01)    | Overall length (m)  |
| `clearance`  |    `0.061` | 0.024…0.22 (0.001) | Case spacing (m)    |
| `shoulder`   |     `0.81` | 0.62…0.93 (0.01)   | Body / rim radius   |
| `bands`      |        `3` | 1…5 (1)            | Lower hoop count    |
| `stripes`    |       `10` | 4…16 (1)           | Rim stripe count    |
| `crown`      |    `0.167` | 0.12…0.26 (0.001)  | Cap / length        |
| `horizontal` |    `false` | on / off           | Rest on side        |
| `etched`     |     `true` | on / off           | Indented seam bands |
| `pilots`     |    `false` | on / off           | Luminous rim marks  |
| `enamel`     | `0xa81f27` | packed sRGB8       | enamel colour       |
| `steel`      | `0x797274` | packed sRGB8       | steel colour        |
| `shadow`     | `0x1b1a1f` | packed sRGB8       | shadow colour       |
| `dull`       | `0x43444b` | packed sRGB8       | dull colour         |
| `lip`        | `0x9a9292` | packed sRGB8       | lip colour          |
| `crimson`    | `0xd82a29` | packed sRGB8       | crimson colour      |
| `glow`       |     `1.26` | 0…2.4 (0.01)       | Lens brightness     |
| `wear`       |     `0.43` | 0…1 (0.01)         | Worn paint          |
| `gloss`      |     `0.59` | 0…1 (0.01)         | Steel polish        |
| `fill`       |     `0.21` | 0…0.65 (0.01)      | Metal reflectance   |

### Measured default cost

| LOD | Draws | Triangles | Vertices | Draw bytes | Exact visible parts¹ | Construction JSON bytes |
| --: | ----: | --------: | -------: | ---------: | -------------------: | ----------------------: |
|   0 |     5 |      9480 |    22800 |     604080 |                  230 |                  106001 |
|   1 |     5 |      4560 |    10800 |     286560 |                  170 |                  106001 |
|   2 |     3 |       720 |     1800 |      47520 |                   30 |                  106001 |

¹ These are the logical parts with emitted triangle ranges in the intact representation, not a claim that all can be seen from one camera. The recipe has 241 parts, 230 surface slots, 30 collision records and 1 attachment frames. Draw buffers and 12960 bytes of unindexed contact triangles are separate. Metadata is the uncompressed ASCII construction serialized without whitespace; it does not measure JS heap overhead. The isolated card uses its own palette; the host can apply a shared metal grain map.
