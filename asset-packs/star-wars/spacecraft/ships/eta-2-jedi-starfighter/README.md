# Eta-2 Jedi Starfighter

> **Models now defaults to the [source-geometry v9 edition](source/README.md).**
> The original images and structural notes below document the retained
> procedural design. SpaceSim continues using its established geometry,
> cockpit ports and gameplay contracts; it does not use the v9 Models mesh.

[Spacecraft](../../README.md) · [Refit internals](refit/README.md) · [Controls](#editor)

![Eta-2 Actis with four radiator leaves deployed and the R2 shoulder mount · Babylon HD](hd-flight.jpg)

Open **Models → Star Wars → Eta-2 Jedi Starfighter**. The [same card](gallery.ts) now carries a working shoulder berth for a separately generated astromech, a furnished pilot station and tapered, two-sided radiator leaves. Seven presets set ordinary controls, not alternate mesh generators. See [the earlier model at exactly the same pose and camera](before.jpg).

| Folded · 0°                                 | Intermediate · 42°                                                |
| ------------------------------------------- | ----------------------------------------------------------------- |
| ![Yellow ship, closed wings](folded.jpg)    | ![Blue paint, R3, partially raised and lowered leaves](split.jpg) |
| **Deck · canopy closed**                    | **Red livery · canopy raised**                                    |
| ![Anakin preset in the deck studio](hd.jpg) | ![R4 in the red fighter, canopy at 53 degrees](red.jpg)           |

## Pilot eye: Twin binnacles

Both side consoles carry a tapered pod behind the paired yokes, leaving a clear central sightline. Ultra adds grip rings, fasteners, console indicators and finer readout marks. The two scales and grip trim remain solid when the optional lamps are disabled.

Select **Near** with the pilot station fitted. Geometry **Eco / Standard / High / Ultra** costs 7,364 / 7,388 / 8,444 / 10,820 triangles in the [same camera recipe](flight-deck-review.json) (first preset without the optional astromech). The original 11 preview batches serve all four tiers. Material quality stays at **HD** in both Babylon captures. Mid, Far and the empty tub skip the added presswork. The registered airframe recipe and live controls are unchanged.

| Geometry Standard                                            | Geometry Ultra                                              |
| ------------------------------------------------------------ | ----------------------------------------------------------- |
| ![Standard geometry from the pilot seat](actis-standard.jpg) | ![Ultra geometry from the same pilot seat](actis-ultra.jpg) |

## Boarding and service access

![Raised three-pane lid, upholstered seat and recessed controls](cockpit.jpg)

The flight deck has two separate open yokes, panel lamps, ribbed pedals, adjustable cushion bolsters and a slotted headrest. Moving the seat also moves the pilot eye. The **boarding** anchor is exposed from 62° with the seat installed. This is a prepared static boarding pose, not an animation or automatic actor fit.

| Front of the open pilot station                                           | R2 seated in the port cassette                                  |
| ------------------------------------------------------------------------- | --------------------------------------------------------------- |
| ![Paired grips and switches, ribbed tan seat and footwell](hd-detail.jpg) | ![Independent R2 above the removable shoulder collar](well.jpg) |

The through-cut measures **870 × 620 mm**, with its floor 765 mm below the lip at drawing scale. The wing, underside, paint, seams and contact boxes all leave space for the resident. At reference scale the floor is at (±1.219, 0.237, 0.045) m; the socket uses the common `star-wars:hand.deckMount` v1 contract. Turn **Fit shoulder retainer** off to inspect the legs and shoulders, or disable **Fit independent astromech** to inspect the empty bay. A shutter is only available when empty. The [shared adapter](../../shared/astromech-bay.ts) places a complete [astromech](../../../props/droids/astromech/README.md) without stretching or welding the child to the hull.

The [Star Wars Databank](https://www.starwars.com/databank/eta-2-jedi-starfighter) identifies the Eta-2 flown by Anakin Skywalker and Obi-Wan Kenobi at Coruscant and gives its length as **5.47 m**. This is one editable Eta-2 Actis-class light interceptor, not the earlier Delta-7 and not a separate mesh for each pilot. The named subjects share the same design; repainting a ship does not assign it to a pilot.

[Earlier v1 deck capture](eta-2.jpg).

The reference for the yellow airframe is [Lucasfilm's close view](https://lumiere-a.akamaihd.net/v1/images/ETA-2-starfighter-main-image_bedd3aaa.jpeg). The [design discussion, entry 3](https://www.starwars.com/news/the-starwars-com-10-best-starfighters), [Episode III story gallery](https://www.starwars.com/films/star-wars-episode-3-revenge-of-the-sith-story-gallery), [behind-the-scenes gallery](https://www.starwars.com/revenge-of-the-sith-behind-the-scenes) and supplied hangar views informed the split nose, raised capsule, window, markings and two parked poses. Apart from the documented length, dimensions and fittings are an artist's reconstruction. Surfaces are generated locally; no downloaded geometry, film pixels or third-party textures are packaged.

## Place the current Models edition

```ts
import { eta2Gallery } from "@scenurgy/star-wars-pack/spacecraft/eta-2-jedi-starfighter";

const craft = await eta2Gallery.build({
  ...eta2Gallery.presets[0]?.values,
  upperFoils: 75,
  lowerFoils: 42,
  canopy: 66,
  astromech: true,
  droidSeries: "R4",
  domeTurn: -30,
});
```

The inspection-only edition is admitted by `actisInspectionManifest` and `linkActis`. A World host would still need to bind the independent resident to the aircraft port. Existing v1 settings files receive only the added defaults on import, with the optional resident off. Saved World recipes are **not** silently upgraded.

## Retained v1 placement

The earlier World provider and Invisible Hand hangar deliberately continue using the historical airframe and shallow decorative cap. These entry points are for replay or retained compositions, **not** for the current Models refit.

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

Open **Models → Star Wars → Eta-2 Jedi Starfighter** or `/models.html?model=star-wars%2Feta-2-jedi-starfighter`. The initial preset is Anakin's yellow ship. Changing a preset replaces field values, not the builder. The [older pose sheet](poses.jpg) documents the retained v1 edition.

| Controls                                  | Admitted values; yellow defaults       | Effect                                                                                                                    |
| ----------------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `length`                                  | 4.6–6.4 m; 5.47                        | Uniform scale, including clearances and pads.                                                                             |
| `span`, `forkGap`                         | 91–113%, 78–120%; both 100             | Wing reach and width of the actual open nose notch.                                                                       |
| `sweep`, `lift`                           | ±0.15, ±0.14 m; 0                      | Move the lateral hinge stations fore/aft and lift or drop the tines before overall scaling.                               |
| `depth`, `edgeBevel`                      | 80–128%, 20–130%; both 100             | Wing thickness and folded skin chamfer width.                                                                             |
| `canopy`, `cabinHeight`                   | 0–68°; 0. 90–112%; 100                 | Hinge the lid or reshape the capsule and its matching seals.                                                              |
| `ribs`, `frame`                           | 6–12 integer; 8. 74–128%; 100          | Spokes in the forward window and width of the surrounding framing.                                                        |
| `opacity`, `lensColor`                    | 18–100%; 42. #23303A                   | Smoked glass raster coverage and tint. The optical slot reports the complementary transmitted fraction, or opaque at 100. |
| `upholstery`, `seatColor`, `lights`       | on, #B47946, on                        | Fit the seat, headrest and consoles, choose cushion colour and add panel lamps if consoles exist.                         |
| `cover`, `portSocket`, `insertColor`      | off, on, #274483                       | Close the vacant well, choose the shoulder and tint the service clasps.                                                   |
| `gear`, `stance`                          | on; 82–114%, 100                       | Install all four supports or remove their ports and geometry; adjust lateral foot reach.                                  |
| `upperFoils`, `lowerFoils`                | independently 0–100°; 0                | Rotate each bank of heat-radiator leaves around the outer spars. Static configurations, not an animation.                 |
| `foilWidth`, `foilColor`                  | 80–111%; 100. #CDA323                  | Leaf chord and outer panel colour. For deep or low wings the lower chord is capped so the extended leaf clears the deck.  |
| `exhaust`, `glowColor`                    | 0–100%; 0. #97CAFF                     | Aft self-light level and luminous tint shared with panel lamps. Zero leaves the aft recess dark.                          |
| `bodyColor`, `paintColor`, `frameColor`   | #A5A39E, #E0A813, #777672              | Alloy, enamel, exposed hardware and windscreen framing.                                                                   |
| `insignia`, `bands`, `stripe`             | on, 0–6 integer; 3. 60–130%; 100       | Roundels, number of trailing paint bars and broad wing-mask coverage.                                                     |
| `seams`, `wear`, `polish`                 | on, 0–100%; 71, 41                     | Access lines and small latches, panel patina and enamel clear finish.                                                     |
| `seatRibs`, `seatSlide`, `gripSpacing`    | 3–12; 8. −35…55 mm; 0. 424–520 mm; 482 | Cushion segment count, longitudinal track and control spacing.                                                            |
| `struts`, `taper`                         | 1–4; 2. 35–99%; 65                     | Internal braces per leaf and aft tip trim; the leading bevel clears the service cassette.                                 |
| `astromech`, `droidSeries`, `collar`      | on; R2 through R9, R2; on              | Fit the separate child, choose a builder recipe and add the removable annular retainer.                                   |
| `domeTurn`, `customEnamel`, `droidAccent` | ±160°; 0. off; #114D9C                 | Turn only the resident head and optionally override its recipe pigment.                                                   |
| `lod`                                     | near / mid / far; near                 | Inspector-only representation request; never a mutation of the prepared design.                                           |

Colours are integer sRGB8 values. Invalid dimensions, unknown keys, fractional counts or an incomplete stored recipe are rejected. Both canopy and radiator angles are static art controls. There is no flight logic, live actor, interactive cockpit or animation rig.

## Models measurements

The default yellow preset **includes R2** in these native mesh totals. A removed resident incurs no assembly work. The two near appearances share the same lighting contract: rough dielectrics for the cushion and painted panels, reflective metal trim, transmissive panes and emissive light elements. No lighting or glow is baked into the albedo. HD selects scene sampling, not a triangle multiplier. The deck and sky are reusable Gallery contexts, not part of the asset.

| LOD    | Triangles | Vertices | Packed geometry bytes | Draws | Optical ranges |
| ------ | --------: | -------: | --------------------: | ----: | -------------: |
| Near   |    16,088 |   34,786 |               931,392 |    18 |            403 |
| Medium |     8,000 |   17,328 |               463,872 |    16 |            273 |
| Far    |     4,842 |   10,588 |               283,164 |    15 |            165 |

## Historical v1 fabrication and verification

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

## Review and regeneration

```sh
npx vitest run tests/integration/assets/eta-2-jedi-starfighter.test.ts
SCENURGY_NO_GAMEPADS=1 SCENURGY_REVIEW_SCOPED=1 node tools/provider-fixtures/asset-review.mjs review-actis asset-packs/star-wars/spacecraft/ships/eta-2-jedi-starfighter/refit/review.json
```

Use a fresh destination. The [capture plan](refit/review.json) reproduces the eight refit views in Babylon/Chromium at 1536 × 864, including the same camera for the folded, intermediate and deployed leaves. `before.jpg` records preset 3 before the refit with the deployed camera. Tests use a pinned catalog, structured-cloned prepared recipes, real triangle cross-sections and ray hits, mixed hinge and door configurations, budget rejection, cancellation, invalid saved data and all presets. Screenshots were saved from the actual Babylon model inspector in local Chromium with SwiftShader; the sheets combine those captures. This is neither a mobile benchmark nor proof of full World placement.

### Optional pilot instruments

Enable **Flight deck → Detailed cockpit**, then choose **Camera locations → Pilot instruments**.
Port and starboard pods leave the round forward viewport clear. The paired castings house
radar/target faces on isolated supports, with a starboard flight yoke, a port throttle
and three independent indicator lenses. SpaceSim drives the installed surfaces; the
Models inspection view shows the unpowered instrument glass, not a simulated encounter.
The pristine source geometry and the independently furnished flight art have different
seat datums: the installation is fitted separately to each. Far and unfurnished builds
do not allocate this deck; the legacy mode is unchanged.

This is a new interpretation of the Episode III ship, **not** a ship flown in
Squadrons. References: [Lucasfilm ship entry](https://www.starwars.com/databank/eta-2-jedi-starfighter),
[Episode III production diaries](https://www.starwars.com/news/revenge-of-the-sith-20th-hyperspace-set-diaries)
and [Motive's cockpit design approach](https://www.ea.com/ea-studios/motive/amp/news/the-making-of-vr-part-1).
