# Vulture Droid · Droid Starfighter

![Separatist blue in the horizontal flight pose](hd.jpg)

Open **Models → Star Wars → Vulture Droid** at
`/models.html?model=star-wars%2Fvulture-droid`. Move **Wing transformation**
from **Flight** to **Standing**. Stop between those endpoints or reverse the
motion. Four split wings become four feet, and the sensor rises on a
telescoping neck. **Optical lenses** is an independent dimmer.

![Separatist blue after standing on its four wing tips](inspection.jpg)

[Star Wars](../../../README.md) · [Controls](parameters.ts) · [Gallery and placement](index.ts) · [Deck contract](../../../shared/deck-vehicle/README.md) · [Stroke tests](../../../../../tests/integration/assets/vulture-stance.test.ts)

The [Star Wars Databank](https://www.starwars.com/databank/vulture-droid)
and [official still](https://lumiere-a.akamaihd.net/v1/images/databank_vulturedroid_01_169_6ef9fd50.jpeg)
supplement the supplied blue flight and standing images and warm sand reference.
The nominal horizontal dimensions are 6.96 m long and 1.86 m high. The span,
hinge locations, standing proportions and paint layout are artistic choices,
not documented measurements.

## Six starting recipes

**Separatist blue**, the initial Models preset, has a chequered transverse
band and pale pennants on the curved shells. **Trade Federation** swaps
those markings for warm sand and dark bands. **Invisible Hand** uses the
same dark bronze as the default deck placement. **Slate patrol**,
**Pale ochre** and **Inspection cradle** show alternative clefts, spans
and supports. The controls for every recipe remain editable.

![Trade Federation in warm sand with dark bands](trade-federation.jpg)

## Articulation

[Stance](stance.ts) publishes one reversible `stance` mechanism. The same
rigid semantic parts are drawn in both poses. Nothing needs a skeleton,
a second walking mesh or new vertex buffers each frame.

1. Raise the central body and slide both bearings laterally. The outer
   vanes travel one extra lobe width so the two rotating shells can pass
   each other.
2. Rotate the paired wings around the transverse axle by 90° plus and
   minus the selected splay. The [nested collars](hardware.ts) extend
   under the ovoid while the lenses follow its pitch. Low skids travel
   with the lower shells; optional tall display posts stay on the deck.
3. Lower the assembly to the contact datum, calculated from the same toe
   profile used by the [wing loft](lobes.ts).

The showcase is a stance change, not a walking cycle. The gallery moves
its drawn parts. The parked replica in the Invisible Hand and its
collision survey remain in their authored deck pose. SpaceSim still
starts the droid horizontal, without a pilot station.

## Build a parked occurrence

```ts
import {
  buildVultureDroid,
  placeVultureDroid,
} from "@scenurgy/star-wars-pack/spacecraft/vulture-droid";

const studio = await buildVultureDroid(0, { cleft: 0.38, glow: 0.7 });
const berth = await placeVultureDroid("deck.2", [6, 0, -12], Math.PI / 2, 1, {
  shellTint: 0x546e88,
  standHeight: 0.47,
});
```

`VultureDroidBuilder.build` uses the placement signature. Units are local
metres, +Y up and nose +Z; positive yaw turns toward +X. The required
`star-wars:hand.deckMount` v1 is at the centre of the pad plane. The shoes sit
at x = ±(span − lobeWidth)/2, z = 0, with nominal contact rectangles
0.312 × 0.73 m before pad adjustments.

## Editable parameters

Dimensions act before `scale`. Lens spacing is a surface angle in radians;
lens width and run scale the angular profile. Stripe positions are positive
fractions of the half-length. Colours are packed sRGB. `glow` changes
emission, not area lighting. Defaults below describe unthemed placement;
the initial Gallery livery explicitly overrides colours and markings.

| Control       | What changes                |      Range | Step |   Default |
| ------------- | --------------------------- | ---------: | ---: | --------: |
| `scale`       | Display scale ×             |      0.2–2 | 0.01 |       `1` |
| `standHeight` | Raise on supports (m)       |        0–3 | 0.01 |       `0` |
| `padWidth`    | Pad width ×                 |  0.65–1.35 | 0.01 |       `1` |
| `padLength`   | Pad length ×                |    0.6–1.4 | 0.01 |       `1` |
| `shellTint`   | Outer lacquer               | RGB 24-bit |    1 | `#513617` |
| `trimTint`    | Enamel inlays               | RGB 24-bit |    1 | `#352417` |
| `jointTint`   | Ovoid shell                 | RGB 24-bit |    1 | `#242028` |
| `strutTint`   | Connector alloy             | RGB 24-bit |    1 | `#66533C` |
| `lightTint`   | Lens tint                   | RGB 24-bit |    1 | `#FF3024` |
| `gloss`       | Clear finish                |        0–1 | 0.01 |    `0.33` |
| `wear`        | Scuffing                    |        0–1 | 0.01 |    `0.54` |
| `variation`   | Plate tonal range           |        0–1 | 0.01 |    `0.46` |
| `glow`        | Lens brightness             |        0–3 | 0.05 |       `1` |
| `lod`         | Geometry detail             |        0–2 |    1 |       `0` |
| `markings`    | Vane pennants               |        0–5 |    1 |       `0` |
| `legSpread`   | Leg splay from vertical (°) |      16–31 |    1 |      `22` |
| `neckLift`    | Head rise / height          |  0.41–0.59 | 0.01 |    `0.52` |
| `headNod`     | Standing head pitch (°)     |       4–24 |    1 |      `16` |
| `length`      | Wing length (m)             |    5.8–8.6 | 0.01 |    `6.96` |
| `span`        | Outside span (m)            |    4.9–7.6 | 0.01 |    `5.75` |
| `height`      | Parked height (m)           |  1.62–2.45 | 0.01 |    `1.86` |
| `depth`       | Centre chord ×              |  0.72–1.22 | 0.01 |       `1` |
| `sweep`       | Tip sweep (m)               | -0.28–0.39 | 0.01 |    `0.06` |
| `camber`      | Cross-body camber ×         |   0.64–1.2 | 0.01 |    `0.78` |
| `breast`      | Lower fairing ×             |    0.6–1.3 | 0.01 |    `0.79` |
| `bodyStripe`  | Dark centre fraction        |  0.16–0.58 | 0.01 |     `0.4` |
| `lobeWidth`   | Lobe width (m)              |  0.62–1.16 | 0.01 |    `0.88` |
| `cleft`       | Inner gap / height          |  0.12–0.45 | 0.01 |    `0.32` |
| `fullness`    | Tip taper exponent          |  0.57–1.45 | 0.01 |    `0.71` |
| `crown`       | Lobe rounding               |  0.38–0.93 | 0.01 |    `0.75` |
| `taper`       | Lobe tip to root depth      |  0.42–0.87 | 0.01 |    `0.82` |
| `lip`         | Rim band fraction           |  0.08–0.29 | 0.01 |    `0.14` |
| `stripe`      | Fore band position          |   0.41–0.8 | 0.01 |    `0.61` |
| `aftStripe`   | Aft band position           |  0.29–0.83 | 0.01 |    `0.46` |
| `ventCount`   | Joint grille blades         |        0–9 |    1 |       `5` |
| `headWidth`   | Ovoid width (m)             |  0.62–1.12 | 0.01 |    `0.92` |
| `headLength`  | Ovoid length (m)            |   1.6–2.89 | 0.01 |    `2.36` |
| `headShift`   | Head centre Z (m)           | -0.52–0.32 | 0.01 |   `-0.31` |
| `headTaper`   | Forward taper               |  0.02–0.53 | 0.01 |    `0.26` |
| `eyeSpacing`  | Lens separation fraction    |  0.12–0.56 | 0.01 |    `0.24` |
| `eyeWidth`    | Lens breadth ×              |   0.5–1.48 | 0.01 |    `1.14` |
| `eyeRun`      | Lens sweep ×                |  0.48–1.16 | 0.01 |    `1.11` |

## LOD and verification

At Near, **Geometry** changes the curved wing resolution from 10 to 32
arc samples through Eco, Standard, High and Ultra. Mid and Far keep the
wing markings and four toes with fewer subdivisions, fasteners and vents.
Texture/material quality is a separate control.

| Geometry      | Vertices | Triangles | Geometry bytes | Raw draws | Gallery batches |
| ------------- | -------: | --------: | -------------: | --------: | --------------: |
| Near Eco      |   13,480 |     6,364 |        361,704 |        10 |              54 |
| Near Standard |   20,744 |     9,948 |        557,544 |        10 |              54 |
| Near High     |   26,968 |    13,020 |        725,352 |        10 |              54 |
| Near Ultra    |   43,392 |    21,172 |      1,168,440 |        10 |              54 |
| Mid           |    9,932 |     4,688 |        266,496 |        10 |              54 |
| Far           |    4,604 |     2,204 |        123,720 |        10 |              51 |

Measures are for Separatist blue. Geometry bytes count positions, normals
and indices. Raw draws precede grouping by rigid motion and emissive
circuit. All levels share a 648-triangle static contact stream. The images
are 960 × 640 Babylon.js Gallery renders at Near Ultra, HD materials,
studio light and a 2048 shadow map (Chromium 134 / SwiftShader).

```sh
npx vitest run tests/integration/assets/vulture-stance.test.ts tests/unit/invisible-hand-vehicles.test.ts
```

The stroke test checks the analytical sweep of actual emitted vertices,
relation of the sensor to the mast, contact at four planted tips, and
exact return to horizontal. Deck tests cover the independent contact
mesh, rotated placement, selection rays and recipes at range extrema.


The two tagged aft fairing lenses keep their procedural geometry through all LODs. Models exposes a separate engine brightness control; Space flight spools them while translating without changing the fixed sensor palette or transforming the wings.
