# VAZ-2105 / ВАЗ-2105 «Жигули»

[Russia → Automobiles](../README.md) · [Gallery](gallery.ts) · [Provider](index.ts) · [Tests](../../../../tests/integration/assets/russia-vaz.test.ts)

Choose **Models → Russia → Automobiles → VAZ-2105**. Start with **Ruby** for a
cognac vinyl interior, **Ochre** for the earlier two-spoke wheel, **Club** for
a lowered black/orange car, **Birch** for a roof basket, **Polar** for a rally
build with auxiliary lights or **Graphite** for a touring build. Every setting
can be changed independently after selecting an example.

![Factory ruby car in the shared Babylon road studio](front.jpg)
![Left-hand driver compartment with both left doors open](saloon.jpg)
![Front-hinged bonnet opened with the Gallery control](engine.jpg)
![Boot open with spare and strapped tank](boot.jpg)

## Hardpoints and stock

The [factory drawing, Fig. 50](https://expertvaz.ru/wp-content/uploads/lib/VAZ_2105.pdf#page=61)
sets the nominal envelope (4.145 × 1.620 × 1.446 m), 2.424 m wheelbase and
0.664 m front overhang. Trim, mirrors and roof equipment can project outside
the body. The four-door shell uses its own axle, pillar, sill, windscreen,
roof and boot coordinates in [assembly](assembly.ts), not a scaled modern car.
Positive X is the driver's side and positive Z is forward. The ground is Y=0.
This is a procedural visual model, not dimensional CAD or certified handling data.

- [Bodywork](bodywork.ts) and [fascia](fascia.ts): stamped beads and bright handles on the four doors, pillar vents, chrome over black bumper end caps, rectangular light clusters, amber ends, slatted grille, sail badge and separate registration plates.
- [Seats](saloon.ts) and [dashboard](dashboard.ts): rear bench and separate front seats; four Drive ports including the driver. The steering rim, spokes and pad follow the hand-contact axis. The analogue dials, gear lever, heater controls, door winders and pedal pads are modelled fittings, not individual live instruments.
- [Compartments](service.ts): the bonnet opens at the front edge and the boot at the rear window. The trunk contains a strapped tank and optional upright spare. The valve cover, intake, battery, coolant lines and ignition wiring stay on the car, not the moving lid.
- **Interactions**: four doors, bonnet, trunk, steering and rolling wheels, four suspension strokes and separate emission circuits. Use **Test drive** for the live steering, suspension and collision response. Models' optional damage adds a fracture recipe; the ordinary preview does not pay for fragments.
- **Quality**: distance Near / Mid / Far selects which parts exist. Geometry Eco / Standard / High / Ultra refines wheels, controls, seat contours and mechanical fittings at the selected distance. Far uses a single reduced schedule. The common material tier separately controls enamel, glass, rubber, metal, vinyl and cloth shading.

## Controls

The [parameter schema](parameters.ts) supplies ranges, units, defaults and validation.
The 60 construction pins are grouped below. The gallery adds registration seed,
distance LOD and opt-in destruction. Changing the seed only changes the serial.

### Paint and glass

| Parameter | Meaning | Default | Accepted values (step) |
|---|---|---|---|
| `paint` | Body paint | #b82118 | RGB8 |
| `secondary` | Contrast paint | #e77724 | RGB8 |
| `finish` | Paint finish | gloss | gloss, satin, metallic, matte |
| `livery` | Roof and stripes | solid | solid, roof, lower, stripes, centre, track, rally, spear, blackout |
| `stripeWidth` | Stripe width (%) | 44 | 0…100 (1) |
| `contrastBonnet` | Contrasting bonnet | false | true, false |
| `trim` | Brightwork | chrome | chrome, black, smoke, contrast |
| `weathering` | Enamel wear | 0.09 | 0…1 (0.01) |
| `tint` | Glass tint (%) | 21 | 10…85 (1) |
| `windowTrim` | Window surround | chrome | chrome, black, body |
| `mirrorPair` | Passenger mirror | true | true, false |
| `mirrors` | Mirror housing | factory | factory, sport, retro |

### Body fittings

| Parameter | Meaning | Default | Accepted values (step) |
|---|---|---|---|
| `roofGear` | Roof equipment | none | none, rails, rack, box, lightbar |
| `sideSkirts` | Sills | standard | standard, painted, carbon |
| `flares` | Arch mouldings | painted | painted, plain, bolted, rugged |
| `hoodDetail` | Bonnet pressing | plain | plain, vents, scoop, powerBulge |
| `spoiler` | Boot spoiler | none | none, lip, wing, track |
| `spoilerHeight` | Spoiler rise (%) | 35 | 0…100 (1) |
| `grilleRows` | Grille slats | 7 | 4…13 (1) |
| `bumperTrim` | Bumper faces | aluminium | aluminium, black, painted |
| `mudFlaps` | Rear mud flaps | true | true, false |
| `splitter` | Chin spoiler | false | true, false |
| `exhaust` | Exhaust | single | single, twin, dual |
| `plate` | Registration plates | true | true, false |
| `fogLights` | Auxiliary fog lights | false | true, false |
| `powered` | Start with lights on | false | true, false |
| `temperature` | Headlamp colour | halogen | halogen, daylight, ice, amber |

### Wheels and stance

| Parameter | Meaning | Default | Accepted values (step) |
|---|---|---|---|
| `ride` | Suspension offset | 0 | -55…40 mm (5) |
| `track` | Wheel offset (%) | 76 | 45…100 (1) |
| `tyreWidth` | Tyre width | 165 | 155…215 mm (5) |
| `diameter` | Tyre diameter | 590 | 565…615 mm (5) |
| `tread` | Tyre pattern | street | street, slick, trail |
| `rimStyle` | Wheel design | steel | steel, star, split, turbine, aero, mesh |
| `spokes` | Spokes or slots | 8 | 4…9 (1) |
| `rimFinish` | Wheel finish | alloy | alloy, graphite, black, bronze, white, contrast |
| `rimInches` | Rim diameter | 13 | 13…17 in (1) |
| `brakes` | Brake discs | standard | standard, sport, ceramic |
| `caliperColor` | Calipers | #605d57 | RGB8 |

### Cockpit and seats

| Parameter | Meaning | Default | Accepted values (step) |
|---|---|---|---|
| `upholstery` | Seat and door vinyl | #99553a | RGB8 |
| `cloth` | Woven upholstery | false | true, false |
| `bolsters` | Seat bolsters (%) | 35 | 0…100 (1) |
| `pleats` | Upholstery pleats | 7 | 3…13 (1) |
| `headrests` | Front head restraints | true | true, false |
| `steeringSpokes` | Steering wheel | four | four, two, sport |
| `handbrake` | Parking brake lever | true | true, false |
| `radio` | Analogue radio | true | true, false |
| `centreClock` | Auxiliary instrument | true | true, false |
| `floorMats` | Rubber mats | true | true, false |

### Engine and luggage

| Parameter | Meaning | Default | Accepted values (step) |
|---|---|---|---|
| `intake` | Air cleaner | round | round, sport, box |
| `engineCover` | Cam cover | alloy | alloy, black, painted |
| `batteryColour` | Battery lid | #247597 | RGB8 |
| `bootMat` | Carpeted luggage floor | false | true, false |
| `spareWheel` | Spare in left recess | true | true, false |
| `toolkit` | Tool roll | false | true, false |

### Test drive

| Parameter | Meaning | Default | Accepted values (step) |
|---|---|---|---|
| `massKg` | Running mass | 995 | 850…1450 kg (5) |
| `acceleration` | Drive acceleration | 2.6 | 1.5…9 m/s² (0.1) |
| `braking` | Brake deceleration | 7.3 | 4…12 m/s² (0.1) |
| `maxSpeed` | Forward speed limit | 40 | 26…62 m/s (1) |
| `reverseSpeed` | Reverse speed limit | 9 | 4…17 m/s (1) |
| `grip` | Tyre grip | 0.92 | 0.55…1.6 (0.01) |

A chosen livery determines whether the secondary paint and stripe width are
visible. Spoiler rise only applies to raised wings, spare equipment belongs to
the luggage well, and an omitted passenger mirror leaves the driver mirror
intact. Larger rims keep the selected tyre diameter; wider tyres move the
contact centre inward at a given offset. The shared swept-well calculation
limits lock to safe clearance. Ride offset moves the shell and seating, not
the road. Drive settings change simulation parameters, not model dimensions.

### Representation and measurements

The registration seed accepts integers 1…99999 (Ruby: 2105). The default is
Near with fracture disabled. Controls, inspection/damage and **Test drive**
are Gallery/Games integrations, not a claim of automatic World traffic.
The provider bounds Near / Mid / Far at 89,000 / 30,000 / 12,000 triangles.
Its maximum geometry allowance is 84 bytes per triangle, from three separate
position/normal vertices and three 32-bit indices. Actual painted groups use
shared quad corners and 16-bit indices where possible.

All four pictures: Ruby, seed 2105, Near, Geometry Ultra, material HD, shared
studio light at intensity 1 with context enabled. Babylon / Chromium 134
SwiftShader at 1024 × 576. To reproduce, open the card as above. Keep all
doors closed for the body; set **Interact → Hood** to 100% for the engine.
Set both front and rear left doors to 100% for the cabin, or open only the
trunk for the luggage photograph. The camera tuple is eye XYZ, target XYZ (metres), then vertical FOV (radians):

- Front: `[-4.14, 1.931, 5.626, 0, 0.72, 0.19, 0.489]`.
- Engine: `[1.311, 2.268, 1.172, 0, 0.702, 1.497, 0.642]`.
- Cabin: `[1.763, 1.153, -0.045, -0.153, 0.722, 0.159, 0.779]`.
- Boot: `[0.965, 2.02, -2.869, 0, 0.73, -1.7, 0.541]`.

This configuration produced 56,000 triangles, 120,766 vertices and 3,234,384
geometry bytes before the viewer split by motion domain. Texture residency,
complete GPU frame cost and mobile throughput were not measured.

Run the focused provider fixtures with
`npx vitest run tests/integration/assets/russia-vaz.test.ts`.
