# Directional route posts

[Streetscape](../README.md) · [Design and registration](index.ts)

A stack of independently clocked blade sockets. Each datum lies at its board tip. Lower edges start at `clearance`; a real vertical gap separates adjacent boards. Set `nose` to zero for a squared plate or choose a tapered tip. Number strips are independent visible geometry on **both** faces, with reversed local advance on the rear to present the same route code. They keep per-strip identities through middle LOD; the distant representation drops the fine markings. A lit finish supplies self-emission, not a light source.

An empty `routes` list uses the regular first bearing, increment, count, length and successive numbers modulo 100. A non-empty list replaces these fields in bottom-to-top order. Supply one to eight triples, each `[bearingDegrees, lengthMetres, routeNumber]`, for example `[[12,1.08,54],[-132,0.93,8]]`. Bearings run from +X toward +Z, −180° to 180°; length 0.61–1.74 m; numbers are integers 0–99. Invalid records fail instead of falling back. There is no unrestricted text, automatic navigation binding or generated destination.

## Parameters

The [builder](index.ts) owns these public values. Domains are inclusive; slash in a numeric interval gives the step. Colour is a packed integer, shown in hex below. Fractions have no unit.

| Key         | Effect                   | Domain / step                 | Default   |
| ----------- | ------------------------ | ----------------------------- | --------- |
| `lod`       | Geometry detail          | near, mid, far                | `near`    |
| `routes`    | Custom sign blades       | route list JSON, ≤ 2048 bytes | `[]`      |
| `arms`      | Sign blades              | 1 … 8 / 1                     | `3`       |
| `bearing`   | First bearing            | -180 … 180 ° / 1              | `0`       |
| `turn`      | Incremental turn         | -180 … 180 ° / 1              | `146`     |
| `clearance` | Bottom edge height       | 0.65 … 3.4 m / 0.01           | `1.75`    |
| `thick`     | Board gauge              | 0.025 … 0.096 m / 0.001       | `0.042`   |
| `height`    | Board height             | 0.115 … 0.32 m / 0.005        | `0.23`    |
| `length`    | Board length             | 0.61 … 1.74 m / 0.01          | `0.96`    |
| `gap`       | Vertical clearance       | 0.018 … 0.29 m / 0.001        | `0.06`    |
| `nose`      | Arrowhead share          | 0 … 0.25 / 0.01               | `0.17`    |
| `radius`    | Shaft radius             | 0.035 … 0.124 m / 0.001       | `0.052`   |
| `taper`     | Pole tip / base          | 0.55 … 1 / 0.01               | `0.88`    |
| `cap`       | Terminal rise            | 0 … 0.26 m / 0.001            | `0.083`   |
| `post`      | Pole stock               | metal, wood                   | `metal`   |
| `board`     | Board stock              | paint, wood, metal            | `paint`   |
| `round`     | Round mast               | on / off                      | `true`    |
| `trimLines` | Outboard rules           | on / off                      | `true`    |
| `number`    | First route number       | 0 … 99 / 1                    | `17`      |
| `digits`    | Two-sided route numbers  | on / off                      | `true`    |
| `glowing`   | Luminous markings        | on / off                      | `false`   |
| `paint`     | Board coating            | sRGB8                         | `#136b57` |
| `wood`      | Timber stain             | sRGB8                         | `#935c3b` |
| `wear`      | Surface weathering       | 0 … 1 / 0.01                  | `0.13`    |
| `polish`    | Finish gloss             | 0 … 1 / 0.01                  | `0.44`    |
| `metal`     | Metal coating            | sRGB8                         | `#31454d` |
| `trim`      | Fittings and unlit marks | sRGB8                         | `#ecc678` |
| `light`     | Diffuser                 | sRGB8                         | `#ffdc92` |
| `emission`  | Self-light               | 0 … 4 × / 0.05                | `0.8`     |

## Evidence

Open `/models.html?model=streetscape%2Fdirection-post` after `npm run dev` and follow the [capture protocol](../README.md). In preset order: Canal walks; Wooded fork; Interchange; Night marker.

![Generated Directional route posts in the Models viewer](examples.jpg)

Canal walks, measured on the actual SDK gallery path. The stable logical inventory has 80 parts including assemblies; absent details have no invented optical hits. Bytes include the three typed geometry buffers per draw, not JS overhead.

| Level  | Triangles | Buffer bytes | Draw batches |
| ------ | --------: | -----------: | -----------: |
| Near   |      3616 |       147792 |            3 |
| Middle |      2208 |        93360 |            3 |
| Far    |       192 |         7488 |            3 |

[Construction rules, limits and ownership](../construction/README.md) · [Focused tests](../../../tests/integration/assets/streetscape.test.ts)

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Directional route posts · Canal walks**

![Directional route posts, Canal walks, rendered in the asset inspector](../previews/hd/direction-post.jpg)

With `glowing` enabled each blade owns a retained brightness circuit shared
by the strips and digits on its two faces. Zero `emission` starts it off
(rated 0.8×). Missing markings, black pigment and the Far representation
supply no switch. The pole and fixings never join a lighting bank.
