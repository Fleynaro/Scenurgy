# VAZ-2110 / 2111 / 2112 · Десятое семейство

[Russia → Automobiles](../README.md) · [Gallery](gallery.ts) · [Provider](index.ts) · [Survey](survey.ts) · [Checks](../../../../tests/integration/assets/russia-vaz-2110.test.ts)

Open **Models → Russia → Automobiles → VAZ-2110 / 2111 / 2112**. Choose the silver car, then change **Rear body** with the rest of the settings untouched. The rear overhang, roof, quarter windows, boot aperture, load floor and moving sheet metal change together. Select a preset instead to reproduce all its trim and handling choices. **Drive** uses the edited card `russia/vaz-2110`; it is not an alias for a generic sedan.

The checked-in preview images predate the new sheet-metal geometry.
![Silver 2110 with the narrow intake and pressed steel rims](front.jpg)

The silver production preset and **2110 · индиго** use the same measured four-door shell. [Source and transformations](SOURCE.md). Body contours, lamp outlines, the rear aperture and rolled returns use real panel triangles. The stock configuration removes the tuning-specific high-contrast skirts, lowered stance and aero wheel covers. All equipment, the mechanical frame, doors and independent damage owners remain editable. No external model or texture is fetched at runtime.

## Measured construction

The common platform has a **2,492 mm wheelbase**, a front overhang of 829 mm and front/rear tracks of 1,400/1,370 mm. The body datum is 1,680 mm across, 1,875 mm with mirrors. The three elevations use the same camera. Nominal dimensions exclude accessories, cargo rails and tuning.

| Body           | Length × width × height, mm | Rear overhang, mm | Rear closure                                    |
| -------------- | --------------------------: | ----------------: | ----------------------------------------------- |
| 2110 sedan     |       4,265 × 1,680 × 1,420 |               944 | Deck lid; rear glass is fixed                   |
| 2111 wagon     |       4,285 × 1,680 × 1,460 |               964 | Long roof and near-vertical fifth door          |
| 2112 hatchback |       4,170 × 1,680 × 1,420 |               849 | Short roof, inclined glass and short rear apron |

![Three wheelbases aligned at one rendering scale: 2110, 2111 and 2112](profiles.jpg)

The supplied three-view drawing and photographs guide the silhouette, lamps, two-tone coupe, interior and service access. See the [three-body drawings](https://www.litres.ru/get_pdf_trial/3748415.pdf#page=5) and the [AvtoVAZ component album](https://ladaklub.com/manualy/obrazova101112/VAZ2110_2111_2112.pdf#page=3). The 1998 album also shows a 4,265 mm estate and 1,435 mm hatch. They are not averaged into this later set. Glass stations, detail relief and trim are visual estimates, not manufacturing dimensions.

`survey.ts` stores millimetres **aft of the nose**. At build time +Z points forward, +X left and +Y up, in metres. Changing length translates the shared axle and cowl datums about the new centre. Each side-door cut is solved on the curved belt line so that its glass, hinges, cards and hardware agree. A two-door conversion moves the B post 190 mm aft. A surveyed front roll, painted pillars and pressed steel vents are opt-in coachbuilder pins.

![2110 rear reflex panel and stationary outer lamps](rear.jpg)
![2111 fifth door and load shelf](estate.jpg)
![2112 inclined glass and wing mounted at its foot](hatchback.jpg)

## Inside and in motion

- The dashboard includes a hooded instrument binnacle, gauge ticks, centre vents, heater controls, clock, radio, pedals, glovebox and steering wheel. The wheel is live. Instruments and heater details are decorative, not a telemetry display or climate simulation.
- The transverse power unit shares service stock with Samara. The bonnet lifts away from a fixed engine, transaxle, battery, air cleaner, hoses and loom. The strut brace, ignition leads, cover, intake and battery cap are editable. No engine internals are simulated.
- The door controls move their own glass, interior panels and mirrors. On the 2110 the rolled lid, centre reflex panel, reversing lenses, lock, trim script and any fitted wing pivot below the fixed glass. On the 2111 and 2112 the rear glass, central reflector and reversing lamps rise with the hatch; the outer lamps, bumper, cargo and shelf stay attached to the frame. On the 2112 the optional wing rises with the hatch. The wiper is an installed fitting, not a separate sweep control.
- Driver plus three passenger anchors, steering, suspension, wheel rotation and two equal front traction shares feed the common **Drive** runtime. The handling values are tunable game parameters, not a measured vehicle dynamics model.
- **Models → Destructible** (off by default) adds shared material-aware fracture data. The fixed chassis, closure panels, lamps, bumpers and wheels also use the separate driving impact contract. The Drive checks cover an obstacle strike, steering, suspension, local damage and reset; they do not prove every tuning combination or collision.
- Near/Mid/Far select distance detail; Eco/Standard/High/Ultra geometry controls round stock at close range. The renderer owns the independent Eco/Standard/HD/Ultra HD material tier, including paint, filtered cloth and metal. Fine flutes, instrument marks, fittings and cargo details drop at lower budgets. These pictures are Babylon WebGL2, Near, Ultra geometry and HD materials. They are not measurements of mobile performance.

![Light-through-glass cockpit, two-spoke wheel and centre stack](cockpit.jpg)
![Open bonnet: transverse engine, intake, battery and strut towers](engine.jpg)

## Presets

![Twelve editable Gallery starting points](thumbnails.jpg)

Top row: 2110 silver, 2111 wagon, 2112 hatchback, 2110 16V trim. Middle row: a two-door coupe project, raised estate, lowered GT hatchback and taxi. Bottom row: the indigo conversion, early steel-wheel saloon, track saloon and winter hatch. The coupe is a custom two-door sedan, not a fourth surveyed body. All twelve are data assignments in [gallery.ts](gallery.ts).

Stripe width needs a striped livery. The chrome or black window perimeter replaces painted posts. Wheel vents and spokes use the selected wheel stock. Flared arches replace the plain rear return. Rear arch drop lowers the visible outboard sheet, not the suspension tunnel. Zero exposes the full opening. The rocker drop and valance drop are independent of suspension height. A matching valance follows the bumper, not the paint of the door. Plate pocket rounding shapes the moulding even when the plates themselves are removed. Vent size applies only to stamped steel. Shoulder crease zero removes the pressed highlight. Rear badges are decorative relief, not lettering from a texture. Lamp temperature applies to installed lamps, wing height to a fitted spoiler, and the roof-load setting adds equipment independently of the roof panel. A shelf can screen the spare and tools; disable it to inspect them. Seed changes serial detail, not the dimensional survey.

## Controls

The first preset supplies these defaults. Colours are opaque sRGB (six hex digits). Numeric steps are inclusive.

### Body and glass

| Key              | Meaning           | Initial  | Allowed                                                            |
| ---------------- | ----------------- | -------- | ------------------------------------------------------------------ |
| `bodyStyle`      | Rear body         | sedan    | sedan, wagon, hatchback                                            |
| `sideDoors`      | Side doors        | four     | four, two                                                          |
| `paint`          | Enamel            | #b3bfc7  | #000000 … #ffffff                                                  |
| `secondary`      | Contrast enamel   | #26272e  | #000000 … #ffffff                                                  |
| `finish`         | Finish            | metallic | metallic, gloss, satin, matte                                      |
| `weathering`     | Paint wear        | 0.06     | 0 … 1, step 0.01                                                   |
| `livery`         | Colour division   | solid    | solid, roof, lower, stripes, centre, track, rally, spear, blackout |
| `stripeWidth`    | Stripe width (%)  | 36       | 0 … 100, step 1                                                    |
| `contrastBonnet` | Contrast bonnet   | off      | off, on                                                            |
| `tint`           | Window tint (%)   | 22       | 10 … 85, step 1                                                    |
| `windowTrim`     | Glass surround    | body     | body, black, chrome                                                |
| `trim`           | Brightwork        | black    | black, chrome, smoke, contrast                                     |
| `roof`           | Roof panel        | solid    | solid, sunroof, panorama                                           |
| `roofGear`       | Roof load         | none     | none, rails, rack, box, lightbar                                   |
| `mirrors`        | Mirrors           | normal   | normal, sport, retro                                               |
| `handles`        | Door handles      | flush    | flush, pull, chrome, hidden                                        |
| `waistStrip`     | Belt protector    | rubber   | rubber, painted, none                                              |
| `sideSkirts`     | Rocker extensions | standard | standard, painted, carbon, contrast                                |
| `shoulderCrease` | Shoulder crease   | 0.58     | 0 … 1, step 0.01                                                   |
| `rearArchDrop`   | Rear arch drop    | 102      | 0 … 138 mm, step 2                                                 |
| `rockerDepth`    | Rocker drop       | 0        | 0 … 50 mm, step 2                                                  |
| `flares`         | Wheel lip         | plain    | plain, painted, rugged, bolted                                     |
| `mudFlaps`       | Mud guards        | off      | off, on                                                            |

### Fascia and aero

| Key              | Meaning                                    | Initial   | Allowed                             |
| ---------------- | ------------------------------------------ | --------- | ----------------------------------- |
| `headlamps`      | Front optics                               | block     | block, projector, twinRound         |
| `indicators`     | Front corners                              | clear     | clear, amber                        |
| `bonnetGrille`   | Upper grille                               | letterbox | letterbox, mesh, fins               |
| `grilleBars`     | Upper grille bars                          | 13        | 3 … 21, step 1                      |
| `bonnetBadge`    | Oval emblem                                | on        | off, on                             |
| `hoodDetail`     | Bonnet stamping                            | plain     | plain, vents, scoop, powerBulge     |
| `bumperTrim`     | Bumper finish                              | painted   | painted, black, contrast            |
| `apron`          | Lower valance                              | matching  | matching, painted, contrast, carbon |
| `apronDrop`      | Valance drop                               | 0         | 0 … 50 mm, step 2                   |
| `plateCove`      | Plate pocket rounding                      | 0.78      | 0 … 1, step 0.01                    |
| `intakeDividers` | Lower grille dividers                      | 1         | 0 … 6, step 1                       |
| `splitter`       | Chin spoiler                               | off       | off, on                             |
| `fogLights`      | Fog lamps                                  | off       | off, on                             |
| `powered`        | Headlights at start                        | off       | off, on                             |
| `temperature`    | Headlamp colour                            | daylight  | daylight, halogen, ice, amber       |
| `valveBadge`     | 16V script (4-door 2110 with rear badging) | off       | off, on                             |
| `towLoop`        | Front recovery eye (4-door 2110)           | off       | off, on                             |
| `bootBadges`     | Rear metal script                          | on        | off, on                             |
| `tailStrip`      | Rear reflector finish                      | ruby      | ruby, smoked, painted               |
| `spoiler`        | Rear wing                                  | none      | none, lip, wing, track              |
| `spoilerHeight`  | Wing height (%)                            | 41        | 0 … 100, step 1                     |
| `rearWiper`      | Backlight wiper                            | off       | off, on                             |
| `exhaust`        | Silencer outlets                           | single    | single, dual, centre, quad, none    |
| `plate`          | Number plates                              | on        | off, on                             |

### Wheels and stance

| Key            | Meaning               | Initial  | Allowed                                         |
| -------------- | --------------------- | -------- | ----------------------------------------------- |
| `ride`         | Suspension offset     | 0        | -45 … 35 mm, step 5                             |
| `offset`       | Track change per side | 0        | -15 … 15 mm, step 1                             |
| `tyreWidth`    | Section width         | 175      | 155 … 205 mm, step 5                            |
| `diameter`     | Overall tyre diameter | 580      | 560 … 605 mm, step 5                            |
| `tread`        | Tread                 | street   | street, slick, trail                            |
| `rimStyle`     | Wheel design          | steel    | steel, star, split, turbine, aero, mesh         |
| `rimInches`    | Rim size              | 14       | 13 … 17 in, step 1                              |
| `spokes`       | Vent / spoke count    | 7        | 4 … 9, step 1                                   |
| `ventSize`     | Stamped rim vent size | 0.82     | 0 … 1, step 0.01                                |
| `rimFinish`    | Rim finish            | alloy    | alloy, graphite, black, bronze, white, contrast |
| `brakes`       | Brake discs           | standard | standard, sport, ceramic                        |
| `caliperColor` | Calipers              | #656561  | #000000 … #ffffff                               |

### Driving compartment

| Key              | Meaning               | Initial | Allowed                 |
| ---------------- | --------------------- | ------- | ----------------------- |
| `upholstery`     | Seat fabric           | #747984 | #000000 … #ffffff       |
| `cloth`          | Textile weave         | on      | off, on                 |
| `seatPattern`    | Seat pattern          | plain   | plain, check            |
| `bolsters`       | Seat bolsters (%)     | 43      | 0 … 100, step 1         |
| `pleats`         | Upholstery pleats     | 7       | 3 … 13, step 1          |
| `headrests`      | Front head restraints | on      | off, on                 |
| `doorCards`      | Door panel            | ribbed  | ribbed, plain           |
| `handbrake`      | Handbrake lever       | on      | off, on                 |
| `floorMats`      | Floor mats            | on      | off, on                 |
| `steeringSpokes` | Steering wheel        | bar     | bar, sport, four        |
| `dashInlay`      | Instrument panel      | black   | black, silver, contrast |
| `gaugeLayout`    | Gauge faces           | dark    | dark, white             |
| `hvac`           | Centre stack          | rotary  | rotary, digital         |
| `centreClock`    | Analogue clock        | on      | off, on                 |
| `radio`          | Single DIN radio      | on      | off, on                 |

### Under bonnet and cargo

| Key             | Meaning           | Initial | Allowed                |
| --------------- | ----------------- | ------- | ---------------------- |
| `intake`        | Air cleaner       | box     | box, sport, round      |
| `engineCover`   | Valve cover       | alloy   | alloy, black, painted  |
| `ignitionLeads` | Ignition leads    | rubber  | rubber, grey, contrast |
| `batteryColour` | Battery cap       | #38558b | #000000 … #ffffff      |
| `strutBrace`    | Upper strut brace | off     | off, on                |
| `bootLining`    | Boot lining       | carpet  | carpet, bare           |
| `bootMat`       | Rubber cargo mat  | off     | off, on                |
| `spareWheel`    | Carry spare       | off     | off, on                |
| `toolkit`       | Tool roll         | off     | off, on                |
| `parcelShelf`   | Luggage screen    | on      | off, on                |

### Test drive

| Key            | Meaning            | Initial | Allowed                |
| -------------- | ------------------ | ------- | ---------------------- |
| `massKg`       | Running mass       | 1040    | 900 … 1550 kg, step 5  |
| `acceleration` | Drive acceleration | 3.4     | 1.5 … 9 m/s², step 0.1 |
| `braking`      | Brake deceleration | 7.6     | 4 … 12 m/s², step 0.1  |
| `maxSpeed`     | Top speed          | 46      | 26 … 66 m/s, step 1    |
| `reverseSpeed` | Reverse limit      | 10      | 4 … 17 m/s, step 1     |
| `grip`         | Road grip          | 0.94    | 0.55 … 1.6, step 0.01  |

### Representation

| Key    | Meaning           | Initial | Allowed           |
| ------ | ----------------- | ------- | ----------------- |
| `seed` | Registration seed | 2110    | 1 … 99999, step 1 |
| `lod`  | Distance LOD      | near    | near, mid, far    |

## Verification

```sh
npx vitest run --maxWorkers=1 --minWorkers=1 tests/integration/assets/russia-vaz tests/integration/assets/russia-samara.test.ts tests/integration/assets/drive-vaz.test.ts
```

The family suite checks all twelve presets at three distances, real plate ends, mirror extents, axle tracks, four contact stations, ownership of hinged hardware, free combinations, independent material circuits and opt-in fracture creation. Drive integration uses the first preset for the actual Havok collision check; the three stock rear structures also build with all four crew positions.
