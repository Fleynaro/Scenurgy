# ARC-170 Starfighter

**Models → Star Wars → Vehicles → ARC-170 starfighter** · `star-wars/arc-170` · one editable builder, four starting points. This inspection card does not change any pinned World recipe.

![Republic flight colours with the upper and lower leaves deployed](./hd.jpg)

| Aft quarter: separate drive collars and aft blister | On deck: folded radiators and independent open hoods |
| --------------------------------------------------- | ---------------------------------------------------- |
| ![Rear of the ARC-170](./rear.jpg)                  | ![Republic boarding configuration](./deck.jpg)       |

The three supplied reference views define the planform, tandem glazing and droid location. The [Star Wars Databank](https://www.starwars.com/databank/arc-170-starfighter) names the ship and describes a crew of three. This commissioned version intentionally has **two** seating positions. The third, aft-facing blister covers a service tray, not a seat. No crew figures, flight simulation or animated boarding are included. Both hoods and the airborne radiator leaves retain their own live controls.

## Optional live forward cockpit

In Models, enable **Tandem stations → Detailed pilot instruments** with **Crew furniture** on, then choose Near. In SpaceSim the occupied front seat requests this option automatically. A three-window layout replaces the forward decorative display: a recessed central scope, a port systems repeater and a separate starboard contact-identification panel. Five individually housed telltales sit beneath them. The centre column and port twin-grip engine quadrant are separate moving assemblies; the navigator's chart and its controls are untouched. Static Models previews show the physical lenses; the actual instruments receive data only in the running simulator.

The [Lucasfilm ARC-170 databank](https://www.starwars.com/databank/arc-170-starfighter) documents the distinct crew jobs, and [EA's Battlefront II Starfighter Assault](https://www.ea.com/games/starwars/battlefront/news/feel) is the game-era reference. The plate layout here is an original interpretation for our existing tandem airframe, not an instrument-by-instrument replica or a claimed Squadrons ARC-170. Cast and elastomer surrounds are separate intrinsic materials, not baked shadows; High/Ultra add grip ribs, retaining screws and marks on the fixed throttle gate.

## Near geometry: from Eco to Ultra

On **Near**, [the two crew stations](cockpit.ts) take the optional device geometry budget from the Models build context, not the recipe or material selector. Eco samples fewer canopy arcs, Standard retains the existing drawing. High and Ultra use normal derivatives along each elliptical bow and the section stack, carried through each independent hood rotation. The flat end windows remain deliberate hard breaks. The rear service blister is not a third crew station.

[The close-up tooling](crew-trim.ts) fits the original console pitch and instrument slots. A recessed display has a bevel, dark backing, luminous index tapes and a bank ladder for the pilot or nested contours for the navigator. Turned ferrules, stepped handgrip, switch guard rails and folded coaming vents use physical relief. Ultra adds finer graduations, fluting and fasteners, not a different livery or a brighter lamp. The artwork is decorative, not a live flight simulation. The astromech is a separately admitted child.

On preset 0 with the resident removed, Eco / Standard / High / Ultra cost **18,700 / 19,372 / 22,594 / 27,396** triangles and 15 airframe batches. A busy Ultra gear-down drawing with all hardware counts at their maxima costs 28,768 of 37,500 triangles. Disabling the interior keeps the original shell at every tier.

| Standard geometry · HD material                     | Ultra geometry · HD material                               |
| --------------------------------------------------- | ---------------------------------------------------------- |
| ![Standard pilot panel](arc-170-pilot-standard.jpg) | ![Ultra pilot panel, same camera](arc-170-pilot-ultra.jpg) |

![Ultra navigator’s survey display](arc-170-navigator-ultra.jpg)

The [fixed comparison](flight-deck-review.json) changes only geometry between paired frames. Mid and Far keep their original mesh buffers. [Regression tests](../../../../../tests/integration/assets/republic-large-cockpit-quality.test.ts) check actual registered Models paths, resolved surface ownership, active controls, distance cuts and budget limits. Counts exclude renderer passes; they are not a device FPS measurement.

```sh
node_modules/.bin/vitest run tests/integration/assets/republic-large-cockpit-quality.test.ts --maxWorkers=1 --minWorkers=1
SCENURGY_NO_GAMEPADS=1 SCENURGY_REVIEW_SCOPED=1 SCENURGY_REVIEW_WIDTH=1280 node tools/provider-fixtures/asset-review.mjs /tmp/arc-170-crew-review asset-packs/star-wars/spacecraft/ships/arc-170/flight-deck-review.json
```

## Boarding and equipment

![Two separate cockpit hoods, lifted to port, with the astromech behind both seats](./boarding.jpg)

| Forward pilot, viewed from the eye anchor        | Navigator, looking into the second station               |
| ------------------------------------------------ | -------------------------------------------------------- |
| ![Forward instruments and grip](./pilot.jpg)     | ![Chart screen and rotary control](./navigator.jpg)      |
| Fitted R2 in the split collar                    | Refit with the lift path cleared                         |
| ![Independent child in the socket](./socket.jpg) | ![Empty service well with accessible floor](./empty.jpg) |

- The **pilot** and **navigator** hoods rotate independently around their longitudinal hinges. The glass, arch bows and stringers move together without sweeping into the next compartment. A stepped central bulkhead separates the wells. At 104° each hood clears its own vertical seat approach. The seat cushion and eye reference translate together along the rail. No canopy switch silently hides a seat.
- `arc170Anchors(airframe)` returns model-local poses in metres. `stations` has one entry per fitted seat: `id`, `seat`, `eye`, `hinge`, `boarding`. Use `pilot.seat`, `pilot.eye`, `navigator.seat` and `navigator.eye` in [construction](./construction.ts). `interior: false` removes both stations' furniture and seat/eye ports, not their glazing or the droid.
- The standard 0.87 × 0.62 m [service well](../../shared/astromech-well.ts) is centred on the keel behind the second station at Z = −2.63. Attach to `astromech`, the actual floor 0.765 m below `lip`, via optional `star-wars:hand.deckMount` v1. The [same adapter as X/Y-wing](../../shared/astromech-bay.ts) checks the provider's mount and dimensions, then installs a separate resident at uniform scale. Freely exchange R2 through R9, turn the head, or remove the whole unit. Removing the resident also releases both collar halves. No welded dome or hidden floor cap.
- The two fittings are static assembly states. Collider boxes are conservative contact proxies, not a validated character navigation or collision-free animation system.

## Parameter reference

Choose **Republic · Extended**, **Republic · Boarding**, **Hangar · Refit** or **Survey · Dusk** and edit any combination. The defaults below describe the raw controls; the first preset overrides the resident's enamel to red. The 44 [airframe controls](./parameters.ts), five [resident controls](../../shared/astromech-well.ts) and one representation selection are independent. Angles are in degrees; colours are packed sRGB. The length slider uniformly scales the entire nominal drawing, including crew datums and the resident, by `length / 14.5`. The angled end caps add roughly 4 mm to the nominal length.

| Key            | Range            | Default  | Meaning                               |
| -------------- | ---------------- | -------- | ------------------------------------- |
| `length`       | 12…17m           | 14.5     | Drawing length                        |
| `beam`         | 1.21…1.42m       | 1.34     | Central half-beam                     |
| `beak`         | 0.65…1.37m       | 1.03     | Nose drop                             |
| `stripe`       | 36…124%          | 100      | Livery stripe height                  |
| `markings`     | on/off           | true     | Painted bands                         |
| `hatches`      | 3…9              | 6        | Side hatches                          |
| `retainer`     | on/off           | true     | Split neck collar                     |
| `gear`         | on/off           | false    | Landing gear                          |
| `stance`       | 1.94…2.81m       | 2.08     | Minimum deck height                   |
| `span`         | 20…25m           | 22.6     | Main span                             |
| `sweep`        | -0.4…1.2m        | 0.45     | Aft tip offset                        |
| `tip`          | 16…44%           | 30       | Painted tip extent                    |
| `foilAngle`    | 0…38°            | 23       | Radiator opening per face             |
| `foilLength`   | 56…79%           | 67       | Radiator reach                        |
| `cutout`       | 21…38%           | 32       | Truss aperture length                 |
| `roundels`     | on/off           | true     | Radiator insignia                     |
| `vanes`        | 4…14             | 9        | Louvre count                          |
| `spar`         | 4.8…6.65m        | 6        | Outboard spindle length               |
| `spread`       | 5.44…6.45m       | 5.6      | Intake centre spacing                 |
| `radius`       | 1.03…1.26m       | 1.18     | Intake radius                         |
| `inletBar`     | 0…90°            | 63       | Intake bar inclination                |
| `ribCount`     | 12…32            | 24       | Intake flutes                         |
| `conduits`     | 4…10             | 8        | Visible service lines                 |
| `power`        | 0…100%           | 62       | Drive emission                        |
| `interior`     | on/off           | true     | Crew furniture                        |
| `canopy`       | 0…104°           | 0        | Pilot hood opening                    |
| `aftCanopy`    | 0…104°           | 0        | Navigator hood opening                |
| `slide`        | -0.08…0.15m      | 0        | Pilot seat travel                     |
| `aftSlide`     | -0.08…0.12m      | 0        | Navigator seat travel                 |
| `dome`         | 95…115%          | 100      | Greenhouse rise                       |
| `opacity`      | 10…90%           | 55       | Canopy opacity                        |
| `frame`        | 75…122%          | 100      | Frame gauge                           |
| `panelLights`  | 0…100%           | 56       | Panel emission                        |
| `switches`     | 3…9              | 6        | Console indicators per side           |
| `enamel`       | RGB              | 0xded9ca | Fuselage paint                        |
| `squadron`     | RGB              | 0x923239 | Flight colour                         |
| `shellColor`   | RGB              | 0x97968e | Metal panel                           |
| `capColor`     | RGB              | 0xe7c57a | Roundel centre                        |
| `frameColor`   | RGB              | 0xb6afa2 | Hood struts                           |
| `glassColor`   | RGB              | 0x402619 | Glazing                               |
| `cushion`      | RGB              | 0x4b342a | Upholstery                            |
| `glowColor`    | RGB              | 0xff356b | Drive aperture                        |
| `wear`         | 0…100%           | 65       | Weathering                            |
| `polish`       | 0…100%           | 36       | Clearcoat polish                      |
| `astromech`    | on/off           | true     | Fit the independently generated child |
| `droidSeries`  | R2…R9            | R2       | Chassis recipe                        |
| `customEnamel` | on/off           | false    | Override the chassis accent           |
| `droidAccent`  | RGB              | 0x114d9c | Chassis accent when enabled           |
| `domeTurn`     | −160…160°        | 0        | Resident head yaw                     |
| `lod`          | near / mid / far | near     | Mesh sampling, not material quality   |

## Geometry, appearance and measured cost

- The [drawing frame](./frame.ts) is +Y up, +Z forward and +X right. The reference-derived primary proportions are interpreted artistically, not surveyed dimensions. A [segmented undertray](./hull.ts) carries a drooping lofted nose, separate side panels and cut-away upper bays. The [cockpit](./cockpit.ts) glass uses elliptical sections tracking the same points as its frames.
- Each [nacelle](./nacelle.ts) has a real recessed throat, diagonal brace, tapered sleeve and rear outlet. The [main planes](./wings.ts) stay fixed while the upper and lower leaves counter-rotate. Each has an open truss, a curved end and a separate hinge. The deck datum rises when necessary to keep the lower leaves clear of the floor. Body, blade, hinge, glass, switches and resident ranges retain independent semantic identities within batches grouped by finish.
- PBR enamel, worn alloy, dark upholstery and transmissive glass respond to scene lighting. Only actual indicator lenses and outlet inserts emit. No lighting is painted into surfaces. Shared **orbit** and **deck** profiles switch on `gear`. HD is an independent viewer setting; the captures below used 2048² shadows with 8× anisotropy.
- Near keeps cockpit switches and service plumbing. Mid reduces arcs and removes small hardware. Far keeps the six-plane silhouette, openings and glazing, omitting seat geometry but retaining the logical mount records. The separate child uses its own mid / far / far meshes. Airframe-only admission ceilings are 37,500 / 15,500 / 7,500 triangles. The following measurements include the fitted R2. These are geometry counts, **not** mobile frame-rate claims.

| LOD  | Vertices | Triangles | Buffer bytes | Model draws |
| ---- | -------: | --------: | -----------: | ----------: |
| Near |   62,944 |    28,304 |    1,680,480 |          22 |
| Mid  |   26,824 |    12,094 |      716,340 |          18 |
| Far  |   15,792 |     7,172 |      422,040 |          15 |

| Mid                                    | Far                          |
| -------------------------------------- | ---------------------------- |
| ![Medium-detail fleet view](./mid.jpg) | ![Far silhouette](./far.jpg) |

## Reproduction

Actual Babylon / Chromium frames, 1440 × 810. Use a fresh output directory with the pinned dependencies and Chromium. The [review plan](./review.json) fixes the same camera for all three exterior LODs. The [focused tests](../../../../../tests/integration/assets/arc-170.test.ts) check sealed recipe replay, material-only edits, surface coverage, eye rays, seat approaches, droid clearance, pose changes, deck contact, budget refusal and all presets.

```sh
node_modules/.bin/vitest run tests/integration/assets/arc-170.test.ts --maxWorkers=1 --minWorkers=1
SCENURGY_NO_GAMEPADS=1 SCENURGY_REVIEW_SCOPED=1 SCENURGY_REVIEW_WIDTH=1440 node tools/provider-fixtures/asset-review.mjs /tmp/arc-170-review asset-packs/star-wars/spacecraft/ships/arc-170/review.json
```
