# VAZ-2108 · «Спутник» / Samara

[Automobiles](../README.md) · [Body survey](assembly.ts) · [Gallery](gallery.ts) · [Settings](parameters.ts) · [Tests](../../../../tests/integration/assets/russia-samara.test.ts)

Choose **Models → Russia → Automobiles → VAZ-2108**, then **Test drive**, or choose **VAZ-2108 · Самара** in the driving game. This is its own three-door hatchback builder, not a version of the saloon or estate. Its two long side doors open independently. The rear quarter lights stay fixed. The tailgate carries the backlight, heater traces and wiper, but **not** the number plate, bumper or rear lamps.

![Stock short-wing Samara in the Babylon gallery](front.jpg)

![Left profile, rising waist, black centre post and a single side door](side.jpg)

![High-sill hatch and fixed rear light clusters](rear.jpg)

## Dimensions and construction

- The supplied four-view drawing, also in the [VAZ-2108/2109 manual, p. 9](https://expertvaz.ru/wp-content/uploads/lib/VAZ-2108-2109.pdf#page=9), sets the stock hardpoints. Body width is **1,650 mm without mirrors**. Bumper-to-bumper length is **4,006 mm** (785 mm front overhang, 2,460 mm wheelbase, 761 mm rear overhang). Stock height is **1,402 mm** before accessories. Track is **1,400 / 1,370 mm** front/rear.
- Origin: ground under the bumper midpoint, +Z forwards, +X to the driver's left. Axle stations are +1.218 m and −1.242 m. The front and rear tracks, tyre diameter and stance feed the wheel meshes, IK and suspension. To keep the tyres within the front wings and clear of the narrower rear footwell, effective offset in mm is clamped to `[tyreWidth / 2 − 95, 120 − tyreWidth / 2]`. At 215 mm both limits meet, so the offset slider cannot move that tyre further.
- The reference photographs informed the wedge, separate amber corners, short nose, dark wraparound bumpers, quarter glass, heater controls and analogue binnacle. These are procedural surfaces, not a scan. The interior reuses the Russian wheel, gauges, door trim and seat components; their placement follows this roof, belt and seating survey. The low dash has independent dial, steering, vent, upholstery and trim choices. The gauges, wiper, defroster, winders, radio and pedals are visible fittings, not telemetry or independently operated controls.
- [FWD engine bay](../transverse.ts): a transverse four with adjacent gearbox, distributor and ignition leads, timing cover, brake servo, cooling and washer reservoirs, relay box, battery, alternator, radiator and hoses. See the [engine compartment layout](https://carmanuals.ru/vaz/vaz-2108/opisanie-avtomobilya/podkapotnoe-prostranstvo). The well uses an inset shelf above the tyre envelopes. A round, box or sport intake, accessory brace and cam cover are independent choices. These are visual parts, not a running powertrain simulation.
- [Luggage compartment](hatch.ts): the tray, shelf, arch covers and spare well remain on the body. The two side jambs and high loading sill bound the clear opening. For a view of the spare wheel choose **Workshop**, or turn off `spareCover` and set `parcelShelf` to `none`. A mat fits only on the cover. The tool roll and spare are optional even when hidden.

![Independent bonnet, left door and rear hatch at full travel](both.jpg)

![Analogue instrument binnacle and heater console](cockpit.jpg)

![Stock transverse engine under the open bonnet](engine.jpg)

![Workshop: exposed spare wheel, tool roll and recessed cargo floor](boot.jpg)

These are **Babylon WebGL2** captures of the Models asset on its shared display deck, Near LOD, Ultra geometry, HD materials. The open views use the same live hinges as Models.

## After generation

- `leftFrontDoor`, `rightFrontDoor`, `hood` and `trunk` accept independent continuous travel from 0 to 1. The rear hinge rotates through 1.34 rad at the roof. The two rear seat positions do not create imaginary rear doors. The driver enters on the left. The simulation exposes one driver and up to three passenger seats; this is not a five-person homologation model.
- Steering operates the rack, wheel and hand targets. Rolling hubs and individual suspension strokes follow the wheel contract. Each front tyre receives half the propulsion demand; rear propulsion is zero. Braking and grip remain available at all wheels. Available force still depends on road contact, suspension load and wear. A rig without explicit drive shares retains the previous equal allocation. This is a contact-force model, not a gearbox or differential solver.
- Runtime lamps have separate headlight, left/right signal, rear, reverse and instrument circuits; the fog circuit requires fitted fog lamps. `powered` selects their initial state. Brightness is not painted onto the surrounding shell.
- In **Test drive** collision damage uses the common deformation and handling model: damaged local panels, hinges/latches, wheel response, lamp and bumper damage; reset restores the car. This differs from Models' optional fracture mode, where glass and sheet metal have different responses. Normal previews do not precompute fracture fragments.
- Distance LOD changes mesh budgets, not dimensions. Near retains the punched pressed-steel dish, wiring, double seals and instruments. Mid simplifies, Far substitutes a cheaper slotted stamping and drops small fittings. Vehicle geometry quality (Eco, Standard, High, Ultra) changes the sampling of curved details independently of the material tier (Eco, Standard, HD, Ultra HD). The stock Ultra/Near gallery mesh has 64,110 triangles; tuned builds vary. No performance claim is made for a particular device.

## Presets

![Six editable examples, row major](thumbnails.jpg)

Each preset writes a complete set of the following fields; no preset name is consulted by the builder. Below, only values that differ from the stock **Sputnik** assignment are listed.

1. **Sputnik · короткое крыло**. White steel hatch, early moulded nose, period wheel, low console and four slotted steel wheels.
2. **Cherry · вишнёвая**. Cherry paint, dark shoulder mouldings, twin-spoke steering and contrasting wire looms. `paint=#861d2a`, `stripe=black`, `mudFlaps=false`, `steeringSpokes=two`, `ignitionLeads=contrast`, `seed=1988`.
3. **Workshop · сервис**. Silver with the shelf and removable load floor out, tool roll, square intake and twin exhaust. `paint=#c2c6c7`, `finish=metallic`, `nose=flush`, `exhaust=twin`, `intake=box`, `toolkit=true`, `parcelShelf=none`, `spareCover=false`, `seed=21083`.
4. **Graphite · город**. Lowered wide wheels, smoked trim, removable speaker shelf and low lip. `paint=#3f4345`, `finish=metallic`, `tint=56`, `bumper=painted`, `nose=colour`, `ribs=5`, `roof=sunroof`, `spoiler=lip`, `ride=-35`, `offset=12`, `tyreWidth=195`, `diameter=580`, `rimStyle=mesh`, `rimInches=15`, `engineCover=black`, `parcelShelf=speakers`, `seed=1994`.
5. **Taiga · дачная**. Weekend luggage rack, warm upholstery, carpet mat and fog lamps. `paint=#416654`, `weathering=0.45`, `roofGear=rack`, `fogLights=true`, `ride=20`, `tread=trail`, `upholstery=#815d46`, `bootMat=true`, `seed=1991`.
6. **Sprint · клубная**. Light front-drive sprint car with contrast striping, bucket bolsters, strut bar and sport induction. `paint=#f2eee1`, `secondary=#a52425`, `livery=rally`, `spoiler=wing`, `splitter=true`, `ride=-20`, `offset=5`, `tyreWidth=195`, `rimStyle=star`, `rimFinish=white`, `rimInches=15`, `bolsters=80`, `steeringSpokes=sport`, `gaugeLayout=five`, `strutBrace=true`, `intake=sport`, `ignitionLeads=contrast`, `acceleration=5`, `braking=9`, `maxSpeed=48`, `grip=1.1`, `seed=2001`.

## Editable controls

The [provider](index.ts) accepts 78 builder pins. Models adds a repeatable registration seed and distance LOD, for **80 fields** before the shared viewer controls. RGB fields use unsigned 24-bit sRGB integers. A colour, trim, lamp or design option affects only its installed surfaces. For example, spoke count selects the steel vent count or cast blade count; spoiler height requires a spoiler, stripe width requires a patterned livery, and badge, passenger mirror, rear wiper and defroster can be omitted independently.

### Paint and glass

| Key | Meaning | Default | Values / range |
| --- | --- | --- | --- |
| `paint` | Body paint | #e6e5dd | #000000–#ffffff |
| `secondary` | Contrast paint | #e77724 | #000000–#ffffff |
| `finish` | Paint finish | gloss | `gloss`, `satin`, `metallic`, `matte` |
| `livery` | Roof and stripes | solid | `solid`, `roof`, `lower`, `stripes`, `centre`, `track`, `rally`, `spear`, `blackout` |
| `stripeWidth` | Stripe width (%) | 44 | 0–100, step 1 |
| `contrastBonnet` | Contrasting bonnet | false | false / true |
| `trim` | Brightwork | black | `chrome`, `black`, `smoke`, `contrast` |
| `weathering` | Enamel wear | 0.09 | 0–1, step 0.01 |
| `tint` | Glass tint (%) | 21 | 10–85, step 1 |
| `windowTrim` | Window surround | black | `chrome`, `black`, `body` |
| `doorBrightwork` | Chrome pull handles | false | false / true |
| `mirrorPair` | Passenger mirror | true | false / true |
| `mirrors` | Mirror housing | factory | `factory`, `sport`, `retro` |

### Body fittings

| Key | Meaning | Default | Values / range |
| --- | --- | --- | --- |
| `bumper` | Bumper material | black | `black`, `graphite`, `painted` |
| `stripe` | Shoulder moulding | none | `none`, `black`, `body`, `accent` |
| `nose` | Nose treatment | short | `short`, `flush`, `colour` |
| `ribs` | Grille ribs | 3 | 2–7, step 1 |
| `grilleBadge` | Bonnet medallion | true | false / true |
| `defroster` | Heated rear window | true | false / true |
| `wiper` | Rear wiper | true | false / true |
| `roof` | Roof aperture | solid | `solid`, `sunroof`, `panorama` |
| `roofGear` | Roof equipment | none | `none`, `rails`, `rack`, `box`, `lightbar` |
| `sideSkirts` | Sills | standard | `standard`, `painted`, `carbon` |
| `flares` | Arch mouldings | painted | `painted`, `plain`, `bolted`, `rugged` |
| `hoodDetail` | Bonnet pressing | plain | `plain`, `vents`, `scoop`, `powerBulge` |
| `spoiler` | Boot spoiler | none | `none`, `lip`, `wing`, `track` |
| `spoilerHeight` | Spoiler rise (%) | 35 | 0–100, step 1 |
| `mudFlaps` | Rear mud flaps | true | false / true |
| `splitter` | Chin spoiler | false | false / true |
| `exhaust` | Exhaust | single | `single`, `twin`, `dual` |
| `plate` | Registration plates | true | false / true |
| `fogLights` | Auxiliary fog lights | false | false / true |
| `powered` | Start with lights on | false | false / true |
| `temperature` | Headlamp colour | halogen | `halogen`, `daylight`, `ice`, `amber` |

### Wheels and stance

| Key | Meaning | Default | Values / range |
| --- | --- | --- | --- |
| `ride` | Suspension offset | 0 | -55–40 mm, step 5 |
| `offset` | Wheel offset | 0 | -25–18 mm, step 1 |
| `tyreWidth` | Tyre width | 165 | 155–215 mm, step 5 |
| `diameter` | Tyre diameter | 575 | 555–605 mm, step 5 |
| `tread` | Tyre pattern | street | `street`, `slick`, `trail` |
| `rimStyle` | Wheel design | steel | `steel`, `star`, `split`, `turbine`, `aero`, `mesh` |
| `spokes` | Spokes or slots | 8 | 4–9, step 1 |
| `rimFinish` | Wheel finish | alloy | `alloy`, `graphite`, `black`, `bronze`, `white`, `contrast` |
| `rimInches` | Rim diameter | 13 | 13–17 in, step 1 |
| `brakes` | Brake discs | standard | `standard`, `sport`, `ceramic` |
| `caliperColor` | Calipers | #605d57 | #000000–#ffffff |

### Cockpit and seats

| Key | Meaning | Default | Values / range |
| --- | --- | --- | --- |
| `upholstery` | Seat and door vinyl | #727779 | #000000–#ffffff |
| `seatPattern` | Seat weave | check | `check`, `plain` |
| `cloth` | Woven upholstery | true | false / true |
| `bolsters` | Seat bolsters (%) | 35 | 0–100, step 1 |
| `pleats` | Upholstery pleats | 7 | 3–13, step 1 |
| `headrests` | Front head restraints | true | false / true |
| `steeringSpokes` | Steering wheel | padded | `padded`, `bar`, `two`, `sport`, `four` |
| `dashInlay` | Instrument surround | black | `black`, `walnut` |
| `gaugeLayout` | Dial pack | rectangular | `rectangular`, `paired`, `five` |
| `doorCards` | Door card stitching | ribbed | `ribbed`, `plain` |
| `ventShape` | Dashboard outlets | slot | `slot`, `round` |
| `handbrake` | Parking brake lever | true | false / true |
| `radio` | Analogue radio | true | false / true |
| `centreClock` | Auxiliary instrument | true | false / true |
| `floorMats` | Rubber mats | true | false / true |
| `rearArmrests` | Rear quarter armrests | true | false / true |

### Engine and boot

| Key | Meaning | Default | Values / range |
| --- | --- | --- | --- |
| `strutBrace` | Strut tower brace | false | false / true |
| `intake` | Air cleaner | round | `round`, `sport`, `box` |
| `engineCover` | Cam cover | alloy | `alloy`, `black`, `painted` |
| `batteryColour` | Battery lid | #247597 | #000000–#ffffff |
| `bootLining` | Luggage compartment lining | carpet | `carpet`, `bare` |
| `bootMat` | Removable luggage mat | false | false / true |
| `spareWheel` | Spare wheel | true | false / true |
| `toolkit` | Tool roll | false | false / true |
| `parcelShelf` | Hatch shelf | plain | `plain`, `none`, `speakers` |
| `spareCover` | Removable wheel-well floor | true | false / true |
| `ignitionLeads` | Ignition wires | rubber | `rubber`, `grey`, `contrast` |

### Test drive

| Key | Meaning | Default | Values / range |
| --- | --- | --- | --- |
| `massKg` | Running mass | 915 | 850–1450 kg, step 5 |
| `acceleration` | Drive acceleration | 3 | 1.5–9 m/s², step 0.1 |
| `braking` | Brake deceleration | 7.3 | 4–12 m/s², step 0.1 |
| `maxSpeed` | Forward speed limit | 41 | 26–62 m/s, step 1 |
| `reverseSpeed` | Reverse speed limit | 9 | 4–17 m/s, step 1 |
| `grip` | Tyre grip | 0.92 | 0.55–1.6, step 0.01 |

### Representation

| Key | Meaning | Default | Values / range |
| --- | --- | --- | --- |
| `seed` | Registration seed | 2108 | 1–99999, step 1 |
| `lod` | Distance LOD | near | `near`, `mid`, `far` |
