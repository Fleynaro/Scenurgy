# Naboo N-1 Starfighter

![Naboo gold · R2 in the dorsal socket · Babylon HD](hd.jpg)

Open **Models → Star Wars → Naboo N-1 Starfighter** or
`/models.html?model=star-wars%2Fnaboo-n1-starfighter`. The existing card now
shows a fitted cockpit and an independently replaceable astromech. Compare
the [previous exterior](before.jpg) from the same camera.

[Star Wars pack](../../../README.md) · [Cockpit](cockpit.ts) · [Dimensions and well](refit-layout.ts) · [Refit provider](refit.ts) · [Geometry checks](../../../../../tests/integration/assets/n1-refit.test.ts)

## Pilot eye: Three blue dials

Three turned shoulders surround recessed cobalt wafers, enamel scales and a dark centre mask. The outer banks show a pointer and level bars; the central crown carries a roll ladder. Ultra adds collar returns, a fine register, panel fasteners and denser grip rings.

Select **Near** with the pilot station fitted. Geometry **Eco / Standard / High / Ultra** costs 14,312 / 15,416 / 15,560 / 17,128 triangles in the [same camera recipe](flight-deck-review.json) (first preset without the optional astromech). The original 15 preview batches serve all four tiers. Material quality stays at **HD** in both Babylon captures. Mid, Far and the empty tub skip the added presswork. The registered airframe recipe and live controls are unchanged.

| Geometry Standard                                         | Geometry Ultra                                           |
| --------------------------------------------------------- | -------------------------------------------------------- |
| ![Standard geometry from the pilot seat](n1-standard.jpg) | ![Ultra geometry from the same pilot seat](n1-ultra.jpg) |

## Boarding and inspection

**Naboo gold** has a closed, transparent hood and a red-enamel R2.
**Theed hangar** raises the hood 77° for boarding, switches off the drives
and installs a blue R2. **Pearl study** changes the wing and cowling
proportions and fits an R5. **Cobalt study** removes both the resident
and the collar to expose the rectangular service aperture.

![Forward hinge and exposed pilot station](boarding.jpg)

![At the seated eye: three blue displays, twin hand grips and side controls](instruments.jpg)

The cockpit is an opening in the fuselage, not an insert placed over a
solid shell. The glazing and its bronze arch rotate together about a forward
hinge; the sill and seat stay on the airframe. A tilted proxy follows the
roof. The seated eye looks along +Z, above the instrument panel. The three
screens, graduated bezels, switches, foot pedals, padded seat, hand grips
and their caps have their own semantic ranges. The geometry is static:
no pilot character, boarding animation, flying controls or simulation.

![Closed canopy and raised R-series bearing](canopy.jpg)

[Resident and bearing close-up](resident.jpg) · [Open cockpit, port side](details.jpg)

![Aft view with blue resident and ring-shaped drive outlets](rear.jpg)

### Controls specific to Models

Combine any [airframe dimensions](#independent-parameters) with the
[refit controls](refit-controls.ts). `pinstripes` still controls the fine
hood arch. Do **not** send the old `dome`, `domeColor` or `domeSize`
settings to the new provider: the resident's head belongs to the droid.

| Keys                                      | Range and effect                                                                                                      |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `opening`, `opacity`                      | Static hood rotation 0–84°, glazing opacity 4–90%; optical transmission is its complement.                            |
| `interior`, `seatSlide`, `recline`        | Fit or remove the station, slide −5…8 cm, recline 4–13°. Removing it leaves a hollow tub without seat or eye anchors. |
| `readout`, `instruments`, `exhaust`       | Dial diameter 82–105%; independent display and drive emission 0–100%. No light or reflection is baked into paint.     |
| `seatColor`, `displayColor`, `driveColor` | Separate packed sRGB8 colours for upholstery, phosphor and exhaust.                                                   |
| `rise`, `collar`                          | Socket datum 6–18 cm above the aft spine reference. Remove the annular insert to expose the full service opening.     |
| `astromech`, `droidSeries`                | Gallery composition switch and independent R2–R9 chassis. No half-dome remains on an empty ship.                      |
| `domeTurn`, `customEnamel`, `droidAccent` | Head yaw −160…160°. Optionally override the chosen resident's enamel with a packed sRGB8 colour.                      |

![Removable shroud and droid removed; the service floor is visible](service.jpg)

The [shared fighter contract](../../shared/astromech-well.ts) locates
the sole plane 0.765 m below the nominal lip at 11 m ship length. The
0.87 × 0.62 m service aperture continues above that datum to clear the
shoulders under the detachable collar. Its bore surrounds the rotating
head. The [resident composer](../../shared/astromech-bay.ts) verifies
the independent R-series contact and bounds before positioning the complete
unit. Uniform `length / 11` scaling applies to both participants, never a
different squeeze for each replacement. The ship's `berth` port still
names its **tail**, not its droid socket.

```ts
import {
  decodeN1Refit,
  n1Anchors,
  nabooN1Gallery,
} from "@scenurgy/star-wars-pack/spacecraft/naboo-n1-starfighter";

const controls = { opening: 77, recline: 11, rise: 15 };
const { seat, eye, astromech, lip } = n1Anchors(decodeN1Refit(controls));
const view = await nabooN1Gallery.build({
  ...controls,
  astromech: true,
  droidSeries: "R7",
  domeTurn: -31,
  lod: "near",
});
```

The opt-in inspection manifest uses `star-wars:naboo-n1-v2`. The seat,
eye and `star-wars:hand.deckMount` v1 contact are asset-local metre poses
after resolving parent offsets. The resident is composed in Models, not
part of a saved ship recipe. Existing World locks and the six N-1 fixtures
in the Theed hangar still use the original v1 exterior below.

## Native review

The [camera plan](hd-review.json) renders the actual card, not a custom
scene. Keep HD materials independent of geometry detail. The [medium](mid.jpg)
and [far](far.jpg) frames use the same pose, lighting and camera as the
hero above. Only real display surfaces and drive rings emit on the
airframe; chromium highlights follow the environment.

| Naboo gold, full R2 installed | Vertices | Triangles | Geometry bytes | Geometry draws |
| ----------------------------- | -------: | --------: | -------------: | -------------: |
| Near                          |   42,018 |    23,972 |      1,179,320 |             22 |
| Medium                        |   17,670 |    10,844 |        505,704 |             20 |
| Far                           |   11,032 |     6,370 |        311,420 |             18 |

Measured in Babylon / Chromium 134 at 1440 × 810, excluding the orbit
backdrop. The empty service configuration (no collar or droid) measured
15,016 triangles and 15 draws near. These are not mobile GPU timings.

At the repository root, use a fresh output directory:

```sh
SCENURGY_REVIEW_WIDTH=1440 SCENURGY_REVIEW_SCOPED=1 node tools/provider-fixtures/asset-review.mjs /tmp/n1-review asset-packs/star-wars/spacecraft/ships/naboo-n1-starfighter/hd-review.json
npx vitest run tests/integration/assets/n1-refit.test.ts tests/unit/naboo-n1.test.ts tests/unit/naboo-hangar.test.ts tests/integration/assets/star-wars-naboo-catalog.test.ts tests/integration/assets/star-wars-surface-response.test.ts
```

## Retained Theed exterior (v1)

The [official Databank](https://www.starwars.com/databank/naboo-n-1-starfighter)
supplies the name and 11 m length. Other proportions are visual approximations
of the supplied views. The original synchronous v1 helpers below intentionally
retain their opaque canopy and decorative dome for level compatibility.

![Historical Naboo gold projection](naboo-gold.png)

![Historical Theed finish](theed.png)

### Compose the exterior

```ts
import {
  buildNabooN1,
  placeNabooN1,
  N1_HANGAR_FINISH,
  n1Berth,
  nabooN1Construction,
  decodeNabooN1Parameters,
} from "@scenurgy/star-wars-pack/spacecraft/naboo-n1-starfighter";

const display = buildNabooN1(0, { ...N1_HANGAR_FINISH, chromeEdge: 63 });
const meshes = [...display.meshes];
placeNabooN1(meshes, 1, { id: "east.02.n1", at: [13, 1, 0], yaw: Math.PI / 2 });
const standardSocket = n1Berth.pose;
const scaled = nabooN1Construction(decodeNabooN1Parameters({ length: 12 }));
```

Right-handed metres, +Y up, +Z forward, +X starboard. The origin is the
XZ midpoint at the lowest belly point, not an implied landing foot.
The standard envelope is 7.90 m wide, 2.15 m high and 11 m long.
Positive yaw turns the nose toward +X, applied before translation.
Place each occurrence with a distinct local key. The helper prefixes both
part and surface-slot IDs, rotates normals without translating them and
never shares mutable vertex streams between copies.

The rear port `berth` belongs to `tail` in the common asset frame:
`star-wars:n1-berth` v1, local position `[0,1.08,-5.5]`, local quaternion
`[0,1,0,0]` (outward −Z), 1 mm tolerance. Mate to an oppositely facing
receiver, not to the craft origin. `N1_BERTH_CLEARANCE` reserves a radius
of 0.06 m for the first 0.35 m on the standard tail. For a custom length,
multiply depth by `length / 11` and radius by
`(length / 11) * (tailGauge / 100)`; read the scaled pose from construction.
Check clearance against the room and neighbouring berths separately.

## Independent parameters

Shape percentages multiply the reference proportions before the final
`length / 11` scale. `chromeEdge` is a fraction of chord, not a global
scale. The director can supply sparse assignments; recipes preserve complete
values. The editor uses centimetres or one-percent increments unless stated.
The codec rejects unknown keys, non-finite values and out-of-domain overrides.

| Keys                                                               | Range and effect                                                                                                                                 |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `length`, `span`                                                   | 8–14 m in 0.01 m steps; 84–115% of the scaled 7.90 m width.                                                                                      |
| `bodyWidth`, `waist`, `noseWidth`                                  | 83–117%, 74–118%, 83–118%. Broad shoulder, aft contraction and chrome prow fullness.                                                             |
| `sweep`, `wingThickness`, `chromeEdge`                             | −36 to +48 cm of tip setback at reference size; 68–132% thickness; 18–75% polished leading chord.                                                |
| `tailGauge`                                                        | 60–166% of the central finial section. Does not move the docking point.                                                                          |
| `nacelleDiameter`, `capLength`, `bandWidth`                        | 78–116%, 70–128%, 40–160%. Nacelles shift laterally to preserve the requested span.                                                              |
| `cowlLength`, `sideTailLength`                                     | 75–118%, 58–118%. Chrome forebody and twin outboard taper lengths vary independently.                                                            |
| `canopyHeight`, `canopyWidth`, `canopyLength`                      | 76–122%, 79–115%, 78–115%. Rim and optional arch follow the bubble.                                                                              |
| `dome`, `domeSize`, `pinstripes`                                   | Toggle the cosmetic dome, scale its radius and collar to 75–117%, toggle the fine aft canopy arch. A blank collar remains if the dome is absent. |
| `hullColor`, `chromeColor`, `bandColor`, `glassColor`, `domeColor` | Five independent packed sRGB8 values, 0–0xffffff; native colour controls in the inspector.                                                       |
| `gloss`, `polish`, `brushing`, `wear`                              | Each 0–100%. Lacquer gloss, chrome polish, brushed longitudinal fluting and surface wear. Zero brushing omits the extra colour streams.          |
| `lod`                                                              | Editor selection `near`, `mid`, `far` maps to request levels 0, 1, 2. Not a recipe field.                                                        |

![Original four exterior examples before refit](presets.jpg)

## Geometry, ownership and limits (retained v1)

[Station tables](layout.ts) connect elliptical sections along +Z for the
fuselage and nacelles, ±X for wings and +Y for the dome. Adjacent finishes
agree on interface rings without hidden cap faces. The split between lacquer
and chrome on each wing follows two complementary elliptical arcs.
The [writer](geometry.ts) computes analytic angular tangents and longitudinal
chords, corrects the reflected wing's winding, then allocates one indexed
batch per active finish. Satin fluting uses local sheet coordinates; moving
a parked craft does not slide its finish. Clear-coat studio highlights are
viewer-dependent, not a reflection of the whole hangar.

[Construction](construction.ts) gives each occurrence a stable type, parent,
slot, appearance, substance and opaque optical response. The two cowls, rings,
reveals, caps, wing surfaces and side tails remain individually pickable.
The 16 skirt tiles and 8 crown tiles belong to the dome. The fine canopy arch
and tiles have no far-level hit ranges. Missing optional geometry has no
fictional hits. Eight coarse static box proxies are contact approximations,
not visibility evidence. The provider does not claim damage or support.

[Versioned link](builder.ts): `star-wars:nabooN1`, design
`star-wars:naboo-n1-v1`, recipe v1. The [manifest vocabulary](identity.ts)
does not import geometry. Preparation and cold restore use the pack's shared
exterior codecs. Bounded demand checks the worker fence before allocation and
between the six possible material groups. No full-detail intermediate is built
for coarser requests.

| Gold, default controls | Rings | Vertices | Triangles | Geometry bytes | Draws | Pick ranges |
| ---------------------- | ----: | -------: | --------: | -------------: | ----: | ----------: |
| Near                   |    40 |    6,157 |     9,620 |        262,096 |     6 |          48 |
| Medium                 |    24 |    3,757 |     5,796 |        159,280 |     6 |          48 |
| Far                    |    12 |    1,765 |     2,776 |         76,392 |     5 |          23 |

Ring counts are angular samples per full ellipse. Geometry bytes include
positions, normals, 16-bit indices and both optional RGBA streams. The
gallery's flat pick-range JSON adds 4,012 / 3,999 / 1,884 bytes, respectively,
before any parent prefixes. These are measured mesh sizes, not a mobile GPU
benchmark.

![Matching near, medium and far camera views](levels.jpg)

![Top, left, front and back orthographic checks](views.jpg)

## Historical capture notes

- Run `npx vitest run tests/unit/naboo-n1.test.ts` at the repository root.
  The fixture checks recipe restart, budget and cancellation, optical probes
  against indexed triangles, an empty-space ray, geometry and paint changes,
  pose/clearance and prefixed IDs, all four presets and mixed domain limits.
- The **v1** perspective and orthographic captures use the original Models
  worker at 1728 × 1080. The new card is covered separately by the current
  Babylon review and the v2 cockpit and socket probes above.

## Royal instruments (optional)

Select **Theed patrol · Royal instruments** or toggle **Live royal instruments** with the pilot station fitted. Unlike the A-wing, this panel has no freestanding scope and no separate target monitor: its crown houses the contact plot and its two lower shoulders house energy and systems behind their original round cobalt glass. Engraved graduations are stationary hardware, not pretend telemetry. Two knurled grips tilt separately from their fixed collars; three separate jeweled annunciators connect to the flight-state renderer. At Far, the instrument and grip geometry is omitted. Near/Mid have a pilot-eye inspection location.

The recognisable triple-dial instrument panel is retained from the existing reference-matched N-1; the game's displayed functions are an interpretation. For the prequel-era ship's silhouette, finishes and art direction see [StarWars.com: The N-1, with designer Doug Chiang](https://www.starwars.com/news/ships-of-the-galaxy-naboo-n-1-starfighter). It is not a flyable Squadrons design.
