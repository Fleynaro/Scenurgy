# Candlestick

A turned metal candlestick with a flared drip tray, wax taper, wick and optional finger loop.

Gallery ID: `indoor-props/candlestick`. [Builder](index.ts).

![Generated Candlestick in the first preset](preview.jpg)

## Editable examples

- **Parlour brass**: A turned metal candlestick with a flared drip tray, wax taper, wick and optional finger loop.
- **Bedside chamberstick**: Wide low base with a finger loop and short taper.
- **Tall altar stand**: High stem and an unburnt ivory candle.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key       | Range     | Default | Purpose                                                                        |
| :-------- | :-------- | ------: | :----------------------------------------------------------------------------- |
| `foot`    | 37–93 mm  |      61 | Foot radius.                                                                   |
| `stem`    | 47–243 mm |     137 | Height to drip tray.                                                           |
| `shaft`   | 7–17 mm   |      11 | Main stem radius.                                                              |
| `dish`    | 29–64 mm  |      43 | Drip tray radius.                                                              |
| `collars` | 0–6       |       3 | Decorative ring count.                                                         |
| `wax`     | 0–261 mm  |     129 | Candle height above socket.                                                    |
| `radius`  | 8–24 mm   |      14 | Candle radius.                                                                 |
| `loop`    | 0–46 mm   |       0 | Optional carry loop projection.                                                |
| `drips`   | 0–7       |       3 | Wax run count.                                                                 |
| `scale`   | 50–180 %  |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`   | 65–140 %  |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`    | sRGB8     | #B98949 | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent`  | sRGB8     | #F3DBB5 | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`    | sRGB8     | #815934 | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish`  | 0–100 %   |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`    | 0–100 %   |       4 | Add weathering and increase microsurface roughness.                            |
| `detail`  | 0–2       |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 14 surface parts under `object`, including `stand`, `dish`, `socket`, `collar.0`, `collar.1`, `collar.2`, `taper`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              3048 |        74832 |           14 |
|   1 |              1328 |        35088 |           14 |
|   2 |               448 |        12000 |            8 |

## Native Models review

![Candlestick · Parlour brass · native Babylon HD](context.jpg)

**Candlestick · Parlour brass** · 3,048 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
