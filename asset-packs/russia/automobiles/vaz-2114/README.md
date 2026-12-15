# VAZ-2114 / 2115 · Самара II

[Russia → Automobiles](../README.md) · [Gallery](gallery.ts) · [Provider](index.ts) · [Geometry tests](../../../../tests/integration/assets/russia-samara-ii.test.ts) · [Drive tests](../../../../tests/integration/assets/drive-vaz.test.ts)

Choose **Models → Russia → Automobiles → VAZ-2114 / 2115**. Select **серебристая** to see the 2115, or change `bodyStyle` to `sedan` on any build without losing its tuning. The two cars use one builder (`russia:vaz2114`) and one gallery card (`russia/vaz-2114`). The model number never enters the geometry functions.

![VAZ-2114: contoured front bumper, split grille and corner indicators](0-front.jpg)

## Two rear structures

| Five-door 2114                                   | Four-door 2115                                                                                |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| ![2114 raised sill with fixed lamps](0-rear.jpg) | ![2115 raised deck, red centre reflector, white reversing prisms and a low plate](1-rear.jpg) |
| ![Open 2114 liftgate](0-hatch.jpg)               | ![Open 2115 boot, fixed backlight and outer pods](1-hatch.jpg)                                |

The 2114's [roof-hinged opening](../vaz-2108/hatch.ts) carries the rear glass, heater grid, optional wiper and spoiler. The optical blocks and plate stay below its high sill. The 2115's [notchback](tail.ts) has a different rear window, deck height, panel seams, bumper pocket and loading aperture. Its dropped centre carries the reflector, two reversing lamps and spoiler. The wraparound outer pods, rear window and low plate stay on the car. The lid and fender returns meet at the same tapered stations; there is no second wall across the opening.

### Stock dimensions

The owner-supplied elevation drawings set the nominal distances below, in millimetres. The photographs guide [the nose](fascia.ts), [side trim](flank.ts), [cockpit](dashboard.ts) and [rear furniture](tail.ts). They are not textures or included in the model.

| Shell | Length | Width | Height | Front overhang | Wheelbase | Rear overhang | Front/rear track |
| ----- | -----: | ----: | -----: | -------------: | --------: | ------------: | ---------------: |
| 2114  |  4,122 | 1,650 |  1,402 |            860 |     2,460 |           802 |    1,400 / 1,370 |
| 2115  |  4,330 | 1,620 |  1,420 |            860 |     2,460 |         1,010 |    1,400 / 1,370 |

[Assembly](assembly.ts) works in metres. +Z points forward, +X to the driver's side, Y=0 is the road. The front bumper locates **both** axles: 860 and 3,320 mm aft. All 208 mm of additional length are behind the rear wheels. The steel shell ends 68 mm inside the nominal bumper tips. The envelope excludes the mirrors, optional protruding trim and roof gear. Ride offsets move the cabin, engine and attachments with the body. Wheel offset is per side; the positive limit is also clamped to half the body width minus 709 mm minus the tyre's half width to keep wide tyres inside the wings. This is a procedural likeness, not manufacturing CAD.

## Cabin and service equipment

![Samara II moulded instrument panel, analogue dials, vent bank and central console](0-cockpit.jpg)
![Transverse front-drive engine bay](0-engine.jpg)

- Four usable seating ports: driver and up to three passengers. The [seat and door assemblies](../vaz-2105/saloon.ts), wheel pivot and hand targets use common vehicle datums. The dashboard and centre stack are specific to Samara II. Gauge needles, vent slats and buttons represent physical trim, not live telemetry.
- The hood control in Models opens the bonnet independently of the [transverse installation](../transverse.ts). The intake, cover, wiring, battery and optional strut brace are build choices. The trunk control opens the fitted rear closure, not the tools or spare. The cover obscures a stowed spare; omit it to expose the wheel. The shelf can be removed or fitted with speakers.
- `rearWing: none` removes its high stop lamp. `wiper` affects only the hatchback. `clearSignals` changes the passive cover, not the amber turn circuit. `powered` sets the initial lamp appearance. Tint, cloth weave, dashboard vinyl and paint wear use the shared material renderer, not separate texture-resolution knobs.
- Each side door has its own hinge and trim. The front mirror moves with its door; the rear quarter light stays fixed. The shared mechanism system drives steering, wheel roll and suspension. The six dimmer channels cover headlamps, rear lamps, reverse, left/right signals and instrumentation.
- **Drive** uses a front-drive chassis (equal torque shares on the two front hubs), handling values, four seats and the ordinary deformation, lamps, bumper, closure and repair paths. **Models** can opt into fracture with `destructible`; this is independent of road impacts. The manifest exports the provider for explicit placement. It does not introduce an automatic traffic spawner or world AI.

## Starting recipes

![Eight builder presets](thumbnails.jpg)

1. **VAZ-2114 · шампань** — Five doors, two-tone bumpers, charcoal mouldings and a short tail foil.
2. **VAZ-2115 · серебристая** — Notchback, painted rub strips, high stop lamp and a low registration recess.
3. **VAZ-2114 · графит** — Lowered, dark glass, five-spoke rims and a body-coloured skirt.
4. **VAZ-2115 · вишня** — Red saloon with contrasting trim, slim blade and clear corners.
5. **VAZ-2114 · сервис** — Workshop car, exposed wheel well, no parcel tray, strut brace and loom.
6. **VAZ-2115 · дачная** — Roof rack, cloth seats, rubber luggage mat and raised suspension.
7. **VAZ-2114 · спорт** — Sport intake, two-tone rally paint, stiffened front end and close-ratio cornering setup.
8. **VAZ-2115 · ночная** — Deep blue saloon with an open glass roof, warm fog lights and graphite wheels.

## Configuration

The [schema](parameters.ts) supplies 81 editable family fields. The gallery adds seed, LOD and optional fracture. Values below use the stock champagne hatchback. The defaults of an existing preset are not reapplied when changing an individual field.

### Body and lamps

| Key             | Use                     | Range / choices                               | Default     |
| --------------- | ----------------------- | --------------------------------------------- | ----------- |
| `bodyStyle`     | Samara II body          | `hatchback`, `sedan`                          | `hatchback` |
| `roof`          | Roof insert             | `solid`, `sunroof`, `panorama`                | `solid`     |
| `roofGear`      | Roof equipment          | `none`, `rails`, `rack`, `box`, `lightbar`    | `none`      |
| `rubStrip`      | Door mouldings          | `graphite`, `body`, `black`, `accent`, `none` | `graphite`  |
| `bumper`        | Bumper faces            | `two-tone`, `painted`, `black`, `accent`      | `two-tone`  |
| `rainGuards`    | Door wind deflectors    | boolean                                       | `false`     |
| `rearWing`      | Tail spoiler            | `factory`, `none`, `blade`, `club`            | `factory`   |
| `spoilerHeight` | Spoiler rise (%)        | 0…100, step 1                                 | `35`        |
| `centreGarnish` | Rear centre panel       | `stock`, `dark`, `body`                       | `stock`     |
| `lensFluting`   | Prismatic lens fluting  | boolean                                       | `true`      |
| `clearSignals`  | Clear corner lenses     | boolean                                       | `false`     |
| `badge`         | Bonnet and deck emblems | boolean                                       | `true`      |
| `grille`        | Radiator slot           | `bars`, `mesh`, `bright`                      | `bars`      |
| `grilleRows`    | Slot slats              | 1…4, step 1                                   | `2`         |
| `sideSkirts`    | Rocker covers           | `painted`, `standard`, `carbon`               | `painted`   |
| `flares`        | Arch mouldings          | `painted`, `plain`, `bolted`, `rugged`        | `painted`   |
| `hoodDetail`    | Bonnet pressing         | `plain`, `vents`, `scoop`, `powerBulge`       | `plain`     |
| `mudFlaps`      | Rear mud flaps          | boolean                                       | `true`      |
| `splitter`      | Chin spoiler            | boolean                                       | `false`     |
| `exhaust`       | Exhaust                 | `single`, `twin`, `dual`                      | `single`    |
| `plate`         | Registration plates     | boolean                                       | `true`      |
| `fogLights`     | Auxiliary fog lights    | boolean                                       | `false`     |
| `powered`       | Start with lights on    | boolean                                       | `false`     |
| `temperature`   | Headlamp colour         | `halogen`, `daylight`, `ice`, `amber`         | `halogen`   |

### Paint and glass

| Key              | Use                 | Range / choices                                                                      | Default    |
| ---------------- | ------------------- | ------------------------------------------------------------------------------------ | ---------- |
| `paint`          | Body paint          | 24-bit RGB                                                                           | `#d6d4bc`  |
| `secondary`      | Contrast paint      | 24-bit RGB                                                                           | `#e77724`  |
| `finish`         | Paint finish        | `metallic`, `gloss`, `satin`, `matte`                                                | `metallic` |
| `livery`         | Roof and stripes    | `solid`, `roof`, `lower`, `stripes`, `centre`, `track`, `rally`, `spear`, `blackout` | `solid`    |
| `stripeWidth`    | Stripe width (%)    | 0…100, step 1                                                                        | `44`       |
| `contrastBonnet` | Contrasting bonnet  | boolean                                                                              | `false`    |
| `weathering`     | Enamel wear         | 0…1, step 0.01                                                                       | `0.09`     |
| `tint`           | Glass tint (%)      | 10…85, step 1                                                                        | `21`       |
| `windowTrim`     | Glass surround      | `black`, `chrome`, `body`                                                            | `black`    |
| `trim`           | Trim finish         | `black`, `smoke`, `chrome`, `contrast`                                               | `black`    |
| `doorBrightwork` | Chrome pull handles | boolean                                                                              | `false`    |
| `mirrors`        | Mirror housing      | `factory`, `sport`, `retro`                                                          | `factory`  |
| `mirrorPair`     | Passenger mirror    | boolean                                                                              | `true`     |

### Wheels and stance

| Key            | Use               | Range / choices                                             | Default    |
| -------------- | ----------------- | ----------------------------------------------------------- | ---------- |
| `ride`         | Suspension offset | -55…40 mm, step 5                                           | `0`        |
| `offset`       | Wheel offset      | -25…18 mm, step 1                                           | `0`        |
| `tyreWidth`    | Tyre width        | 155…215 mm, step 5                                          | `165`      |
| `diameter`     | Tyre diameter     | 555…605 mm, step 5                                          | `575`      |
| `tread`        | Tyre pattern      | `street`, `slick`, `trail`                                  | `street`   |
| `rimStyle`     | Wheel design      | `steel`, `star`, `split`, `turbine`, `aero`, `mesh`         | `steel`    |
| `spokes`       | Spokes or slots   | 4…9, step 1                                                 | `8`        |
| `rimFinish`    | Wheel finish      | `alloy`, `graphite`, `black`, `bronze`, `white`, `contrast` | `alloy`    |
| `rimInches`    | Rim diameter      | 13…17 in, step 1                                            | `13`       |
| `brakes`       | Brake discs       | `standard`, `sport`, `ceramic`                              | `standard` |
| `caliperColor` | Calipers          | 24-bit RGB                                                  | `#605d57`  |

### Cockpit and seats

| Key              | Use                   | Range / choices                         | Default   |
| ---------------- | --------------------- | --------------------------------------- | --------- |
| `upholstery`     | Seat and door trim    | 24-bit RGB                              | `#696970` |
| `cloth`          | Seat weave            | boolean                                 | `true`    |
| `seatPattern`    | Stitch pattern        | `check`, `plain`                        | `check`   |
| `bolsters`       | Seat bolsters (%)     | 0…100, step 1                           | `35`      |
| `pleats`         | Upholstery pleats     | 3…13, step 1                            | `7`       |
| `headrests`      | Front head restraints | boolean                                 | `true`    |
| `doorCards`      | Door panel            | `ribbed`, `plain`                       | `ribbed`  |
| `steeringSpokes` | Steering wheel        | `padded`, `two`, `sport`, `four`, `bar` | `padded`  |
| `dashboard`      | Dashboard vinyl       | 24-bit RGB                              | `#68676b` |
| `tripComputer`   | Trip display          | boolean                                 | `false`   |
| `ventShape`      | Dashboard outlets     | `slot`, `round`                         | `slot`    |
| `handbrake`      | Parking brake lever   | boolean                                 | `true`    |
| `radio`          | Analogue radio        | boolean                                 | `true`    |
| `floorMats`      | Rubber mats           | boolean                                 | `true`    |

### Engine and cargo

| Key             | Use                   | Range / choices              | Default   |
| --------------- | --------------------- | ---------------------------- | --------- |
| `strutBrace`    | Strut tower brace     | boolean                      | `false`   |
| `intake`        | Air cleaner           | `box`, `round`, `sport`      | `box`     |
| `engineCover`   | Cam cover             | `alloy`, `black`, `painted`  | `alloy`   |
| `batteryColour` | Battery lid           | 24-bit RGB                   | `#247597` |
| `bootLining`    | Cargo liner           | `carpet`, `bare`             | `carpet`  |
| `bootMat`       | Removable luggage mat | boolean                      | `false`   |
| `spareWheel`    | Spare wheel           | boolean                      | `true`    |
| `toolkit`       | Tool roll             | boolean                      | `false`   |
| `ignitionLeads` | Plug wires            | `rubber`, `grey`, `contrast` | `rubber`  |
| `spareCover`    | Wheel well cover      | boolean                      | `true`    |
| `parcelShelf`   | Parcel tray           | `plain`, `speakers`, `none`  | `plain`   |
| `defroster`     | Heated rear window    | boolean                      | `true`    |
| `wiper`         | Hatch wiper           | boolean                      | `true`    |

### Test drive

| Key            | Use                 | Range / choices      | Default |
| -------------- | ------------------- | -------------------- | ------- |
| `massKg`       | Running mass        | 850…1450 kg, step 5  | `985`   |
| `acceleration` | Drive acceleration  | 1.5…9 m/s², step 0.1 | `3.2`   |
| `braking`      | Brake deceleration  | 4…12 m/s², step 0.1  | `7.3`   |
| `maxSpeed`     | Forward speed limit | 26…62 m/s, step 1    | `45`    |
| `reverseSpeed` | Reverse speed limit | 4…17 m/s, step 1     | `9`     |
| `grip`         | Tyre grip           | 0.55…1.6, step 0.01  | `0.92`  |

### Representation

| Key    | Use               | Range / choices      | Default |
| ------ | ----------------- | -------------------- | ------- |
| `seed` | Registration seed | 1…99999, step 1      | `2114`  |
| `lod`  | Distance LOD      | `near`, `mid`, `far` | `near`  |

### Simulation

| Key            | Use          | Range / choices | Default |
| -------------- | ------------ | --------------- | ------- |
| `destructible` | Destructible | boolean         | `false` |

## Geometry and capture notes

LOD (Near / Medium / Far), geometry (Eco / Standard / High / Ultra) and material quality (Eco / Standard / HD / Ultra HD) are independent. Use Far or Medium for a fleet; use Near with High or Ultra for an occupied cockpit. The stock examples below are measured with the gallery geometry counter before interaction partitioning, fracture off. Meshes are material batches, not GPU draw counts. Buffer MiB are the counter's array sizes, not GPU residency or mobile frame time.

| Car  | LOD  | Geometry | Registered parts | Meshes | Triangles | Buffer MiB |
| ---- | ---- | -------- | ---------------: | -----: | --------: | ---------: |
| 2114 | near | eco      |              308 |     47 |    43,572 |       4.87 |
| 2114 | near | standard |              308 |     47 |    52,666 |       7.13 |
| 2114 | near | high     |              308 |     47 |    61,734 |       9.29 |
| 2114 | near | ultra    |              308 |     47 |    72,310 |      12.15 |
| 2114 | mid  | ultra    |              308 |     39 |    24,952 |       3.13 |
| 2114 | far  | ultra    |              308 |     31 |     8,416 |       0.86 |
| 2115 | near | eco      |              311 |     47 |    44,726 |       4.81 |
| 2115 | near | standard |              311 |     47 |    53,820 |       7.00 |
| 2115 | near | high     |              311 |     47 |    62,888 |       9.08 |
| 2115 | near | ultra    |              311 |     47 |    73,464 |      11.84 |
| 2115 | mid  | ultra    |              311 |     39 |    25,494 |       3.03 |
| 2115 | far  | ultra    |              311 |     32 |     8,550 |       0.87 |

Images: Babylon Models viewer, deck / matte floor, day light at 1, Near / Ultra geometry, HD materials, 1056 × 594. Eyes and targets below are XYZ metres; final angle is vertical FOV in radians. Activate only the listed control at 100%, after binding interactions.

| View      | Eye                | Target           |  FOV | Control |
| --------- | ------------------ | ---------------- | ---: | ------- |
| Front     | 3.98, 1.58, 5.3    | 0, .69, .09      | .455 | none    |
| Rear      | −4.19, 1.51, −5.56 | 0, .71, −.03     | .442 | none    |
| Open rear | 2.02, 1.72, −4.18  | 0, 1.05, −1.29   | .645 | trunk   |
| Cockpit   | .101, 1.151, −.185 | .055, .865, .684 | .864 | none    |
| Engine    | .25, 2.03, 2.865   | 0, .651, 1.391   | .575 | hood    |

Run `npx vitest run tests/integration/assets/russia-samara-ii.test.ts tests/integration/assets/drive-vaz.test.ts` for drawing stations, mechanism ownership, lamp circuits, custom limits, seats, damage, steering and road checks.
