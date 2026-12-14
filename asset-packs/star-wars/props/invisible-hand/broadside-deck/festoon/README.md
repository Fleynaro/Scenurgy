# Broadside · illuminated festoon

![Broadside · illuminated festoon · Carmine run · Babylon HD, deck](hd.jpg)

The red strip follows the curvature of the carrier. Individual luminous segments should stay distinct beside the dark ribs.

[Reproduce this view and compare LOD costs](../../../README.md#native-gallery-review).

Curved two-rail ceiling ornament with individually marked red lenses. This [set dressing provider](../README.md) is a local component of the [assembled deck](../../../../levels/invisible-hand/broadside-gun-deck/README.md).

![Three complete editable examples](examples.jpg)

A stationary quarter ellipse lies in XY, with Z across the ribbon. Separate strips all start in the lower X=0 plane and end in the upper Y=`rise` plane. The angular sampling always includes both ends. Each marker group owns separate bright slit ranges; neither the number of bright inserts nor the trim material changes the endpoints. `start` opposes the display ornament seat and `top` meets an overhead face with a `star-wars:main.crane-seat` attachment. Only the host knows the rise needed to meet the real ceiling. The local card includes no support ceiling, and its support requirement remains explicit.

Use `buildBroadsideProp("festoon", lod, overrides)` through the [public API](../README.md). The [source](index.ts) groups construction by component and finish. Detail reduction preserves local anchors and silhouette; only visible triangle ranges can be picked.

![Default near, mid, far; front, left, back; right and two edited presets](views.jpg)

Reproduce with `/models.html?model=star-wars%2Finvisible-hand-broadside-festoon` in the running editor. The first row holds the direct comparison at the default recipe, the next four images are front/left/back/right and the final two are the other named recipes. Studio light and a uniform 800 × 640 frame were used. [Shared testing and interpretation](../README.md#broadside-set-dressing).

### Presets and controls

Models → Star Wars → **Broadside · illuminated festoon** (`star-wars/invisible-hand-broadside-festoon`). All bundled examples are edits to these same fields; there is no theme switch.

- **Carmine run**: Charcoal side rails framing a dense red light rhythm.
- **Short arcade**: Compact brass-edged arc with widely spaced light bars.
- **Cool chain**: Long slender arc with cyan marks.

Numbers are metres where marked. The value in parentheses is the accepted step; colour numbers are 24-bit RGB, not RGBA. The Models `lod` selector maps to numeric 0/1/2 on the local API.

| Key         |    Default | Allowed          | Meaning                  |
| ----------- | ---------: | ---------------- | ------------------------ |
| `lod`       |     `near` | near, mid, far   | Detail level             |
| `run`       |     `3.12` | 1.95…6 (0.01)    | Horizontal reach (m)     |
| `rise`      |     `6.02` | 3.1…9.2 (0.01)   | Rise to soffit (m)       |
| `width`     |     `1.32` | 0.97…1.55 (0.01) | Arc breadth (m)          |
| `depth`     |     `0.61` | 0.47…0.84 (0.01) | Web depth (m)            |
| `modules`   |       `18` | 6…32 (1)         | Marker stations          |
| `apertures` |        `3` | 1…6 (1)          | Bright slits per station |
| `fillRatio` |     `0.72` | 0.36…0.89 (0.01) | Marker / angular pitch   |
| `bands`     |        `3` | 2…5 (1)          | Parallel outer strips    |
| `brace`     |     `true` | on / off         | Lateral guard wires      |
| `lipScale`  |     `0.12` | 0.07…0.18 (0.01) | Edge / breadth           |
| `steel`     | `0x504e51` | packed sRGB8     | steel colour             |
| `lip`       | `0x858180` | packed sRGB8     | lip colour               |
| `dull`      | `0x302f37` | packed sRGB8     | dull colour              |
| `shadow`    | `0x13141a` | packed sRGB8     | shadow colour            |
| `enamel`    | `0x39282c` | packed sRGB8     | enamel colour            |
| `crimson`   | `0xe20d28` | packed sRGB8     | crimson colour           |
| `glow`      |     `1.26` | 0…2.4 (0.01)     | Lens brightness          |
| `wear`      |     `0.43` | 0…1 (0.01)       | Worn paint               |
| `gloss`     |     `0.59` | 0…1 (0.01)       | Steel polish             |
| `fill`      |     `0.21` | 0…0.65 (0.01)    | Metal reflectance        |

### Measured default cost

| LOD | Draws | Triangles | Vertices | Draw bytes | Exact visible parts¹ | Construction JSON bytes |
| --: | ----: | --------: | -------: | ---------: | -------------------: | ----------------------: |
|   0 |     6 |      5656 |    11776 |     316560 |                  230 |                  105966 |
|   1 |     6 |      4072 |     8392 |     225840 |                  230 |                  105966 |
|   2 |     5 |      1456 |     2944 |      79392 |                   98 |                  105966 |

¹ These are the logical parts with emitted triangle ranges in the intact representation, not a claim that all can be seen from one camera. The recipe has 250 parts, 230 surface slots, 20 collision records and 2 attachment frames. Draw buffers and 8640 bytes of unindexed contact triangles are separate. Metadata is the uncompressed ASCII construction serialized without whitespace; it does not measure JS heap overhead. The isolated card uses its own palette; the host can apply a shared metal grain map.
