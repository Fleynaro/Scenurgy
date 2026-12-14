# Wheelbarrow

[Rural stock](../README.md) · [Construction](index.ts) · [Shared geometry](../workshop/README.md) · [Provider tests](../../../tests/integration/assets/rural-stock.test.ts)

Open flared tray, parking shoes, projecting grips and disc or spoked running stock. The stable operation is `rural-stock:make.wheelbarrow`; its single output is `rural-stock:kind.wheelbarrow`.

![Four generated wheelbarrow configurations](examples.jpg)

## Models controls

Choose **Interact → Lift handles** and select **Park**, **Raise feet** or **Tip tray**. The hands would hold the tray, grips and shoes together as a rigid assembly. The wheel or wheel pair stays on the ground, with the measured axle as the pivot. This is a supported inspection pose, not autonomous travel or evidence of a balanced load.

Then select **Roll wheel** (or **Roll wheels**) and drag through one turn.
The tread, rim, hub and spokes or disc turn together. The axle, grips and tray
do not follow the spin, and the existing lift setting is retained. Twin wheels
share this rigid axle's phase. In Models the tread corners are inscribed in the
wheel radius, so an intermediate angle never puts rubber below the ground.

[Travel checks and retained costs](../README.md#operate-the-installed-hardware)

## Construction and limits

The tray extends along X with handles at the positive end. Four flared sheets meet along their corner lines; changing end rake and side flare alters the floor footprint independently. An open bed datum, optional lip and two grip datums remain distinct from the parked bearings. Two parking shoes and one or two tyres meet Y=0. Paired tyres sit outboard of the fork, allowing wide treads on a narrow pan.

A ring of tyre sectors surrounds an independently finished rim. The bottom sector is horizontal, so contact does not depend on radial sampling. With zero spokes a solid metal disc fills the opening. Otherwise rods run from the hub to the rim and the intervening holes are real. Near adds frame bolts. Coarser LODs retain the wheel topology but reduce section detail. Work grows as wheel count times sectors and spokes. No contents, push action, load physics or balance simulation.

The [pack contract](../README.md) defines local metres, bearings, semantic and optical identities, conservative collision, deterministic generation and unsupported gameplay. All four examples are edits to these same controls, not style selectors.

## Parameters

The first example is the default. The Gallery accepts a complete set. The SDK accepts sparse inputs without `lod`; select its representation separately at build time. Numeric steps are relative to the lower endpoint. Unitless fractional ranges are ratios; colours are integer sRGB values.

| Key      | Meaning             | Domain and increment  | Default    |
| -------- | ------------------- | --------------------- | ---------- |
| `lod`    | Geometry detail     | near, mid, far        | `near`     |
| `length` | Tray lip length     | 0.74…1.66 by 0.01 m   | `1.05`     |
| `width`  | Tray lip width      | 0.48…1.08 by 0.01 m   | `0.68`     |
| `depth`  | Tray depth          | 0.14…0.5 by 0.01 m    | `0.29`     |
| `floor`  | Pan elevation       | 0.32…0.76 by 0.01 m   | `0.45`     |
| `rake`   | End rake            | 0…1 by 0.01           | `0.87`     |
| `flare`  | Side rake           | 0…1 by 0.01           | `0.71`     |
| `gauge`  | Sheet thickness     | 0.01…0.035 by 0.001 m | `0.018`    |
| `radius` | Wheel radius        | 0.12…0.36 by 0.002 m  | `0.194`    |
| `tread`  | Wheel width         | 0.05…0.13 by 0.005 m  | `0.095`    |
| `paired` | Twin wheels         | false, true           | `false`    |
| `spokes` | Spokes (0 for disc) | 0…18 by 1             | `10`       |
| `grip`   | Grip length         | 0.16…0.34 by 0.01 m   | `0.23`     |
| `reach`  | Handle overhang     | 0.42…1.1 by 0.01 m    | `0.61`     |
| `rise`   | Grip rise           | 0…0.48 by 0.01 m      | `0.21`     |
| `bead`   | Rolled lip          | false, true           | `true`     |
| `frame`  | Handles and frame   | wood, metal           | `wood`     |
| `tray`   | Tray                | metal, wood           | `metal`    |
| `tire`   | Tyre stock          | rubber, wood, metal   | `rubber`   |
| `rubber` | Rubber              | 0x000000…0xffffff     | `0x252728` |
| `wear`   | Weathering          | 0…1 by 0.01           | `0.24`     |
| `gloss`  | Coating gloss       | 0…1 by 0.01           | `0.32`     |
| `wood`   | Timber stain        | 0x000000…0xffffff     | `0x915531` |
| `metal`  | Frame coating       | 0x000000…0xffffff     | `0xa03928` |
| `trim`   | Hardware            | 0x000000…0xffffff     | `0xc2914a` |

## Gallery and measured builds

Run `npm run dev` at the repository root and open `/models.html?model=rural-stock%2Fwheelbarrow`. Reproduce the sheet in reading order using **Day**, Grid off, Perspective, Fit model and Save PNG. Images are native near-level renders. Four orthographic sides and the two coarser perspective levels were also checked on the first example. The [focused tests](../../../tests/integration/assets/rural-stock.test.ts) exercise the same linked operations.

| Example       | Construction edits                            | Triangles near / mid / far | Near buffer bytes | Near draws |
| ------------- | --------------------------------------------- | -------------------------: | ----------------: | ---------: |
| Garden barrow | Painted steel over a timber frame.            |         3792 / 2448 / 1232 |            163008 |          4 |
| Orchard cart  | A timber wheel and deeper wooden trough.      |         3504 / 2256 / 1136 |            150624 |          4 |
| Yard twin     | Two disc wheels, bright shallow metal tray.   |         5520 / 3552 / 1808 |            237168 |          3 |
| Mason's tub   | Tight-raked tall sides and long blue handles. |         3984 / 2576 / 1296 |            171264 |          3 |

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Wheelbarrow · Garden barrow**

![Wheelbarrow, Garden barrow, rendered in the asset inspector](../previews/hd/wheelbarrow.jpg)
