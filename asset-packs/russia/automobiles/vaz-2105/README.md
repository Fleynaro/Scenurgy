# VAZ-2104 / 2105 / 2106 / 2107 · «Жигули»

[Russia → Automobiles](../README.md) · [Gallery](gallery.ts) · [Provider](index.ts) · [Tests](../../../../tests/integration/assets/russia-vaz.test.ts)

Choose **Models → Russia → Automobiles → VAZ-2104 / 2105 / 2106 / 2107**. Start with **Ruby** for a
cognac vinyl interior, **Ochre** for the earlier two-spoke wheel, **Club** for
a lowered black/orange car, **Birch** for a roof basket, **Polar** for a rally
build with auxiliary lights or **Graphite** for a touring build. Every setting
can be edited after selecting an example. The original card ID remains
`russia/vaz-2105`; no preset number or name is passed to the builder.

These additional presets use the owner's exterior, cockpit and luggage
photographs as shape references, not as textures:

- **VAZ-2106 · шампань / баклажан**: twin round optics on each side, upper-beam and road circuits, freestanding amber indicators, a rolled metal bumper, bright side and quarter-window strips, a five-dial binnacle, walnut inlay and round vents. The champagne example adds a roof basket, wheel covers and vertical bumper guards. The plum example has an uncluttered roof and exposed steel rims. Both use a lined trunk.
- **VAZ-2107 · белая**: the central grille rises into a raised bonnet pressing, independent of lamp shape. A thin bright rail caps the dark bumpers. The rear lamps have two rows with amber and white on the bottom. The padded wheel, rectangular [instrument pack](rectangular-cluster.ts), checked cloth and pleated [door cards](ribbed-card.ts) are separate pins.
- **VAZ-2104 · универсал**: a [long-roof estate](wagon.ts) with a high-hinged backlight, rear wiper, handle and number plate on its liftgate. The vertical lamp banks stay on the jambs. The luggage space reaches the rear seat; the spare and tank are stowed below. Selecting the wagon shell reserves the outer jambs for upright lights, regardless of the saloon lamp choice.

Use `headlamps`, `grilleRows`, `grilleUprights`, `grilleFinish`, `grilleFrame`,
`grilleRise`, `tailLenses` and `bumperSection` to mix the nose, tail and bumper
stocks. On the flat face, the optional bright frame surrounds the entire
assembly. On the raised face, only the deeper centre receives the frame.
The [bonnet crown](crowned-trim.ts) stays on the moving steel panel above
the hinge; the lower return remains with the grille. Door mouldings and
window dividers travel with their respective doors, and each wheel cover
inherits its own hub's steer, roll and suspension motion.

### VAZ-2105

The front chin and rear apron roll inward below the bumpers. Behind
each rear wheel, the quarter panel runs level to the curved return. The
boot pan steps up at the arch, with the mud flaps and exhaust attached
to that higher shelf. The [rectangular rear lamps](pressed-trim.ts)
and registration plate sit in a common recess. This treatment follows
the selected shell and lamp stock, not a preset ID. The optional splitter
retains its low mounting sheet, and the estate keeps its own tailgate.

![Factory ruby car in the shared Babylon road studio](front.jpg)
![Left rear view showing the turned apron, bumper returns and exhaust](2105-rear.jpg)
![Right rear view of the Ochre saloon](2105-ochre.jpg)
![Left-hand driver compartment with both left doors open](saloon.jpg)
![Front-hinged bonnet opened with the Gallery control](engine.jpg)
![Boot open with spare and strapped tank](boot.jpg)

### VAZ-2106

![Four recessed lamps and the roof basket](2106-front.jpg)
![Inset rear clusters](2106-rear.jpg)
![Walnut veneer with five dials and clock](2106-cockpit.jpg)
![Carpet option with unequal wheel arch covers](2106-boot.jpg)

### VAZ-2107

![Raised grille and rubber bumper rail](2107-front.jpg)
![Two-tier rear lenses](2107-rear.jpg)
![Checked seats and padded wheel](2107-interior.jpg)
![Black rectangular instrument pack](2107-cockpit.jpg)

### VAZ-2104

The rear apron and backlight have distinct rakes. The lamp towers follow the apron, while the glass and plate move with the hatch.

![Side elevation showing the two rear rake angles](2104-profile.jpg)

![Closed estate with upright lamps](2104-rear.jpg)
![Raised liftgate with the same lamp jambs and bumper](2104-hatch.jpg)
![Load floor behind the rear seats](2104-cargo.jpg)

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

### Service access

The [engine fittings](engine-fittings.ts) add an alternator and accessory belt,
brake servo and hydraulic lines, ignition coil, hoses, clamps, washer
reservoir and battery cables. The optional `strutBrace` takes its colour
from `secondary`; try the Club setup. High/Ultra geometry adds fine fixings;
Mid simplifies the components and Far keeps the major service shapes only.
These are static fittings inside the operating compartment.

On a saloon, `bootLining=bare` exposes the tank and optional spare.
`bootLining=carpet` uses the [charcoal felt set](cargo-trim.ts): the original
well walls, a panelled floor with its access seams, asymmetric rolled
arch covers and a matching inner lid pad. Only the pad and latch travel
with the boot. Hidden service fittings are not generated inside the covers.
`spareWheel` controls the size of the left recess on this setup. The separate
`bootMat` switch adds a removable floor insert; it does not change the sides.

## Controls

The [parameter schema](parameters.ts) supplies ranges, units, defaults and validation.
The 81 construction pins are grouped below. The gallery adds registration seed,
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
| `doorBrightwork` | Chrome pull handles | false | true, false |
| `waistStrip` | Waist moulding | pressed | pressed, polished, black |
| `quarterBars` | Front and rear vent-light bars | false | true, false |
| `mirrorPair` | Passenger mirror | true | true, false |
| `mirrors` | Mirror housing | factory | factory, sport, retro |

### Body fittings

| Parameter | Meaning | Default | Accepted values (step) |
|---|---|---|---|
| `bodyStyle` | Body style | sedan | sedan, wagon |
| `roofGear` | Roof equipment | none | none, rails, rack, box, lightbar |
| `sideSkirts` | Sills | standard | standard, painted, carbon |
| `flares` | Arch mouldings | painted | painted, plain, bolted, rugged |
| `hoodDetail` | Bonnet pressing | plain | plain, vents, scoop, powerBulge |
| `spoiler` | Boot spoiler | none | none, lip, wing, track |
| `spoilerHeight` | Spoiler rise (%) | 35 | 0…100 (1) |
| `headlamps` | Optical unit | rectangle | rectangle, twinRound |
| `grilleRise` | Bonnet and grille crown | 0 | 0…64 mm (2) |
| `grilleFinish` | Grille slat material | black | black, bright |
| `grilleUprights` | Grille vertical bars | 9 | 3…23 (1) |
| `grilleFrame` | Polished grille perimeter | false | true, false |
| `tailLenses` | Tail lenses | blocks | blocks, inset, stacked, vertical |
| `bumperSection` | Bumper profile | box | box, rolled, rubStrip |
| `bumperGuards` | Bumper overriders | false | true, false |
| `cowlVents` | Cowl air intakes | false | true, false |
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
| `capSize` | Wheel centre cover (%) | 0 | 0…85 (1) |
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
| `seatPattern` | Seat weave | plain | plain, check |
| `cloth` | Woven upholstery | false | true, false |
| `bolsters` | Seat bolsters (%) | 35 | 0…100 (1) |
| `pleats` | Upholstery pleats | 7 | 3…13 (1) |
| `headrests` | Front head restraints | true | true, false |
| `steeringSpokes` | Steering wheel | four | four, two, sport, bar, padded |
| `dashInlay` | Instrument surround | black | black, walnut |
| `gaugeLayout` | Dial pack | paired | paired, five, rectangular |
| `doorCards` | Door card stitching | plain | plain, ribbed |
| `ventShape` | Dashboard outlets | slot | slot, round |
| `handbrake` | Parking brake lever | true | true, false |
| `radio` | Analogue radio | true | true, false |
| `centreClock` | Auxiliary instrument | true | true, false |
| `floorMats` | Rubber mats | true | true, false |

### Engine and luggage

| Parameter | Meaning | Default | Accepted values (step) |
|---|---|---|---|
| `strutBrace` | Strut tower brace | false | true, false |
| `intake` | Air cleaner | round | round, sport, box |
| `engineCover` | Cam cover | alloy | alloy, black, painted |
| `batteryColour` | Battery lid | #247597 | RGB8 |
| `bootLining` | Luggage compartment lining | bare | bare, carpet |
| `bootMat` | Removable luggage mat | false | true, false |
| `spareWheel` | Spare wheel | true | true, false |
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

VAZ-2105 front, cabin and bare boot: Ruby, seed 2105, Near, Geometry Ultra, material HD, shared
studio light at intensity 1 with context enabled. Babylon / Chromium 134
SwiftShader (original cabin frame at 1024 × 576). To reproduce, open the card as above. Keep all
doors closed for the body. For the new engine view use a black cam cover,
`strutBrace=true`, secondary #f0aa0d and **Interact → Hood** at 100%.
Set both front and rear left doors to 100% for the cabin, or open only the
trunk for the luggage photograph. The camera tuple is eye XYZ, target XYZ (metres), then vertical FOV (radians):

- Front: `[-4.14, 1.931, 5.626, 0, 0.72, 0.19, 0.489]`.
- Engine: `[1.311, 2.268, 1.172, 0, 0.702, 1.497, 0.642]`.
- Cabin: `[1.763, 1.153, -0.045, -0.153, 0.722, 0.159, 0.779]`.
- Boot: `[0.965, 2.02, -2.869, 0, 0.73, -1.7, 0.541]`.

All shots use the live Models provider and Babylon framebuffer with the
same stage, Near / Ultra geometry and HD materials. Updated saloon exteriors
and open boots use 1152 × 648; the engine, 2106/2107 interiors and estate
retain their previous capture settings. Camera poses and overrides:

| Preset | View | Eye, target, FOV | Additional interaction |
|---|---|---|---|
| Ruby | Left rear | `3.77 .595 -5.68; 0 .738 -.416; .401` | closed |
| Ochre | Right rear | `-4.44 .46 -5.73; 0 .716 -.237; .364` | closed |
| Ruby | Engine, see above | same as above | Hood 100% |
| Шампань | Front | `4.14 1.931 5.626; 0 .72 .19; .489` | closed |
| Шампань | Cockpit | `.125 1.152 -.071; .064 .86 .74; .925` | closed |
| Шампань | Cargo | `.614 1.832 -2.717; 0 .74 -1.69; .69` | Trunk 100% |
| Белая | Front | `1.817 1.382 6.358; 0 .704 .12; .436` | closed |
| Белая | Interior | `.821 1.257 .074; .138 .876 .423; .97` | Front left door 100% |
| Белая | Cockpit | same as Шампань | closed |
| Универсал | Liftgate | `3.26 1.12 -5.244; 0 .881 -.41; .486` | Trunk 100% |
| Универсал | Cargo | `.651 1.108 -3.012; 0 .874 -1.70; .805` | Trunk 100% |
| All three | Rear | `4.514 1.86 -5.28; 0 .72 -.18; .424` | closed |

Rendered triangle counts at these settings: 64,168 (stock Ruby),
63,192 (Ochre), 71,096 (Шампань), 64,754 (Белая). Motion domains
can share vertex buffers. Do not sum per-domain vertex counts as if
each domain was a separate allocation. Texture residency, full GPU frame
cost and mobile throughput were not measured.

The [valance checks](../../../../tests/integration/assets/russia-valance.test.ts)
compare actual fender, end sheet and undertray vertices across Near, Mid
and Far. Separate rays verify the optics, plates, recess and spoiler.
Run the focused provider fixtures with
`npx vitest run tests/integration/assets/russia-vaz.test.ts tests/integration/assets/russia-vaz-cabin.test.ts tests/integration/assets/russia-vaz-engine.test.ts tests/integration/assets/russia-wagon.test.ts tests/integration/assets/russia-valance.test.ts`.
