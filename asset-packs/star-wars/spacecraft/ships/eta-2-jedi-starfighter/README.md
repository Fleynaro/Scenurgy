# Eta-2 Jedi Starfighter

![Eta-2 Jedi Starfighter · Anakin Skywalker · Yellow · Babylon HD, deck](hd.jpg)

With `gear` extended the deck receives a real shadow. The two yellow folding surfaces sit level with the wing roots.

![Eta-2 Jedi Starfighter · Coruscant · Deployed · Babylon HD, orbit](hd-flight.jpg)

The deployed preset retracts the gear and raises the fins. The orbit view lets the canopy catch the environment without a floor under the wings.

![Eta-2 Jedi Starfighter · Anakin Skywalker · Yellow · Babylon HD, detail](hd-detail.jpg)

Check the cockpit rim and worn paint around the canopy. The curved reflection crosses the clear shell; the seat remains visible behind it.

[Reproduce this view and compare LOD costs](../../README.md#native-gallery-review).

The [Star Wars Databank](https://www.starwars.com/databank/eta-2-jedi-starfighter) identifies the Eta-2 flown by Anakin Skywalker and Obi-Wan Kenobi at Coruscant and gives its length as **5.47 m**. This is one editable Eta-2 Actis-class light interceptor, not the earlier Delta-7 and not a separate mesh for each pilot. The named subjects share the same design; repainting a ship does not assign it to a pilot.

![Yellow Eta-2 with folded radiator panels, four deck supports and a three-pane lid](eta-2.jpg)

The reference for the yellow airframe is [Lucasfilm's close view](https://lumiere-a.akamaihd.net/v1/images/ETA-2-starfighter-main-image_bedd3aaa.jpeg). The [design discussion, entry 3](https://www.starwars.com/news/the-starwars-com-10-best-starfighters), [Episode III story gallery](https://www.starwars.com/films/star-wars-episode-3-revenge-of-the-sith-story-gallery), [behind-the-scenes gallery](https://www.starwars.com/revenge-of-the-sith-behind-the-scenes) and supplied hangar views informed the split nose, raised capsule, window, markings and two parked poses. Apart from the documented length, dimensions and fittings are an artist's reconstruction. Surfaces are generated locally; no downloaded geometry, film pixels or third-party textures are packaged.

## Place a ship

```ts
import {
  buildEta2,
  eta2Anchors,
  eta2ObiWan,
  eta2Construction,
  decodeEta2Parameters,
} from "@scenurgy/star-wars-pack/spacecraft/eta-2-jedi-starfighter";

const request = { ...eta2ObiWan, canopy: 62, cover: false };
const model = buildEta2(1, request); // 0 near, 1 medium, 2 far
const anchors = eta2Anchors(request);
const construction = eta2Construction(decodeEta2Parameters(request));
```

- Use metres, +Y up, +Z toward the nose and +X starboard. The floor datum is at the origin. In the default pose the tips end at z = 2.735 and the pods at z = −2.735. The closed hull is about 4.39 m across and 1.85 m tall.
- With supports fitted, **berth** is the floor-centred `star-wars:hand.deckMount` v1 attachment, identity rotation. The four **pads** are returned separately. Their centres are x = ±0.53 at z = −1.29 and x = ±0.43 at z = 1.51 by default. Both the anchors and contact shapes scale with the drawing. The supported asset has no certified load rating.
- A vacant **socket** exposes `star-wars:eta2.domePort` v1, nominal diameter 0.478 m. This is a shallow seating ring with a recessed liner. The optional dome is a decorative cover, not a character. It does not publish a second occupied port.
- Prefix batch/range owners and port IDs per ship when composing a hangar. Apply the occurrence transform to positions and its rotation to normals. Preserve the construction tree separately from the optical hit ranges. A gallery preview does not commit World state.

## Editor

Open **Models → Star Wars → Eta-2 Jedi Starfighter** or `/models.html?model=star-wars%2Feta-2-jedi-starfighter`. The initial preset is Anakin's yellow ship. The sheet below shows, in reading order, Obi-Wan's red exterior, the open hangar arrangement, the yellow refit in flight pose and an independent teal variation. Changing a preset replaces field values, not the builder.

![Four editable combinations in the local Babylon inspector](poses.jpg)

| Controls                                | Admitted values; yellow defaults | Effect                                                                                                                    |
| --------------------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `length`                                | 4.6–6.4 m; 5.47                  | Uniform scale, including clearances and pads.                                                                             |
| `span`, `forkGap`                       | 91–113%, 78–120%; both 100       | Wing reach and width of the actual open nose notch.                                                                       |
| `sweep`, `lift`                         | ±0.15, ±0.14 m; 0                | Move the lateral hinge stations fore/aft and lift or drop the tines before overall scaling.                               |
| `depth`, `edgeBevel`                    | 80–128%, 20–130%; both 100       | Wing thickness and folded skin chamfer width.                                                                             |
| `canopy`, `cabinHeight`                 | 0–68°; 0. 90–112%; 100           | Hinge the lid or reshape the capsule and its matching seals.                                                              |
| `ribs`, `frame`                         | 6–12 integer; 8. 74–128%; 100    | Spokes in the forward window and width of the surrounding framing.                                                        |
| `opacity`, `lensColor`                  | 18–100%; 65. #23303A             | Smoked glass raster coverage and tint. The optical slot reports the complementary transmitted fraction, or opaque at 100. |
| `upholstery`, `seatColor`, `lights`     | on, #732D24, on                  | Fit the seat, headrest and consoles, choose cushion colour and add panel lamps if consoles exist.                         |
| `cover`, `portSocket`, `insertColor`    | on, on, #274483                  | Add a removable socket cover, choose the left or right shoulder, tint dome inlays.                                        |
| `gear`, `stance`                        | on; 82–114%, 100                 | Install all four supports or remove their ports and geometry; adjust lateral foot reach.                                  |
| `upperFoils`, `lowerFoils`              | independently 0–100°; 0          | Rotate each bank of heat-radiator leaves around the outer spars. Static configurations, not an animation.                 |
| `foilWidth`, `foilColor`                | 80–111%; 100. #CDA323            | Leaf chord and inside panel colour. For deep or low wings the lower chord is capped so the extended leaf clears the deck. |
| `exhaust`, `glowColor`                  | 0–100%; 0. #97CAFF               | Aft self-light level and luminous tint shared with panel lamps. Zero leaves the aft recess dark.                          |
| `bodyColor`, `paintColor`, `frameColor` | #A5A39E, #E0A813, #777672        | Alloy, enamel, exposed hardware and windscreen framing.                                                                   |
| `insignia`, `bands`, `stripe`           | on, 0–6 integer; 3. 60–130%; 100 | Roundels, number of trailing paint bars and broad wing-mask coverage.                                                     |
| `seams`, `wear`, `polish`               | on, 0–100%; 71, 41               | Access lines and small latches, panel patina and enamel clear finish.                                                     |
| `lod`                                   | near / mid / far; near           | Inspector-only representation request; never a mutation of the prepared design.                                           |

Colours are integer sRGB8 values. Invalid dimensions, unknown keys, fractional counts or an incomplete stored recipe are rejected. Both canopy and radiator angles are static art controls. There is no flight logic, live actor, interactive cockpit or animation rig.

## Fabrication and verification

`wings.ts` connects paired longitudinal sections. The inner edges remain independent, with no triangles or continuous collider bridging the nose. Each radiator has its own coordinate frame; inserts and contact proxies use the same hinge. `cockpit.ts` partitions a sheared ellipsoid into a lower shell, rear cowl, three panes and their frame. Rotating those panes exposes a real gap over the seat. `hardware.ts` owns the recessed socket, removable cover, pods and feet.

`construction.ts` describes one graph of occurrences. On the default ship, 206 parts each own an appearance, substrate and optical slot; 32 coarse contact proxies are independent of the requested LOD. The graph occupies about 81 kB of uncompressed JSON before host envelopes. Contact boxes approximate the shell; they are not optical ray targets. `surfaces.ts` uses the shared two-pass Facets writer to allocate only populated finish batches. Omitted pieces retain logical IDs without generating phantom hits.

Measured in the local inspector and worker provider, yellow default. Bytes count packed XYZ, normals and 16-bit indices, not materials or host overhead.

| LOD    | Triangles | Vertices | Buffer bytes | Draws | Hit owners |
| ------ | --------: | -------: | -----------: | ----: | ---------: |
| Near   |     9,886 |   20,778 |      557,988 |    11 |        206 |
| Medium |     5,256 |   11,192 |      300,144 |    10 |        173 |
| Far    |     1,824 |    3,900 |      104,544 |    10 |         74 |

The allocation ceilings are 20,000 / 9,500 / 3,800 triangles at 78 bytes per triangle worst case. Medium drops small fittings; far coarsens the ellipsoids and hinges and omits tiny paint and cabin details. The fork, glazing, static pose and deck contacts survive.

![Matched near, medium and far captures, then top, front, rear, bottom, side and aft perspective](inspection.jpg)

Run `npx vitest run tests/integration/assets/eta-2-jedi-starfighter.test.ts`. Tests use a pinned catalog, structured-cloned prepared recipes, real triangle cross-sections and ray hits, mixed hinge and door configurations, budget rejection, cancellation, invalid saved data and all presets. Screenshots were saved from the actual Babylon model inspector in local Chromium with SwiftShader; the sheets combine those captures. This is neither a mobile benchmark nor proof of full World placement.
