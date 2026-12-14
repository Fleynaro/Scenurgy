# Condenser housing

[Utilities](../README.md) · [Builder](index.ts) · [Shared SDK, LOD and contact contracts](../construction/README.md)

Exterior cooling shell with individually modelled stationary rotors, guards and side fins.

Each fan occupies one cell in the same exterior housing. The cell pitch is diameter × (1 + margin); the service strip adds width independently. A dark stationary backing, annular bezel, radial blades, raised guard wires and motor cap define distinct depths and pick targets. The two fin banks scale with casing depth, independent of the number of rotors. `datum.rear` faces outwards at the case back; one floor datum or two rail contacts bear the case.

With `side=0` no access plate, label or service louvers exist. `rings=0` and `struts=0` are independent. Middle drops fine concentric wires and stamped markings, retaining guard spokes; far keeps stationary rotor silhouettes, bezel, intake backing, casing and skids. No ventilation simulation or installed machinery.

## After building in Models

Each fan can **Spin forward** independently. Three turns and half a blade
pitch leave a different visible index at rest, irrespective of blade count.
The hub and blade set rotate about the actual motor centre while the guards,
case, fins and neighbouring rotors stay fixed. This is a bounded inspection
stroke, not a perpetual blower.

## Editable examples

![Four Models presets](examples.jpg)

- **Twin fan**: Skid mounted pair with steel guards.
- **Old wall box**: Weathered single fan, no feet and a deep service strip.
- **Rooftop tower**: Six separate, guarded rotors and a louvered service bay.
- **Silent alloy**: Slim dark enclosure with blue rotors and radial bars.

## Parameter contract

Full Models values; SDK operation `utilities:make.condenser` accepts sparse controls except `lod`, which is a separate build demand. Ratios are dimensionless, angle fields use degrees and colour values are packed sRGB integers. All intervals include their endpoints.

| Key        | Meaning                      | Allowed values           | Default    |
| ---------- | ---------------------------- | ------------------------ | ---------- |
| `lod`      | Geometry detail              | near, mid, far           | `near`     |
| `diameter` | Nominal fan diameter         | 0.27…0.96 m, step 0.01   | `0.49`     |
| `rows`     | Fan rows                     | 1…3, step 1              | `1`        |
| `columns`  | Fan columns                  | 1…3, step 1              | `2`        |
| `depth`    | Casing depth                 | 0.23…1.2 m, step 0.01    | `0.44`     |
| `border`   | Margin / fan diameter        | 0.07…0.29, step 0.01     | `0.12`     |
| `side`     | Service strip / fan diameter | 0…0.91, step 0.01        | `0.45`     |
| `blades`   | Blades per fan               | 3…10, step 1             | `6`        |
| `chord`    | Blade chord / radial cell    | 0.27…0.88, step 0.01     | `0.67`     |
| `sweep`    | Blade sweep                  | -34…34 °, step 1         | `22`       |
| `hub`      | Hub / fan radius             | 0.15…0.35, step 0.01     | `0.22`     |
| `rings`    | Circular guard wires         | 0…8, step 1              | `5`        |
| `struts`   | Guard spokes                 | 0…12, step 1             | `5`        |
| `fins`     | Side radiator fins           | 3…26, step 1             | `13`       |
| `rails`    | Raised skid rails            | false, true              | `true`     |
| `feet`     | Foot height                  | 0.025…0.21 m, step 0.005 | `0.07`     |
| `label`    | Stamped access plaque        | false, true              | `true`     |
| `signal`   | Plaque insert                | 0x000000…0xffffff        | `0x67adbb` |
| `body`     | Body coating                 | 0x000000…0xffffff        | `0xd1d5d2` |
| `trim`     | Edge hardware                | 0x000000…0xffffff        | `0x67757b` |
| `inset`    | Recess finish                | 0x000000…0xffffff        | `0x24333e` |
| `wear`     | Weathering                   | 0…1, step 0.01           | `0.2`      |
| `gloss`    | Polish                       | 0…1, step 0.01           | `0.42`     |

## Capture and cost

Run `npm run dev`; open `/models.html?model=utilities%2Fcondenser`, choose **Twin fan**, turn Grid off, choose Day and use Save PNG. The strip shows front, back, left, right and then the fitted near, mid and far perspective views. [Focused geometry and replay tests](../../../tests/integration/assets/utilities.test.ts) run separately from rendering.

![Orthographic and LOD inspection](inspection.jpg)

Default rig-free recipe: 90 hierarchy records, 2 support(s), 1 reference port(s), 3 conservative structural collider(s). Measured typed geometry only, not GPU memory or device FPS.

| LOD  | Triangles | Buffer bytes | Draws |
| ---- | --------: | -----------: | ----: |
| Near |      6752 |       323808 |     4 |
| Mid  |      2528 |       112464 |     4 |
| Far  |       560 |        26160 |     3 |

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Condenser housing · Twin fan**

![Condenser housing, Twin fan, rendered in the asset inspector](../previews/hd/condenser.jpg)
