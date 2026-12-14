# Bollards and linked markers

[Streetscape](../README.md) · [Post and suspended link builder](index.ts)

One marker or a run of ground-contacting posts. Local X carries the row, Z is depth and Y is up. The first sole lies at Y=0; later soles use the signed per-post rise, so a descending row needs corresponding terrain support. The centres are symmetric in X. Each foot requests part of the nominal 96 kg total. An optional mounting pose follows each shoulder. The fixed body and cables are physical proxies, not a promise about barrier strength or crowd simulation.

For a link from station i to i+1, interpolate both width and grade at fraction t. Subtract 4 × slack × height × t × (1−t), giving zero displacement at each end. The eight-segment curve approximates a hanging cable; it is not a physical catenary solver. A single post never creates a dangling link. Independent ring count, material, luminous state and colour support everything from weathered posts to glowing guidance markers.

Turned and milled sections both simplify at middle and far levels. Anchor collars and flange survive mid, small skirt detail stops at near, while link paths and all marker bands remain. Work scales with posts × (rings + ropes × eight stations). The focused tests count actual cable occurrences through a sloping row and check that removing adjacent posts removes every cable.

## Parameters

The [builder](index.ts) owns these public values. Domains are inclusive; slash in a numeric interval gives the step. Colour is a packed integer, shown in hex below. Fractions have no unit.

| Key        | Effect                          | Domain / step           | Default   |
| ---------- | ------------------------------- | ----------------------- | --------- |
| `lod`      | Geometry detail                 | near, mid, far          | `near`    |
| `posts`    | Posts                           | 1 … 8 / 1               | `3`       |
| `pitch`    | Spacing                         | 0.8 … 3.6 m / 0.01      | `1.55`    |
| `rise`     | Increment per post              | -0.18 … 0.18 m / 0.01   | `0`       |
| `height`   | Shoulder height                 | 0.34 … 1.7 m / 0.01     | `0.9`     |
| `radius`   | Body radius                     | 0.045 … 0.23 m / 0.001  | `0.099`   |
| `taper`    | Upper / lower radius            | 0.45 … 1.15 / 0.01      | `0.85`    |
| `foot`     | Shoe / body radius              | 1 … 1.6 / 0.01          | `1.32`    |
| `stock`    | Body stock                      | metal, stone, wood      | `metal`   |
| `round`    | Turned section                  | on / off                | `true`    |
| `cap`      | Crown height                    | 0 … 0.22 m / 0.01       | `0.06`    |
| `capTaper` | Crown tip ratio                 | 0.1 … 1 / 0.01          | `0.55`    |
| `rings`    | Marker rings                    | 0 … 5 / 1               | `2`       |
| `luminous` | Luminous rings                  | on / off                | `true`    |
| `ropes`    | Suspended links                 | 0 … 3 / 1               | `0`       |
| `slack`    | Sag as share of shoulder height | 0 … 0.24 / 0.01         | `0.18`    |
| `gauge`    | Link radius                     | 0.007 … 0.024 m / 0.001 | `0.014`   |
| `wear`     | Surface weathering              | 0 … 1 / 0.01            | `0.13`    |
| `polish`   | Finish gloss                    | 0 … 1 / 0.01            | `0.44`    |
| `metal`    | Metal coating                   | sRGB8                   | `#31454d` |
| `trim`     | Fittings                        | sRGB8                   | `#bf9357` |
| `light`    | Diffuser                        | sRGB8                   | `#ffdc92` |
| `emission` | Self-light                      | 0 … 4 × / 0.05          | `0.8`     |
| `wood`     | Timber stain                    | sRGB8                   | `#935c3b` |
| `stone`    | Masonry                         | sRGB8                   | `#c0af97` |

## Evidence

Open `/models.html?model=streetscape%2Fbollard` after `npm run dev` and follow the [capture protocol](../README.md). In preset order: Night markers; Harbour strand; Bridle trail; Concourse studs.

![Generated Bollards & link barriers in the Models viewer](examples.jpg)

Night markers, measured on the actual SDK gallery path. The stable logical inventory has 22 parts including assemblies; absent details have no invented optical hits. Bytes include the three typed geometry buffers per draw, not JS overhead.

| Level  | Triangles | Buffer bytes | Draw batches |
| ------ | --------: | -----------: | -----------: |
| Near   |      1152 |        35424 |            3 |
| Middle |       480 |        15120 |            2 |
| Far    |       192 |         6336 |            2 |

[Construction rules, limits and ownership](../construction/README.md) · [Focused tests](../../../tests/integration/assets/streetscape.test.ts)

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Bollards & link barriers · Night markers**

![Bollards & link barriers, Night markers, rendered in the asset inspector](../previews/hd/bollard.jpg)

## Models → Interact

All marker bands on the same post share power. Up to eight posts with
five rings each are grouped into at most two circuits; a display practical
sits just outside a surveyed top band on each. Bare posts and reflective trim
have no switch. The static native stock and pavement contacts do not change.
