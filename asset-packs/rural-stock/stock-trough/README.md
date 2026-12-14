# Stock trough

[Rural stock](../README.md) · [Construction](index.ts) · [Shared geometry](../workshop/README.md) · [Provider tests](../../../tests/integration/assets/rural-stock.test.ts)

Flared open basin on measured skids, separate water volume, ribs and inlet. The stable operation is `rural-stock:make.stock-trough`; its single output is `rural-stock:kind.stock-trough`.

![Four generated stock trough configurations](examples.jpg)

## Models controls

With plumbing fitted, choose **Interact → Spout direction** to swivel the whole elbow and outlet. Travel is limited by the free width inside the lip. The separate **Valve lever** stops before its descending end reaches the rolled edge. Neither operation changes the volume or appearance of the water. A bare trough has no decorative control. Visible water ripples automatically in Models, independently of the valve. A drained trough has no water draw or animation.

[Travel checks and retained costs](../README.md#operate-the-installed-hardware)

## Construction and limits

Length runs along X. Two inclined side sheets, two tapered end panels and a floor bound an actual hollow basin. Lower half-width is the half rim width multiplied by `1 − 0.34 × flare`. The internal intercept subtracts the wall gauge projected perpendicular to that rake. A fill fraction of zero removes water. Positive fill reserves a small freeboard and emits a transmissive non-solid volume; it cannot turn the basin into a solid box.

Paired bearings are taken from each actual skid. The rim datum is independent of the optional standpipe. Inlet side and rise only affect fitted plumbing. A plug can remain on the opposite side independently. Near adds rib bolts, mid keeps the outside ribs and far retains the load-bearing tank and plumbing. Work is linear in skids and hoops. No water physics, animal behavior, liquid simulation or implicit landscaping.

The [pack contract](../README.md) defines local metres, bearings, semantic and optical identities, conservative collision, deterministic generation and unsupported gameplay. All four examples are edits to these same controls, not style selectors.

## Parameters

The first example is the default. The Gallery accepts a complete set. The SDK accepts sparse inputs without `lod`; select its representation separately at build time. Numeric steps are relative to the lower endpoint. Unitless fractional ranges are ratios; colours are integer sRGB values.

| Key         | Meaning          | Domain and increment   | Default    |
| ----------- | ---------------- | ---------------------- | ---------- |
| `lod`       | Geometry detail  | near, mid, far         | `near`     |
| `length`    | Tank length      | 0.9…4.8 by 0.01 m      | `2.42`     |
| `width`     | Rim width        | 0.44…1.42 by 0.01 m    | `0.8`      |
| `depth`     | Basin depth      | 0.22…0.95 by 0.01 m    | `0.51`     |
| `lift`      | Skid height      | 0.06…0.45 by 0.01 m    | `0.14`     |
| `gauge`     | Wall gauge       | 0.018…0.055 by 0.001 m | `0.035`    |
| `flare`     | Side rake        | 0…1 by 0.01            | `0.58`     |
| `basin`     | Tank wall        | metal, wood, stone     | `metal`    |
| `base`      | Skid stock       | wood, metal, stone     | `wood`     |
| `skids`     | Supporting skids | 2…6 by 1               | `3`        |
| `hoops`     | Outside ribs     | 0…10 by 1              | `5`        |
| `lip`       | Rolled edge      | false, true            | `true`     |
| `fill`      | Water level      | 0…1 by 0.01            | `0.69`     |
| `plumbing`  | Inlet and arm    | false, true            | `true`     |
| `valveSide` | Inlet on right   | false, true            | `false`    |
| `spout`     | Inlet rise       | 0.14…0.6 by 0.01 m     | `0.22`     |
| `plug`      | Outlet boss      | false, true            | `true`     |
| `wear`      | Weathering       | 0…1 by 0.01            | `0.24`     |
| `gloss`     | Coating gloss    | 0…1 by 0.01            | `0.32`     |
| `wood`      | Timber stain     | 0x000000…0xffffff      | `0x915531` |
| `metal`     | Frame coating    | 0x000000…0xffffff      | `0x395e59` |
| `trim`      | Hardware         | 0x000000…0xffffff      | `0xc2914a` |
| `water`     | Water tint       | 0x000000…0xffffff      | `0x428ba4` |
| `stone`     | Basin stone      | 0x000000…0xffffff      | `0xcbbb9b` |

## Gallery and measured builds

Run `npm run dev` at the repository root and open `/models.html?model=rural-stock%2Fstock-trough`. Reproduce the sheet in reading order using **Day**, Grid off, Perspective, Fit model and Save PNG. Images are native near-level renders. Four orthographic sides and the two coarser perspective levels were also checked on the first example. The [focused tests](../../../tests/integration/assets/rural-stock.test.ts) exercise the same linked operations.

| Example         | Construction edits                                 | Triangles near / mid / far | Near buffer bytes | Near draws |
| --------------- | -------------------------------------------------- | -------------------------: | ----------------: | ---------: |
| Pasture tank    | Green folded steel with a brass standpipe.         |           1872 / 928 / 304 |             80496 |          4 |
| Hewn manger     | Empty timber box with steep sides.                 |            960 / 448 / 128 |             41280 |          3 |
| Courtyard stone | Deep pale stone on two slab feet.                  |            672 / 448 / 224 |             28896 |          4 |
| Dry range       | Long weathered ribbed vessel with a low waterline. |          2688 / 1152 / 256 |            115584 |          4 |

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Stock trough · Pasture tank**

![Stock trough, Pasture tank, rendered in the asset inspector](../previews/hd/stock-trough.jpg)
