# ЗИЛ · ЗИС и ЗИЛ / Rigid trucks

[Russia](../../README.md) · [Road vehicles](../README.md) · [Gallery](gallery.ts) · [Recipe](parameters.ts) · [Rig](preview.ts)

Open `/models.html?model=russia%2Fzil` and choose **Browse 16 presets**.
**Test drive** carries the current settings into the garage. Alternatively pick
**ЗИЛ · ЗИС и ЗИЛ** in Driving. There is one builder. The bonnet, face, axle
count, powered wheels and mounted body are not selected by a model number.
For example, change a fire appliance from 130 to 131 running gear while
retaining the crew doors; choose a separate single cab if the bay needs room.

![The sixteen editable configurations, in gallery order](thumbnails.jpg)

## Reference families, not a catalogue of every factory derivative

The photographs inform the silhouette, cabin colours and trim. Only code
creates the geometry and materials. The historical labels below identify
reference families, not a positive identification of an individual vehicle's
year, engine, chassis serial or an assertion that every edited combination
existed. Each [preset](gallery.ts) supplies all pins, seed and Near LOD.

| Slot | Reference and preset | What to inspect |
| --- | --- | --- |
| 1 | [ЗИЛ-ММЗ-4502](https://www.avtobus.spb.ru/about/istoriya/kollektsiya-istoricheskoy-tekhniki-predpriyatiya/kollektsiya-tekhniki/117/314/) | Blue 130 cab, short frame, tipping steel box, reinforced front board. |
| 2 | [ЗИЛ-131](https://abc.mtmuseum.ru/en/dictionaries/model/17924) | Three powered axles, flat lamp shelves, guards and wooden boards. |
| 3 | [АЦ-40(130) модель 63Б](https://abc.mtmuseum.ru/en/dictionaries/model/31196) | Crew cab, white flashes, top-hinged side lockers and ladder. |
| 4 | ЗИЛ-157 | Early split glass, narrow vertical radiator, single rear tyres and three driven axles. |
| 5 | ЗИЛ-131 · песочный | Lower sideboards, alternate finish, no cab spare. |
| 6 | ЗИЛ-131 · тент | Canvas canopy, bows and external spare. |
| 7 | [ЗИС-150](https://abc.mtmuseum.ru/en/catalog/avtomobil-zis-150) | Two axles, separate curved wings, horizontal grille, individual instruments. |
| 8 | [ЗИЛ-4331 family](https://www.amo-zil.ru/legendavto) | Later square cab, bumper lamps, green flat-sided platform; no claim to a specific subtype. |
| 9 | [ЗИЛ-130](https://abc.mtmuseum.ru/catalog/buklet-zil-130) | Blue pressed metal nose, three-spoke wheel, grouped dials, dropsides. |
| 10 | ЗИЛ-131 · пожарная надстройка | Custom crew/fire conversion on all-wheel-drive stock; not a named serial edition. |
| 11 | ЗИЛ-4331 · цистерна | Low tank profile, late cab, cream and ochre. |
| 12 | ЗИЛ-130 · фургон | Ribbed van with independently opening rear leaves. |
| 13 | [ЗИЛ-164](https://abc.mtmuseum.ru/en/dictionaries/model/18244) | Narrow early cab, vertical grille, 4×2. |
| 14 | [ЗИЛ-130Г](https://abc.mtmuseum.ru/en/dictionaries/model/18381) | Long wheelbase with canvas body and early lamp arrangement. |
| 15 | [ЗИЛ-133ГЯ](https://www.amo-zil.ru/legendavto) | Long diesel bonnet and two driven rear axles. |
| 16 | [ЗИЛ-133Г40](https://www.amo-zil.ru/legendavto) | 4331-family cab and 6×4 rear bogie with twin tyres. |

## Compartments and simulation

![Painted dashboard, ZIL-MMZ](cab-130.jpg)
![Individual clocks, ZIS-150](cab-150.jpg)

- The two cabs use different steering wheels, switch and instrument arrangements,
  painted panels, seat finishes and floor controls. The late cab can use a padded
  fascia, twin circular clocks, a radio and separate headrests. Dial graduations
  are physical details, not live engine telemetry. The roof beacons, wipers, ladder,
  pumps and hoses are visible fittings, not a rescue or fluid simulation.
- Driver and passenger each have a cushion, overhead clearance, a door and a
  footwell. A second row adds two more usable seats. Four is the current gameplay
  limit here, not the original seven-place capacity of the 63Б. The cabin wheel
  and hand ports share a centre, radius, spindle and steering ratio.
- Supported Models actions follow the installed stock: open the bonnet above
  the engine, front doors, crew doors, cargo doors on a box body, side lockers
  on an appliance, tip the dump box or lower the rear board. Wheels spin,
  front wheels steer, stations compress and lamp channels are addressable.
  A roll control is one full revolution, not steering lock.
- AutoSim reads the same wheel stations and seat ports. Twin tyres share a
  station. A three-axle truck still has six separate wheel contacts. The two rear
  axles of a 6×4 share drive; the front pair of a 6×6 also receives torque.
  Handling numbers are tuning inputs for gameplay, not homologation values.
  Local impact stock includes sheet-metal deformation, door and bonnet latches,
  lamp and bumper damage. The isolated installed World recipe exposes stock and
  geometry but not a standalone driving session or autonomous fracture simulation.
- [Layout](plan.ts) measures from the front bumper towards negative Z and
  centres once for the road host. An oversized wheel may lengthen a bonnet,
  move the first axle back or extend a tandem pitch. The rear overhang grows
  if needed to fit a 2.18 m body. A spare and the second seat row consume space
  **ahead** of that body. At a raised tip angle the box leaves the rest envelope;
  only the normal road stance defines the drive footprint.
- The [shared freight primitives](../../../vehicles/trucks/coachbuilder.ts)
  own frame, running gear, additional freight bodies and surface vocabulary.
  The regional builder owns the cab, front sheet metal and appliance layouts.
  Eco, Standard, High and Ultra geometry change radial tessellation, not mass
  or wheel stations. Near, Mid and Far cap the total at 100k, 40k and 16k triangles
  respectively. Procedural material quality belongs to the host independently;
  no model texture, baked lighting or source photograph ships as paint.

## ZIL-131 dimensional survey

[Zil 131](https://sketchfab.com/3d-models/zil-131-b20ff18a43cb43e2b5c6bdd439b108e0)
by [tiunov.se](https://sketchfab.com/tiunov.se),
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The supplied
GLB SHA-256 was 7ae3cef73e6e6557315ecd79dda34e6c955a7e8f407fa8f656fb3e1db51d8add.
The attachment was surveyed for dimensions only; no source mesh or texture ships.
Lengths were normalized to tyre contact and the leading bumper, ignoring FBX wrapper scale.

| Landmark | Survey | Recipe |
| --- | ---: | ---: |
| Overall chassis span | 6.961 | 6.960 m |
| Axles from bumper | 1.108 / 4.579 / 5.818 | 1.11 / 4.58 / 5.82 m |
| Tyre radius / width | .590 / .420 | .59 / .42 m |
| Average wheel-centre track | 1.768 | 1.766 m |
| Front wing width | 2.229 | 2.23 m |
| Cab width at belt / roof peak | 1.890 / 2.481 | 1.89 / 2.465 m |

Use Body module = none to compare as an exposed chassis. The sideboard, canvas
and fire modules retain their separate procedural forms. Bonnet pressing,
windscreen, wheel inset and wings are independent controls.

## Editable controls

Defaults are the underlying 130 dropside recipe. A preset overrides them.
Changing a body hides irrelevant controls without erasing their values. Axle
pitch is for three axles. Tank, van, fire and flatbed controls only apply to
the matching equipment. A dump always has steel sides. Logs are fixed for
the timber body. At most five bonnet slots use long horizontal pressings;
higher counts use narrow vertical gills. Metric dimensions use metres.


### Chassis & bogies

| Pin | Meaning | Default | Values |
|---|---|---|---|
| `axles` | Axles | 2 | 2–3  (step 1) |
| `drive` | Powered axles | rear | rear, all, last |
| `dual` | Twin rear tyres | on | on / off |
| `width` | Chassis outer width | 2.38 | 2.2–2.54 m (step 0.01) |
| `radius` | Rolling radius | 0.49 | 0.45–0.61 m (step 0.01) |
| `tyreWidth` | Tyre width | 0.26 | 0.22–0.44 m (step 0.01) |
| `tread` | Tyre tread | highway | highway, mixed, quarry |
| `trackInset` | Wheel inset behind chassis edge | 53 | 12–74 mm (step 1) |
| `frontOverhang` | Front axle setback | 1.02 | 0.89–1.16 m (step 0.01) |
| `axleBase` | Front to first rear axle | 3.8 | 3.15–4.75 m (step 0.01) |
| `axleSpacing` | Bogie pitch | 1.25 | 1.16–1.56 m (step 0.01) |
| `tail` | Rear overhang | 1.76 | 0.99–2.12 m (step 0.01) |
| `lift` | Frame lift | 0 | 0–0.12 m (step 0.01) |
| `rimStyle` | Wheel centres | vented | vented, dish, spoke |
| `rimSize` | Wheel flange (%) | 53 | 48–62  (step 1) |
| `rimVents` | Vent holes | 6 | 5–12  (step 1) |
| `lugCount` | Wheel studs | 8 | 6–10  (step 1) |
| `hubStyle` | Hub cover | cap | cap, planetary, flush |
| `fuelTanks` | Fuel reservoirs | square | square, both, round, none |
| `fuelFinish` | Tank finish | painted | painted, alloy, black |
| `toolBox` | Frame toolbox | on | on / off |
| `mudflaps` | Splash flaps | on | on / off |
| `rearBar` | Rear guard | off | on / off |

### Cab pressings

| Pin | Meaning | Default | Values |
|---|---|---|---|
| `shell` | Cab stampings | rounded | rounded, early, square, sloping |
| `screen` | Windscreen | panoramic | panoramic, split, flat, panoramic-seam |
| `cabBreadth` | Cab width | 2.02 | 1.84–2.17 m (step 0.01) |
| `crown` | Roof height above deck | 1.44 | 1.26–1.66 m (step 0.01) |
| `crew` | Second row + crew doors | off | on / off |
| `wipers` | Wipers | 2 | 1–3  (step 1) |
| `mirror` | Mirror glass | vertical | vertical, round, wide |
| `visor` | External sun visor | off | on / off |
| `beacons` | Blue beacons | 0 | 0–2  (step 1) |
| `clearanceLights` | Roof marker trio | off | on / off |
| `stripe` | White emergency flashes | off | on / off |

### Bonnet & lighting

| Pin | Meaning | Default | Values |
|---|---|---|---|
| `grille` | Grille punchings | paired | paired, early, vertical, ladder, shield, wide |
| `wings` | Front wings | blended | blended, separate, flat, swept |
| `hoodForm` | Bonnet pressing profile | straight | straight, rolled |
| `hoodLength` | Hood projection | 1.49 | 1.36–1.8 m (step 0.01) |
| `bonnetWidth` | Hood nose width | 1.34 | 1.02–1.73 m (step 0.01) |
| `flare` | Hood flare | 0.28 | 0–0.9  (step 0.01) |
| `vents` | Bonnet louvres | 4 | 0–18  (step 1) |
| `lampMount` | Lamp location | mask | mask, wing, bumper |
| `guards` | Headlamp cages | off | on / off |
| `tint` | Window tint (%) | 19 | 10–65  (step 1) |
| `fogLights` | Fog lamps | off | on / off |
| `plate` | Fleet plate | on | on / off |
| `engine` | Engine bay | V8 | V8, I6, diesel |

### Body & equipment

| Pin | Meaning | Default | Values |
|---|---|---|---|
| `bodyKind` | Body module | dropside | dropside, tarp, dump, fire, tanker, van, reefer, logging, container, flatbed, none |
| `height` | Open body sides | 0.63 | 0.5–1.22 m (step 0.01) |
| `boxHeight` | Covered body height | 1.72 | 1.4–2.1 m (step 0.01) |
| `bodyWidth` | Deck width (%) | 100 | 91–102  (step 1) |
| `boards` | Planks per side | 5 | 3–8  (step 1) |
| `steel` | Pressed steel sideboards | off | on / off |
| `ribs` | Uprights per side | 4 | 3–9  (step 1) |
| `ladder` | Roof extension ladder | on | on / off |
| `lockers` | Equipment bays per side | 3 | 2–5  (step 1) |
| `hoses` | Roof hose tubes | 2 | 0–4  (step 1) |
| `spare` | Spare behind cab | off | on / off |
| `cargo` | Flat / timber load | empty | empty, logs, crates, pipes, lumber, drums |
| `tankBands` | Tank straps | 4 | 2–7  (step 1) |
| `tankProfile` | Tank cross section | oval | oval, circle, low |
| `wallStyle` | Van sides | ribbed | ribbed, plain, corrugated, plank |

### Driving compartment

| Pin | Meaning | Default | Values |
|---|---|---|---|
| `cluster` | Instruments | oval | oval, distributed, binnacle |
| `steering` | Wheel radius | 0.21 | 0.185–0.225 m (step 0.005) |
| `spokes` | Wheel spokes | 3 | 2–4  (step 1) |
| `dash` | Fascia | painted | painted, padded |
| `grab` | Passenger grab rail | on | on / off |
| `dials` | Instrument graduations | on | on / off |
| `floorMats` | Grooved rubber mats | on | on / off |
| `shifters` | Floor levers | 1 | 1–3  (step 1) |
| `headrests` | Head restraints | off | on / off |
| `pleats` | Vinyl pleats | 7 | 0–11  (step 1) |
| `radio` | Radio | off | on / off |

### Enamel & weathering

| Pin | Meaning | Default | Values |
|---|---|---|---|
| `cabPaint` | Cab enamel | #529dc0 | sRGB #000000 – #ffffff |
| `accentPaint` | Radiator mask | #ebe5d2 | sRGB #000000 – #ffffff |
| `bodyPaint` | Body colour | #53735b | sRGB #000000 – #ffffff |
| `canvasPaint` | Canvas | #686745 | sRGB #000000 – #ffffff |
| `framePaint` | Ladder frame | #25282a | sRGB #000000 – #ffffff |
| `gearPaint` | Tank, bumper and running boards | #303439 | sRGB #000000 – #ffffff |
| `rimPaint` | Rims | #303437 | sRGB #000000 – #ffffff |
| `seatPaint` | Seat vinyl | #523e34 | sRGB #000000 – #ffffff |
| `glassPaint` | Window glass | #5e7880 | sRGB #000000 – #ffffff |
| `finish` | Cab paint finish | gloss | gloss, satin, matte, metallic |
| `wear` | Paint wear (%) | 14 | 0–100  (step 1) |
| `dirt` | Road grime (%) | 9 | 0–100  (step 1) |
| `powered` | Lamps lit | off | on / off |
| `lightTemperature` | Headlight colour | warm | warm, neutral, ice |

### Road behaviour

| Pin | Meaning | Default | Values |
|---|---|---|---|
| `massKg` | Running mass | 4400 | 3400–11000 kg (step 50) |
| `acceleration` | Acceleration | 2.4 | 1.1–3.4 m/s² (step 0.1) |
| `braking` | Brake force | 6.8 | 4–8 m/s² (step 0.1) |
| `maxSpeed` | Top speed | 24 | 16–31 m/s (step 1) |
| `grip` | Grip | 0.89 | 0.65–1.2  (step 0.01) |
| `maxSteer` | Wheel lock | 33 | 26–37 ° (step 1) |
| `stroke` | Suspension travel | 0.075 | 0.04–0.09 m (step 0.005) |


### Representation and checks

`seed` is a whole registration seed, 1–99999 (the first preset uses 4502);
`lod` is near, mid or far (Near by default). The shared host controls add
geometry and damage options independently of the regional design fields.

Run the [integration suite](../../../../tests/integration/assets/russia-zil.test.ts)
with Vitest and filter the [model launch](../../../../tests/browser/games-model-launch.spec.ts)
and [drive](../../../../tests/browser/drive-fleet-picker.spec.ts) Playwright specs by
`zil|зил`. They cover different boundaries: native model assembly and road ports,
the editable Models hand-off, and movement, turning, cockpit and reset.
