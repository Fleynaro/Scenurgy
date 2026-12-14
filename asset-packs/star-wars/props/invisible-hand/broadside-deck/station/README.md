# Broadside · armoured display

![Broadside · armoured display · Graphite crown · Babylon HD, deck](hd.jpg)

The stepped graphite cover and the lower frame need distinct specular edges. The pale rectangular inserts are surface accents, not a lightmap.

[Reproduce this view and compare LOD costs](../../../README.md#native-gallery-review).

Rounded industrial silhouette on a stepped, illuminated plinth. This [set dressing provider](../README.md) is a local component of the [assembled deck](../../../../levels/invisible-hand/broadside-gun-deck/README.md).

![Three complete editable examples](examples.jpg)

The stepped plinth defines the floor plane Y=0. Along +X a fixed frame under the curved shroud carries the `ornament` datum. The end relief faces −X and is solid even at the last detail level. This is a decorative silhouette: the forms do not open, rotate, aim or interact. Independent plates, top fins, crown, trim, recessed medallions, dark inset panels and white inlays allow the profile and finish to change separately. Larger corner cuts bevel the floor outline; `layers`, `panel`, `markers` and `trim` change the actual visible topology. No hidden part is substituted for an omitted trim face.

Use `buildBroadsideProp("station", lod, overrides)` through the [public API](../README.md). The [source](index.ts) groups construction by component and finish. Detail reduction preserves local anchors and silhouette; only visible triangle ranges can be picked.

![Default near, mid, far; front, left, back; right and two edited presets](views.jpg)

Reproduce with `/models.html?model=star-wars%2Finvisible-hand-broadside-station` in the running editor. The first row holds the direct comparison at the default recipe, the next four images are front/left/back/right and the final two are the other named recipes. Studio light and a uniform 800 × 640 frame were used. [Shared testing and interpretation](../README.md#broadside-set-dressing).

### Presets and controls

Models → Star Wars → **Broadside · armoured display** (`star-wars/invisible-hand-broadside-station`). All bundled examples are edits to these same fields; there is no theme switch.

- **Graphite crown**: Stepped layers, inlaid side discs and cool silver trim.
- **Ribbed oxblood**: Tall warm casing with additional grille work.
- **Ceramic arch**: Pale two-layer shroud with minimal insets and square base.

Numbers are metres where marked. The value in parentheses is the accepted step; colour numbers are 24-bit RGB, not RGBA. The Models `lod` selector maps to numeric 0/1/2 on the local API.

| Key           |    Default | Allowed          | Meaning                    |
| ------------- | ---------: | ---------------- | -------------------------- |
| `lod`         |     `near` | near, mid, far   | Detail level               |
| `breadth`     |     `3.46` | 2.8…4.4 (0.02)   | Casing breadth (m)         |
| `crownHeight` |     `4.71` | 4.31…5.41 (0.01) | Outer crown height (m)     |
| `face`        |     `2.72` | 1.8…3.55 (0.01)  | Crown overhang (m)         |
| `border`      |     `0.46` | 0.33…0.57 (0.01) | Outer border depth (m)     |
| `layers`      |        `3` | 2…4 (1)          | Recessed fascias           |
| `ribs`        |        `9` | 3…14 (1)         | Inset grille ribs          |
| `trim`        |     `true` | on / off         | Raised top fins            |
| `baseLength`  |     `10.8` | 9.8…11.6 (0.1)   | Deck plinth length (m)     |
| `corner`      |      `0.7` | 0.12…0.92 (0.01) | Foot corner cut            |
| `panel`       |     `true` | on / off         | Enamel side inserts        |
| `markers`     |        `9` | 0…16 (1)         | White skirt marks per side |
| `wash`        |     `true` | on / off         | Perimeter light strips     |
| `vent`        |     `true` | on / off         | Spiral case relief         |
| `grooves`     |        `6` | 3…10 (1)         | Relief grooves             |
| `enamel`      | `0x40434a` | packed sRGB8     | enamel colour              |
| `steel`       | `0x69686b` | packed sRGB8     | steel colour               |
| `lip`         | `0x98938c` | packed sRGB8     | lip colour                 |
| `shadow`      | `0x151721` | packed sRGB8     | shadow colour              |
| `dull`        | `0x2c2c33` | packed sRGB8     | dull colour                |
| `brass`       | `0x786152` | packed sRGB8     | brass colour               |
| `lamp`        | `0xffefdb` | packed sRGB8     | lamp colour                |
| `glass`       | `0xb2c93b` | packed sRGB8     | glass colour               |
| `glow`        |     `1.26` | 0…2.4 (0.01)     | Lens brightness            |
| `wear`        |     `0.43` | 0…1 (0.01)       | Worn paint                 |
| `gloss`       |     `0.59` | 0…1 (0.01)       | Steel polish               |
| `fill`        |     `0.21` | 0…0.65 (0.01)    | Metal reflectance          |

### Measured default cost

| LOD | Draws | Triangles | Vertices | Draw bytes | Exact visible parts¹ | Construction JSON bytes |
| --: | ----: | --------: | -------: | ---------: | -------------------: | ----------------------: |
|   0 |     8 |      6200 |    13992 |     373008 |                  124 |                   56355 |
|   1 |     8 |      3840 |     8788 |     233952 |                  112 |                   56355 |
|   2 |     6 |      1212 |     2792 |      74280 |                   50 |                   56355 |

¹ These are the logical parts with emitted triangle ranges in the intact representation, not a claim that all can be seen from one camera. The recipe has 130 parts, 124 surface slots, 23 collision records and 2 attachment frames. Draw buffers and 9936 bytes of unindexed contact triangles are separate. Metadata is the uncompressed ASCII construction serialized without whitespace; it does not measure JS heap overhead. The isolated card uses its own palette; the host can apply a shared metal grain map.

### Close inspection

In Models choose **Near** and change **Geometry**, not material quality. At Standard the round casing still has 20 sides but the highlight flows across the duplicate face boundaries; its end stays flat. High and Ultra use 48 and 96 sides, respectively. The side rim reaches 128 segments at Ultra. Raised segmented surrounds, chamfered brow plates, pressed inserts and fasteners belong to their original surface owners, not extra draw calls. Deliberate panel edges are not rounded away.

![Graphite crown, Ultra geometry on the standard deck](plate-ultra.jpg)

![Casing curvature and hard cap, Ultra geometry with HD lighting](plate-close.jpg)

These 1104 × 621 Babylon captures use the [review cameras](geometry-review.json) with the [native gallery capture tool](../../../README.md#native-gallery-review). The first preset has 8 subject draws across all four tiers. Ultra uses 1,363,680 draw bytes versus 373,008 at Standard. See [tier costs for the full set](../README.md#geometry-in-models).
