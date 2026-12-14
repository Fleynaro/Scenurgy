# Windpump

[Rural stock](../README.md) · [Construction](index.ts) · [Shared geometry](../workshop/README.md) · [Provider tests](../../../tests/integration/assets/rural-stock.test.ts)

Standing lattice frame, indexable rotor, vane and optional static wellhead. The stable operation is `rural-stock:make.windpump`; its single output is `rural-stock:kind.windpump`.

![Four generated windpump configurations](examples.jpg)

## Models controls

Choose **Interact → Rotor index → Spin rotor**. The hub, spokes, fitted sails, rim and shaft rotate about the measured rotor axis. Two complete turns plus half the blade spacing leave a visible change of phase. Missing blades stay absent. A sail whose swept tip would reach the ground disables the stroke, even if the starting phase clears it. There is no wind, water or drivetrain simulation.

[Travel checks and retained costs](../README.md#operate-the-installed-hardware)

## Construction and limits

The four corner chords interpolate from a broad footing to a narrow neck. Each horizontal lift shares its stations with the braces. Rungs and the second diagonal are independent options. A pump pedestal, rising link and outlet can be omitted without changing the tower. The vane extends behind the rotor, which occupies the XY plane and turns around a Z axis.

Blade width is a fraction of the available angular sector at both root and tip. Pitch rotates that chord out of plane; phase shifts the whole wheel. An offset based on tower slope and blade projection separates the rotor face from the tower. Missing blades are sampled by stable spoke address; removing all sheets does not remove the radial supports. Ground pads and fitted pump base support the assembly. The axle and optional outlet are datums only. Near adds bolts, mid retains access rungs, far retains bracing and rotor structure. Work grows linearly in stages, rungs and sails. No fluid, wind or drivetrain simulation.

The [pack contract](../README.md) defines local metres, bearings, semantic and optical identities, conservative collision, deterministic generation and unsupported gameplay. All four examples are edits to these same controls, not style selectors.

## Parameters

The first example is the default. The Gallery accepts a complete set. The SDK accepts sparse inputs without `lod`; select its representation separately at build time. Numeric steps are relative to the lower endpoint. Unitless fractional ranges are ratios; colours are integer sRGB values.

| Key         | Meaning              | Domain and increment | Default    |
| ----------- | -------------------- | -------------------- | ---------- |
| `lod`       | Geometry detail      | near, mid, far       | `near`     |
| `height`    | Hub elevation        | 3.5…10.5 by 0.01 m   | `5.8`      |
| `footprint` | Foot spread          | 1.16…3.2 by 0.01 m   | `1.85`     |
| `neck`      | Top spread           | 0.34…0.74 by 0.01 m  | `0.48`     |
| `gauge`     | Tower chord          | 0.05…0.12 by 0.002 m | `0.078`    |
| `stages`    | Lattice lifts        | 2…9 by 1             | `5`        |
| `crossed`   | Cross both diagonals | false, true          | `true`     |
| `rungs`     | Access rungs         | 0…20 by 1            | `10`       |
| `radius`    | Rotor radius         | 0.86…2.65 by 0.01 m  | `1.67`     |
| `blades`    | Rotor blades         | 4…24 by 1            | `17`       |
| `chord`     | Blade / sector width | 0.28…0.89 by 0.01    | `0.69`     |
| `root`      | Root / rotor radius  | 0.23…0.56 by 0.01    | `0.36`     |
| `pitch`     | Blade pitch          | 0…38 by 1 °          | `17`       |
| `azimuth`   | Rotor phase          | 0…359 by 1 °         | `11`       |
| `missing`   | Blade loss           | 0…1 by 0.01          | `0`        |
| `seed`      | Detail seed          | 0…65535 by 1         | `411`      |
| `rim`       | Outer hoop           | false, true          | `true`     |
| `tail`      | Tail vane            | false, true          | `true`     |
| `reach`     | Vane reach           | 1.15…3.4 by 0.01 m   | `1.97`     |
| `pump`      | Pump barrel          | false, true          | `true`     |
| `frame`     | Tower stock          | metal, wood          | `metal`    |
| `sail`      | Sail stock           | stripe, wood, metal  | `stripe`   |
| `wear`      | Weathering           | 0…1 by 0.01          | `0.24`     |
| `gloss`     | Coating gloss        | 0…1 by 0.01          | `0.32`     |
| `wood`      | Timber stain         | 0x000000…0xffffff    | `0x915531` |
| `metal`     | Frame coating        | 0x000000…0xffffff    | `0x395e59` |
| `trim`      | Hardware             | 0x000000…0xffffff    | `0xc2914a` |
| `stripe`    | Rotor coating        | 0x000000…0xffffff    | `0xe5dcc2` |

## Gallery and measured builds

Run `npm run dev` at the repository root and open `/models.html?model=rural-stock%2Fwindpump`. Reproduce the sheet in reading order using **Day**, Grid off, Perspective, Fit model and Save PNG. Images are native near-level renders. Four orthographic sides and the two coarser perspective levels were also checked on the first example. The [focused tests](../../../tests/integration/assets/rural-stock.test.ts) exercise the same linked operations.

| Example        | Construction edits                              | Triangles near / mid / far | Near buffer bytes | Near draws |
| -------------- | ----------------------------------------------- | -------------------------: | ----------------: | ---------: |
| Prairie rotor  | Pale steel sails and a brass-edged tail.        |         8592 / 5008 / 2384 |            369216 |          3 |
| Timber lift    | Short timber truss with an open six-sail wheel. |          3408 / 1808 / 944 |            146304 |          3 |
| High plains    | Tall red frame and dense plated rotor.          |        10944 / 6320 / 2960 |            470352 |          3 |
| Weathered ruin | Missing vanes, exposed spokes and no pump.      |         7488 / 4320 / 2016 |            321888 |          3 |

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Windpump · Prairie rotor**

![Windpump, Prairie rotor, rendered in the asset inspector](../previews/hd/windpump.jpg)
