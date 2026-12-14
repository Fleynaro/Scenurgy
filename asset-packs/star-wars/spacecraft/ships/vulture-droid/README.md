# Vulture Droid · Droid Starfighter

![Vulture Droid · Droid Starfighter · Invisible Hand · Babylon HD, deck](hd.jpg)

The paired dark outboard shells cast distinct shadows across the deck; the central red visor is a separate luminous finish. This is the static display pose.

[Reproduce this view and compare LOD costs](../../README.md#native-gallery-review).

[Star Wars](../../../README.md) · [Controls](parameters.ts) · [Gallery and placement](index.ts) · [Deck contract](../../../shared/deck-vehicle/README.md) · [Checks](../../../../../tests/unit/invisible-hand-vehicles.test.ts)

Open **Models → Star Wars → Vulture Droid** at
`/models.html?model=star-wars%2Fvulture-droid`. The default is the low,
stationary flight silhouette visible in the owner's Invisible Hand references.
The ovoid slopes aft; look from the opposite side to see both red markings.

![Invisible Hand, parked bronze finish, oblique view of the upper and lower wing shells](invisible-hand.jpg)

The [Star Wars Databank](https://www.starwars.com/databank/vulture-droid)
establishes the identity, nominal length (6.96 m) and height (1.86 m in the
horizontal pose). The [official image](https://lumiere-a.akamaihd.net/v1/images/databank_vulturedroid_01_169_6ef9fd50.jpeg)
helps distinguish the split lobes and tapered ovoid. The
[environment artist's page](https://macemadunusus.artstation.com/projects/OoD8Ry)
provides context, not vehicle dimensions. Span (5.75 m), markings, support
shoes and finish are visual approximations, not additional canon claims.
This is a static display; no walking pose, articulation or flight behaviour.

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

`VultureDroidBuilder.build` uses the placement signature. `decodeVultureDroid`
fills missing fields from `vultureDroidDefaults`; the Gallery card is
`vultureDroidGallery`. Units are local metres, +Y up and nose +Z; positive
yaw turns toward +X. The required `star-wars:hand.deckMount` v1 is at the
centre of the pad plane. The shoes sit at x = ±(span − lobeWidth)/2, z = 0,
with nominal contact rectangles 0.312 × 0.73 m times the two pad controls.
The gap under the airfoil is intentional. Do not infer physical contact
from its shadow. See the shared contract for scale, ownership and bounds.

## Construction

[Lobes](lobes.ts) loft four separate tapered half-superellipses. The inner
faces are filled but the gap between them stays empty except for the short
hub, flanges and transverse foil. Radius falls with normalized Z; a power
shapes the bluntness and a second exponent rounds the cross-section.
Axial cuts register the requested bands on the curved surface. The upper
and lower station sets mirror each other and share the same root. The
exposed gap fraction is measured at the root before adding the hub.
`taper` is the ratio of the tip gap to that root gap.

[Airfoil and ovoid](airfoil.ts) use a curved forward edge, straighter trailing
edge, centre stripe and an inset belly. A collar closes the underside even
at minimum camber. Red lenses follow a profile on the same tapered ellipsoid
instead of camera-facing rectangles. Smooth normals use the local gradient.
The `dome.port` and `dome.starboard` hit ranges are distinct from the shell,
as are the four lobes, inner wells, lips, bands, flanges and supports. Each
occurrence prefixes every semantic address. The fixed contact representation
samples the two halves separately, including the physical gap ahead of each hub.

**Invisible Hand** supplies the default bronze. **Separatist blue** replaces
the coatings and narrows the cleft. **Pale ochre** widens the foil and changes
the centre band. **Inspection cradle** raises the model and opens the cleft.
The lower-right example below is an unlisted combination, not a fifth preset.

![Front three-quarter, raised cradle, blue finish and short extra-wide-lobe stress case](variants.jpg)

## Editable parameters

Dimensions act before `scale`. Values labelled × multiply nominal drawings.
Lens spacing is a surface angle in radians; lens width and run scale the
angular profile. The stripe positions are positive distances from the
midpoint expressed as fractions of the half-length. Colour controls are
packed sRGB; `glow` controls the luminous finish rather than area lighting.

| Control       | What changes             |      Range | Step |   Default |
| ------------- | ------------------------ | ---------: | ---: | --------: |
| `scale`       | Display scale ×          |      0.2–2 | 0.01 |       `1` |
| `standHeight` | Raise on supports (m)    |        0–3 | 0.01 |       `0` |
| `padWidth`    | Pad width ×              |  0.65–1.35 | 0.01 |       `1` |
| `padLength`   | Pad length ×             |    0.6–1.4 | 0.01 |       `1` |
| `shellTint`   | Bronze lacquer           | RGB 24-bit |    1 | `#513617` |
| `trimTint`    | Wing stripe              | RGB 24-bit |    1 | `#352417` |
| `jointTint`   | Ovoid shell              | RGB 24-bit |    1 | `#242028` |
| `strutTint`   | Connector alloy          | RGB 24-bit |    1 | `#66533C` |
| `lightTint`   | Lens tint                | RGB 24-bit |    1 | `#FF3024` |
| `gloss`       | Clear finish             |        0–1 | 0.01 |    `0.33` |
| `wear`        | Scuffing                 |        0–1 | 0.01 |    `0.54` |
| `variation`   | Plate tonal range        |        0–1 | 0.01 |    `0.46` |
| `glow`        | Lens brightness          |        0–3 | 0.05 |       `1` |
| `lod`         | Geometry detail          |        0–2 |    1 |       `0` |
| `length`      | Wing length (m)          |    5.8–8.6 | 0.01 |    `6.96` |
| `span`        | Outside span (m)         |    4.9–7.6 | 0.01 |    `5.75` |
| `height`      | Parked height (m)        |  1.62–2.45 | 0.01 |    `1.86` |
| `depth`       | Centre chord ×           |  0.72–1.22 | 0.01 |       `1` |
| `sweep`       | Tip sweep (m)            | -0.28–0.39 | 0.01 |    `0.06` |
| `camber`      | Cross-body camber ×      |   0.64–1.2 | 0.01 |       `1` |
| `breast`      | Lower fairing ×          |    0.6–1.3 | 0.01 |       `1` |
| `bodyStripe`  | Dark centre fraction     |  0.16–0.58 | 0.01 |     `0.4` |
| `lobeWidth`   | Lobe width (m)           |  0.62–1.16 | 0.01 |    `0.88` |
| `cleft`       | Inner gap / height       |  0.12–0.45 | 0.01 |    `0.32` |
| `fullness`    | Tip taper exponent       |  0.57–1.45 | 0.01 |    `0.71` |
| `crown`       | Lobe rounding            |  0.38–0.93 | 0.01 |    `0.75` |
| `taper`       | Lobe tip to root depth   |  0.42–0.87 | 0.01 |    `0.82` |
| `lip`         | Rim band fraction        |  0.08–0.29 | 0.01 |    `0.14` |
| `stripe`      | Fore band position       |   0.41–0.8 | 0.01 |    `0.61` |
| `aftStripe`   | Aft band position        |  0.29–0.83 | 0.01 |    `0.46` |
| `ventCount`   | Joint grille blades      |        0–9 |    1 |       `5` |
| `headWidth`   | Ovoid width (m)          |  0.62–1.12 | 0.01 |    `0.92` |
| `headLength`  | Ovoid length (m)         |   1.6–2.89 | 0.01 |    `2.36` |
| `headShift`   | Head centre Z (m)        | -0.52–0.32 | 0.01 |   `-0.31` |
| `headTaper`   | Rear taper               |  0.02–0.53 | 0.01 |    `0.26` |
| `eyeSpacing`  | Lens separation fraction |  0.12–0.56 | 0.01 |    `0.24` |
| `eyeWidth`    | Lens breadth ×           |   0.5–1.48 | 0.01 |    `1.14` |
| `eyeRun`      | Lens sweep ×             |  0.48–1.16 | 0.01 |    `1.11` |

## LOD and verification

Circumferential sections use 32 / 20 / 12 samples, lobe arcs 14 / 8 / 4.
The four optical inlays sit in the inner split-wing recesses and follow
their lobe geometry. Far drops inlays, small fasteners and grille blades, coarsens the
shoulder and lens strips and retains the separation between the split wings.
The table measures the default instance without any parent namespace.

| LOD | Vertices | Triangles | Geometry bytes | Draws | Parts | Pick ranges | Range JSON bytes | Contact bytes |
| --- | -------: | --------: | -------------: | ----: | ----: | ----------: | ---------------: | ------------: |
| 0   |   14,960 |     7,204 |        402,264 |    10 |    47 |          94 |           10,030 |        19,872 |
| 1   |    6,452 |     3,040 |        173,088 |    10 |    47 |          94 |            9,976 |        19,872 |
| 2   |    2,172 |     1,032 |         58,320 |     9 |    37 |          72 |            7,441 |        19,872 |

![Matched near, medium, far views, then left, front and top](inspection.jpg)

Geometry bytes count typed positions, normals and indices only. Range JSON
is the compact serialization of the flat pick ranges; parent prefixes cost
extra. Independent static contact is the same across the three levels.

Run `npx vitest run tests/unit/invisible-hand-vehicles.test.ts` at the repository
root for direct SDK validation, optical and physical triangle probes, rotated
placement, parameter extremes and other unlisted mixtures. Use `npm run dev`
and the model URL above for visual review. These are actual 1344 × 854
Babylon.js Gallery viewer draws under Chromium WebGL2 / SwiftShader, studio
light at 1 and grid disabled. Contact sheets only tile and resize those
frames. This is local browser evidence, not a mobile performance test or a
versioned worker deployment. Exact perspective camera settings:

- Hero and LOD comparison: eye [6.95, 7.88, −8.6], target [0, 0.69, −0.13], vertical FOV 0.579 rad.
- Alternate front: [5.2, 4.1, 9.2] toward [0, 0.94, 0.07], FOV 0.616.
- Cradle: [8.4, 6.25, −9.7] toward [0, 2.07, 0], FOV 0.571.
- Blue: [−6.85, 5.94, 7.9] toward [0, 0.98, 0], FOV 0.591.
- Short stress case: [5.43, 5.12, 7.44] toward [0, 0.8, −0.14], FOV 0.68.
  Set `length=5.8, span=4.9, height=1.62, camber=0.64, depth=0.72, breast=1.3, headLength=2.89, eyeRun=1.16, eyeSpacing=0.12, eyeWidth=1.48, headWidth=1.12, lobeWidth=1.16, ventCount=9, crown=0.38, fullness=1.45, cleft=0.45` over the defaults.
