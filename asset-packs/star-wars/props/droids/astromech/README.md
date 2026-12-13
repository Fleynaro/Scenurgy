# R-series astromech · R2–R9

![R2-D2 on a deck in the Babylon HD inspector](hd.jpg)

[Placement and tests](../README.md) · [Builder](index.ts) · [Editable recipes](recipes.ts) · [Capture plan](review.json) · `/models.html?model=star-wars%2Fdroid-astromech`

One chassis, ten starting points. The [head](head.ts) blends the straight side of a cone with a rounded meridian. The flat top, collar, crown, sensors, circuits, access panels, paint and feet remain individually adjustable. No series name selects geometry. R1 is outside the scope of this chassis.

![Ten native deck views of the ten editor presets](examples.jpg)

| Top row | Distinguishing features                                 | Bottom row      | Distinguishing features                                       |
| ------- | ------------------------------------------------------- | --------------- | ------------------------------------------------------------- |
| R2-D2   | Silver dome, blue crown, two front service arms         | R7              | Dark shell, gold band and triangular scanner                  |
| R3      | Bronze-tinted transparent shell over actual logic cards | R8              | Long dark face band, four small optics and front grille       |
| R4      | Tall frustum, black ribs, low radar eye                 | R9              | Segmented mint shell, overhanging skirt and ring of fasteners |
| R5      | Recessed bearing, three lenses and aerial               | Copper surveyor | Three shoes, broad barrel, amber panels and turned cap        |
| R6      | Low flared lid, orange stripes, upright vents           | Night service   | Narrow body, dark enamel and teal trim                        |

The [official R2-D2 entry](https://www.starwars.com/databank/r2-d2) anchors the name and 1.09 m reference height. The supplied lineup, rear photograph and [front detail reference](https://store.shopping.yahoo.co.jp/kiyahobby/4573102587626.html) guided the visual proportions. Other measurements are estimates. No photograph or illumination is baked into the materials.

## Front and back

![Rear R2-D2 with the optional third foot, separately illuminated green indicator and pale rear projector](aft.jpg)

The green indicator, projector, upper optic and display follow the rotating cap. The [rear service panel](body.ts) stays on the barrel. It has an upper hatch, two to five tall doors, lower access plates, a central connector and two vertical ventilation grilles. These are separate parts with their own optical ranges, not a duplicate of the forward arms.

## Compose and mount

```ts
import { astromechRecipes, buildDroid, placeDroid } from "@scenurgy/star-wars-pack/props/droids";

const [, , r3] = astromechRecipes[1];
const mixed = { ...r3, triangle: true, capFlat: 0.49, headTurn: 38 };
const local = buildDroid("astromech", 0, mixed);
const parked = placeDroid(
  meshes,
  1,
  "astromech",
  { id: "bay.mechanic", at: [0, 0, 0], yaw: 0 },
  mixed,
);
```

Each recipe in the exported tuple is `[name, description, editableDeltas]`. The two outer soles share a nominal 32 kg load equally. A third sole redistributes this to 12 + 12 + 8 kg. Its forward projection is meant for a floor, not the stock service well. All eight two-foot recipes fit a centred 0.87 × 0.62 m opening at the default scale, including ±160° head turns. Check the returned bounds again after resizing an assembly. The `star-wars:hand.deckMount` v1 origin is on the floor, +Z forward, +Y up. Head turns are in degrees, placement yaw in radians.

**Compatibility.** The Models card keeps its ID and uses a separate workshop digest. A new refinement key opts `buildDroid` or `placeDroid` into the extended design. A call using only original keys, including an empty edit, preserves the earlier design exactly. The installed World operation `star-wars:droid.makeAstromech` still reads only its original 33 controls: the extended workshop is not a migration of saved Worlds.

![A mixed cap with a transparent shell, triangular scanner, logic racks and tapered crown](hybrid.jpg)

The example above blends eleven logic racks, a translucent tapered cap, a triangular scanner, a socket collar and a turned head. The [review plan](review.json) records the exact independent inputs. The inspection material uses opacity `1 - transmission`; semantic visibility uses the transmission itself. An opaque cover suppresses the interior cost. A glazed cover keeps the core at all LODs, cards at near and mid, and chips at near only. Lights are emissive surfaces, not baked reflections.

## Parameters

There are **78 controls** plus the independent near / mid / far geometry selector. Tables describe the base stock before applying a preset, not necessarily the R2-D2 edits. Lengths precede independent XYZ scaling. Labels for the first 33 controls also apply to historical edits.

| Field        | Default    | Range / step        | Meaning                         |
| ------------ | ---------- | ------------------- | ------------------------------- |
| `height`     | `1.09`     | 0.85–1.32 / 0.01    | Height (m)                      |
| `breadth`    | `1`        | 0.79–1.24 / 0.01    | Width multiplier                |
| `depth`      | `1`        | 0.79–1.24 / 0.01    | Depth multiplier                |
| `radius`     | `0.219`    | 0.19–0.241 / 0.001  | Barrel radius (m)               |
| `dome`       | `0.278`    | 0.245–0.315 / 0.001 | Head height (m)                 |
| `headTurn`   | `0`        | -160–160 / 1        | Dome yaw (degrees)              |
| `petals`     | `6`        | 4–10 / 1            | Crown panels                    |
| `petalWidth` | `0.91`     | 0.56–0.96 / 0.01    | Painted crown fraction          |
| `eye`        | `0.033`    | 0.024–0.043 / 0.001 | Radar lens radius (m)           |
| `eyeYaw`     | `-3`       | -13–9 / 1           | Main optic offset (degrees)     |
| `projection` | `0.027`    | 0.012–0.049 / 0.001 | Projection lens depth (m)       |
| `ring`       | `0.015`    | 0.008–0.024 / 0.001 | Equatorial trim width (m)       |
| `doors`      | `10`       | 7–14 / 1            | Side and rear hatches           |
| `slots`      | `6`        | 3–9 / 1             | Front indicators                |
| `slats`      | `4`        | 2–7 / 1             | Slats per grille                |
| `offset`     | `0.048`    | 0.035–0.068 / 0.001 | Shoulder centre beyond body (m) |
| `arm`        | `0.046`    | 0.039–0.052 / 0.001 | Carriage half-width (m)         |
| `foot`       | `0.324`    | 0.27–0.396 / 0.002  | Shoe length (m)                 |
| `spread`     | `0.015`    | 0–0.046 / 0.001     | Outward ankle offset (m)        |
| `thirdFoot`  | `false`    | on / off            | Centre foot                     |
| `leads`      | `true`     | on / off            | Exposed ankle leads             |
| `rearOptic`  | `true`     | on / off            | Rear dome optic                 |
| `hull`       | `0xe8e9e5` | sRGB8 integer       | hull colour                     |
| `metal`      | `0xb5bec5` | sRGB8 integer       | metal colour                    |
| `accent`     | `0x114d9c` | sRGB8 integer       | accent colour                   |
| `dark`       | `0x3d4850` | sRGB8 integer       | dark colour                     |
| `optic`      | `0x101622` | sRGB8 integer       | optic colour                    |
| `signal`     | `0xff3226` | sRGB8 integer       | signal colour                   |
| `light`      | `0x85cafa` | sRGB8 integer       | light colour                    |
| `copper`     | `0x8e5236` | sRGB8 integer       | copper colour                   |
| `intensity`  | `0.54`     | 0–1 / 0.01          | Optical emission                |
| `polish`     | `0.48`     | 0–1 / 0.01          | Shell polish                    |
| `wear`       | `0.19`     | 0–1 / 0.01          | Surface wear                    |

### Workshop refinements

`radar` controls the main eye, while `sensorCount` is independent. Disabling the main eye also removes its optional triangular insert. A zero-length crown wedge or zero-height face band omits that paint family. The aerial fits within the selected total height. The rear display is independent of the front lamp and rear projector. Cables require `leads`; the shoulder width applies only when the plate marking is enabled.

| Field           | Default    | Range / step        | Meaning                              |
| --------------- | ---------- | ------------------- | ------------------------------------ |
| `roundness`     | `1`        | 0–1 / 0.01          | Cone to elliptical cap               |
| `capFlat`       | `0.095`    | 0.06–0.94 / 0.005   | Flat top / barrel radius             |
| `collarRise`    | `0.051`    | 0.026–0.09 / 0.001  | Bearing stack height (m)             |
| `neckPinch`     | `0`        | 0–0.24 / 0.005      | Bearing inset fraction               |
| `separation`    | `0`        | 0–0.028 / 0.001     | Flared lower cap (m)                 |
| `collarRivets`  | `0`        | 0–32 / 1            | Bearing sockets                      |
| `stripes`       | `0`        | 0–16 / 1            | Vertical head stripes                |
| `stripeWidth`   | `0.32`     | 0.05–0.85 / 0.01    | Stripe pitch fraction                |
| `tallSlots`     | `0`        | 0–6 / 1             | Tall access recesses                 |
| `topBand`       | `0`        | 0–0.42 / 0.01       | Upper bezel fraction                 |
| `bands`         | `11`       | 3–20 / 1            | Face band sectors                    |
| `bandWidth`     | `0.9`      | 0.2–0.98 / 0.01     | Painted sector fraction              |
| `bandHeight`    | `0.275`    | 0–0.4 / 0.005       | Face band height fraction            |
| `petalLength`   | `0.42`     | 0–0.68 / 0.01       | Crown wedge length fraction          |
| `grooves`       | `0`        | 0–5 / 1             | Crown seam rings                     |
| `transmission`  | `0`        | 0–0.9 / 0.01        | Canopy transmission                  |
| `circuits`      | `0`        | 0–18 / 1            | Logic card racks under canopy        |
| `radar`         | `true`     | on / off            | Main radar housing                   |
| `triangle`      | `false`    | on / off            | Triangular radar insert              |
| `paleMask`      | `false`    | on / off            | Match radar housing to shell         |
| `eyeLevel`      | `0.52`     | 0.25–0.62 / 0.01    | Radar height fraction                |
| `sensorCount`   | `0`        | 0–8 / 1             | Auxiliary lens count                 |
| `aerial`        | `0`        | 0–0.04 / 0.001      | Top antenna length within height (m) |
| `readouts`      | `2`        | 0–4 / 1             | Indicator rows                       |
| `status`        | `true`     | on / off            | Front status lamp                    |
| `projector`     | `true`     | on / off            | Front projector                      |
| `crownOptic`    | `false`    | on / off            | Upward projector                     |
| `aftSignal`     | `true`     | on / off            | Rear logic display and indicator     |
| `rearDoors`     | `3`        | 2–5 / 1             | Rear maintenance bays                |
| `rearSlats`     | `5`        | 2–8 / 1             | Slats per aft grille                 |
| `sideInlay`     | `false`    | on / off            | Enamel side doors                    |
| `paddles`       | `true`     | on / off            | Twin front utility arms              |
| `panelSlats`    | `0`        | 0–9 / 1             | Upper panel grille ribs              |
| `shoulderMark`  | `false`    | on / off            | Paint shoulder plates                |
| `shoulderWidth` | `0.55`     | 0.15–0.9 / 0.01     | Painted shoulder fraction            |
| `armLines`      | `1`        | 0–3 / 1             | Leg back ribs                        |
| `cuff`          | `0.045`    | 0–0.16 / 0.005      | Ankle cuff fraction                  |
| `leadLoops`     | `2`        | 1–3 / 1             | Ankle leads per foot                 |
| `leadRadius`    | `0.006`    | 0.003–0.009 / 0.001 | Ankle cable radius (m)               |
| `shellPaint`    | `0xb5bec5` | sRGB8 integer       | Opaque cap shell                     |
| `capPaint`      | `0x203889` | sRGB8 integer       | Face bands and instrument surrounds  |
| `crownPaint`    | `0x192c71` | sRGB8 integer       | Top plate                            |
| `enamel`        | `0x203889` | sRGB8 integer       | Body, shoulders and door inlays      |
| `canopy`        | `0x9eb4c2` | sRGB8 integer       | Glazed cap tint                      |
| `beacon`        | `0x46e372` | sRGB8 integer       | Rear indicator                       |

## Measured output

![Front, rear, and three-quarter near, mid and far views](views.jpg)

From left: front, rear with third shoe, then near, mid and far. Figures are for the two-foot R2-D2 preset. Draws exclude the inspection deck and shadows. LOD changes geometry independently of HD lighting.

| LOD  | Triangles | Vertices | Buffer bytes | Geometry draws |
| ---- | --------: | -------: | -----------: | -------------: |
| Near |    22,192 |   48,528 |    1,297,824 |             13 |
| Mid  |    10,816 |   23,480 |      628,416 |             12 |
| Far  |     3,240 |    7,148 |      190,992 |             12 |

Reproduce the 15 frames with the project's [capture tool](../../../../../tools/provider-fixtures/asset-review.mjs), using a new output folder:

```sh
SCENURGY_NO_GAMEPADS=1 SCENURGY_REVIEW_SCOPED=1 node tools/provider-fixtures/asset-review.mjs review-astromech asset-packs/star-wars/props/droids/astromech/review.json
```

The full frames are 1536 × 864 Babylon / Chromium 134 deck captures. The contact sheets use centred 680 × 850 crops scaled to 384 × 480 per cell. `examples.jpg` uses p0…p9 in order; `views.jpg` uses front, aft, p0, mid and far. These are [visual checks](../README.md#checks-and-reproduction), not a mobile performance benchmark.
