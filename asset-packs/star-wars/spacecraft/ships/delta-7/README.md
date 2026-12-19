# Delta-7 Aethersprite-class Jedi Starfighter

**Models → Star Wars → Delta-7 Jedi Starfighter** · `star-wars/delta-7`. One empty station, a working opening in the wing for a separate astromech and three optional landing shoes. This is a procedural inspection model, not an amendment to a saved World pack pin.

![Scarlet and ivory Delta-7 over the planet, port astromech fitted](hd.jpg)

## Pilot eye: Three canted instrument wells

The bank tilts toward the pilot and takes three pressed octagonal rims with an inner return, tactile rocker faces and discrete meter heads. Ultra rolls the rim profile, adds fine switch ridges and subdivides the centre register without merging any of its twelve lamp picks.

Select **Near** with the pilot station fitted. Geometry **Eco / Standard / High / Ultra** costs 9,744 / 9,876 / 11,612 / 14,118 triangles in the [same camera recipe](flight-deck-review.json) (first preset without the optional astromech). The original 15 preview batches serve all four tiers. Material quality stays at **HD** in both Babylon captures. Mid, Far and the empty tub skip the added presswork. The registered airframe recipe and live controls are unchanged.

| Geometry Standard                                            | Geometry Ultra                                              |
| ------------------------------------------------------------ | ----------------------------------------------------------- |
| ![Standard geometry from the pilot seat](delta-standard.jpg) | ![Ultra geometry from the same pilot seat](delta-ultra.jpg) |

## Drawing and references

The [Star Wars Databank](https://www.starwars.com/databank/delta-7-jedi-starfighter) identifies the single-pilot Delta-7. The supplied red/ivory side view and aft view guide the low continuous wedge, swept leading edges, offset dome, short fin and two cylindrical outlets. The supplied grey/yellow view informs an **optional** forward axial refit, not the default placement. The cockpit controls, side-opening canopy and full-depth service blister are design choices for this model, not statements about film internals.

The drawing uses **+Z forward, +Y up, −X port** in nominal metres. `length / 8` uniformly scales the drawing, anchors and resident together; other dimension controls are in the eight-metre drawing. The default spans 4.96 m. [frame.ts](frame.ts) produces the common frame. [hull.ts](hull.ts) lofts the tapered centre, splits the wing and upper skin around the selected well, then adds bevels, segmented inlays, aft pods and optional gear. The fin stays put when the canopy turns.

| Rear three-quarter                                     | Underside                                           |
| ------------------------------------------------------ | --------------------------------------------------- |
| ![Fixed fin over the exposed pair of outlets](aft.jpg) | ![Tapered housing under the port socket](lower.jpg) |

## One seat, no pilot

[The cockpit](cockpit.ts) is an open tub with an adjustable seat, headrest, side consoles, central instruments and stick. The glass, seals and bows roll together around the starboard sill through 0–100 degrees, away from the fin. The fully raised canopy clears the seat from above. The seat and eye anchors follow `slide`; at nominal scale the eye is 0.702 m above the cushion contact. Turn off `interior` to remove the station and its anchors, not the aperture. Three shoes touch Y = 0 when fitted. These are static configurations; there is no actor, boarding animation or flight simulation.

| Temple · Boarding                                              | Pilot eye, canopy closed                   |
| -------------------------------------------------------------- | ------------------------------------------ |
| ![Starboard hinge raised over the empty station](boarding.jpg) | ![Pilot sightline and consoles](pilot.jpg) |

## Swapping the astromech

`delta7Anchors()` returns model-local poses in metres. The `astromech` anchor mates to the shared `hand.deckMount` v1 contract at the **floor**, not the head. The [receiver](well.ts) opens 0.87 × 0.62 m, descends 0.765 m from the lip to a solid 36 mm sole and extends below the shallow wing. The removable split collar narrows only above the shoulders. `central` relocates the cut, sole, fairing, collar and child together. `astromech: false` also clears the retainers so the full chassis can be removed.

[Gallery composition](gallery.ts) calls the shared [resident adapter](../../shared/astromech-bay.ts), not a second droid generator. R2–R9 are independently built; shape, head angle and enamel may change without changing the ship recipe. At nominal scale the port lip is at X = −1.105, Y = stance − 0.064, Z = socketZ. The optional spine lip is at X = 0, Y = stance + 0.278, Z = socketZ + 0.33.

| Installed                                       | Hangar · Inspection                                            |
| ----------------------------------------------- | -------------------------------------------------------------- |
| ![Port dome and two retaining plates](well.jpg) | ![Port socket with the resident and plates removed](empty.jpg) |

| Inspection with R2 reinstalled                    | Sunburst · Axial refit                                  |
| ------------------------------------------------- | ------------------------------------------------------- |
| ![Three-shoe stance on the shared deck](gear.jpg) | ![Grey and yellow refit with a central well](axial.jpg) |

## Editable controls

Five starting points: **Jedi · Scarlet**, **Temple · Boarding**, **Sunburst · Axial refit**, **Hangar · Inspection** and **Cerulean · Courier** (broader wing, smaller pods, R5). The presets supply values only. The first 41 fields describe the host. The remaining fields compose the child or select a representation. Defaults below refer to Jedi · Scarlet.

| Key            | Range                                 | Default | Effect                            |
| -------------- | ------------------------------------- | ------- | --------------------------------- |
| `length`       | 7…10m                                 | 8       | Drawing length                    |
| `span`         | 4.74…5.96m                            | 4.96    | Tip-to-tip span                   |
| `tip`          | 0.07…0.25m                            | 0.119   | Nose flat                         |
| `chord`        | 0.2…0.52m                             | 0.33    | Trailing corner cut               |
| `edge`         | 0.045…0.093m                          | 0.086   | Leading bevel                     |
| `stripe`       | 30…100%                               | 77      | Wing flash width                  |
| `markings`     | on/off                                | true    | Wing inlays                       |
| `inverse`      | on/off                                | false   | Reverse wing and central pigments |
| `seams`        | 2…10                                  | 6       | Spanwise seams                    |
| `spine`        | 0.15…0.35m                            | 0.24    | Raised spine width                |
| `fin`          | 0.88…1.39m                            | 1.06    | Dorsal fin height                 |
| `central`      | on/off                                | false   | Move socket to central spine      |
| `socketZ`      | -1.15…-1m                             | -1.07   | Socket position along length      |
| `retainer`     | on/off                                | true    | Split retention fairing           |
| `gear`         | on/off                                | false   | Landing gear                      |
| `stance`       | 0.99…1.41m                            | 1.1     | Deck height                       |
| `shoe`         | 0.4…0.73m                             | 0.56    | Skid depth                        |
| `spacing`      | 1.35…1.7m                             | 1.53    | Engine spacing                    |
| `radius`       | 0.273…0.38m                           | 0.334   | Engine radius                     |
| `ribCount`     | 2…9                                   | 6       | Sleeve bands                      |
| `vanes`        | 7…26                                  | 16      | Annulus flutes                    |
| `grilles`      | 4…15                                  | 9       | Cooling slots per side            |
| `power`        | 0…100%                                | 46      | Drive emission                    |
| `interior`     | on/off                                | true    | Pilot furniture                   |
| `canopy`       | 0…100°                                | 0       | Canopy opening                    |
| `rise`         | 0.51…0.67m                            | 0.58    | Canopy crown                      |
| `opacity`      | 6…91%                                 | 57      | Pane opacity                      |
| `frame`        | 80…125%                               | 100     | Frame width                       |
| `slide`        | -0.09…0.1m                            | 0       | Seat travel                       |
| `panelLights`  | 0…100%                                | 68      | Panel emission                    |
| `switches`     | 3…9                                   | 6       | Indicators per side               |
| `enamel`       | RGB                                   | #e9e6da | Hull paint                        |
| `squadron`     | RGB                                   | #9b2638 | Markings                          |
| `shellColor`   | RGB                                   | #7f7d80 | Lower hull                        |
| `capColor`     | RGB                                   | #d9a955 | Edge trim                         |
| `frameColor`   | RGB                                   | #727e89 | Canopy alloy                      |
| `glassColor`   | RGB                                   | #172338 | Glazing                           |
| `cushion`      | RGB                                   | #403837 | Upholstery                        |
| `glowColor`    | RGB                                   | #77c6fc | Drive apertures                   |
| `wear`         | 0…100%                                | 51      | Weathering                        |
| `polish`       | 0…100%                                | 34      | Polish                            |
| `astromech`    | on/off                                | true    | Fit independent astromech         |
| `droidSeries`  | R2 / R3 / R4 / R5 / R6 / R7 / R8 / R9 | R2      | Resident chassis                  |
| `customEnamel` | on/off                                | true    | Override droid enamel             |
| `droidAccent`  | RGB                                   | #9a2131 | Droid enamel                      |
| `domeTurn`     | -160…160°                             | 0       | Dome yaw                          |
| `lod`          | near / mid / far                      | near    | Geometry detail                   |

## Optical and geometry budgets

[Construction](construction.ts) parents the wing skins, engine assemblies, cockpit, receiver and optional gear to the airframe. The default host has 335 named occurrences and 15 coarse collision proxies. [Surface ranges](surfaces.ts) associate the real triangles with their owning parts rather than using collider shapes for vision. The same anchors and part tree survive simplification. Mid drops small fittings and reduces curve counts; far keeps the wedge, dome, cockpit shell and paired outlets while omitting most trim and instrumentation.

PBR coatings separate painted enamel, metals, padding and transmissive canopy. Weathering and polish alter the intrinsic response. Only indicators and drive apertures emit; no lamp spill, planetary reflection or shadows are baked into paint. The shared deck and orbit environments provide illumination. These captures allocate no per-ship bitmap maps.

Measured from the native Models preview at seed 407. Draws here count geometry batches, excluding the contextual scene. Bytes are geometry buffers, not total GPU residency.

| LOD  | Host only, no retainers: triangles / draws / bytes | With R2: vertices / triangles / draws / bytes | Host triangle ceiling |
| ---- | -------------------------------------------------- | --------------------------------------------- | --------------------- |
| Near | 9,876 / 15 / 572,136                               | 41,178 / 18,920 / 22 / 1,101,792              | 28,500                |
| Mid  | 4,624 / 15 / 260,304                               | 16,778 / 7,820 / 21 / 449,592                 | 12,500                |
| Far  | 1,322 / 10 / 76,140                                | 9,466 / 4,314 / 16 / 253,068                  | 5,800                 |

| Near · Standard                                   | Mid · HD                           | Far · HD                           |
| ------------------------------------------------- | ---------------------------------- | ---------------------------------- |
| ![Standard at the same near camera](standard.jpg) | ![Mid at the same camera](mid.jpg) | ![Far at the same camera](far.jpg) |

The lead image is Near · HD. In the matching Standard/HD orbit captures, shadow resolution changes from 1024 to 2048 and anisotropy from 4 to 8, while geometry stays at 18,920 triangles and the orbital context adds one draw. These are desktop Chromium/Babylon measurements at 1440×810, not a smartphone frame-rate claim.

## Reproduce

Run from the repository root with the project Node dependencies and Playwright Chromium installed:

```sh
node_modules/.bin/vitest run tests/integration/assets/delta-7.test.ts tests/integration/assets/star-wars-presentations.test.ts --maxWorkers=1 --minWorkers=1
SCENURGY_NO_GAMEPADS=1 SCENURGY_REVIEW_SCOPED=1 SCENURGY_REVIEW_WIDTH=1440 node tools/provider-fixtures/asset-review.mjs /tmp/delta-7-review asset-packs/star-wars/spacecraft/ships/delta-7/review.json
```

[The review plan](review.json) fixes cameras, presets and overrides. The focused tests exercise actual card builds, all eight residents, open and closed seat access, deck contact, the empty well at both sites, semantic coverage, deterministic buffers and rejection of unsupported or under-budget requests.

## Detailed cockpit

Use **Detailed cockpit** and select **Pilot instruments**. The centre
instrument is the navigation scope. Adjacent readouts report target and
reserve; their metal retainers and warning lenses are separate from the
screens. The cutaway two-handed wheel and separate gated quadrant use the
pilot seat datum and clear the sightline. No upgraded furniture is drawn
on Far or with Pilot furniture off. Changing the option does not move the
canopy or astromech.

The [Lucasfilm Delta-7 entry and Episode II cockpit clips](https://www.starwars.com/databank/delta-7-jedi-starfighter)
show the long wedge and high-visibility single-seat bubble. The installed
controls interpret that Jedi interceptor, not a purported Squadrons ship.
