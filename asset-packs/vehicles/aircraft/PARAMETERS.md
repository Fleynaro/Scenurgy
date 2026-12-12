# Civil aircraft controls

[Aircraft](README.md) · [Source schema](parameters.ts) · [Example assignments](presets.ts)

The drawing accepts 260 fields. Use the exact key and case shown here. A missing input receives the value in the default column. A range includes both endpoints and follows the step measured from its lower bound. Colour values are packed sRGB integers from 0 through 16777215, shown here in hexadecimal. Editor visibility describes when the control is useful. Hidden pins remain available when switching layouts. Rows with several conditions use “and” inside a clause and “or” between clauses.

The model browser separately supplies `seed` (1–99999, integer) and `lod` (`near`, `mid`, `far`). These select the registration and mesh level. They are outside the drawing parameters.

## Airframe

| Key | Meaning | Default | Allowed values | Shown when |
| --- | --- | --- | --- | --- |
| `family` | Aircraft family | `airplane` | `airplane`, `rotorcraft`, `multirotor`, `tiltrotor`, `glider`, `flyingWing`, `airship` | Always |
| `era` | Production era | `modern` | `modern`, `pioneer`, `classic`, `future` | Always |
| `length` | Body length | `38` | 0.2…95 m, step 0.01 | Always |
| `width` | Maximum beam | `3.8` | 0.1…24 m, step 0.01 | Always |
| `height` | Body depth | `4` | 0.1…25 m, step 0.01 | Always |
| `span` | Span before tip devices | `36` | 0.2…120 m, step 0.01 | Always |
| `futurism` | Pearlescent sheen | `8` | 0…100 %, step 1 | Always |

## Body loft

| Key | Meaning | Default | Allowed values | Shown when |
| --- | --- | --- | --- | --- |
| `bodyShape` | Section progression | `tube` | `tube`, `boom`, `pod`, `blimp`, `spindle` | Always |
| `bodySquareness` | Side wall flattening | `0` | 0…100 %, step 1 | Always |
| `noseLength` | Nose run | `15` | 4…44 %, step 1 | Always |
| `noseBluntness` | Nose fullness | `37` | 0…100 %, step 1 | Always |
| `noseDrop` | Nose drop | `22` | -65…75 %, step 1 | Always |
| `noseFlat` | Spinner seat radius | `0` | 0…90 %, step 1 | Always |
| `noseSeam` | Nose access seam | `true` | Boolean | Always |
| `noseCap` | Nose finish | `skin` | `skin`, `accent`, `dark`, `metal` | Always |
| `tailLength` | Afterbody run | `23` | 9…49 %, step 1 | Always |
| `tailLift` | Tail rise | `59` | -40…110 %, step 1 | Always |
| `tailFlat` | Tail tip radius | `4` | 0…70 %, step 1 | Always |
| `tailPinch` | Horizontal tail pinch | `25` | 0…100 %, step 1 | Always |
| `boomRadius` | Boom root radius | `15` | 4…45 %, step 1 | `bodyShape` = `boom` |
| `gondola` | Suspended gondola | `false` | Boolean | Always |
| `gondolaLength` | Gondola length | `21` | 10…40 %, step 1 | `gondola` = `true` |
| `gondolaWindows` | Gondola lights per side | `9` | 0…18, step 1 | `gondola` = `true` |

## Flight deck

| Key | Meaning | Default | Allowed values | Shown when |
| --- | --- | --- | --- | --- |
| `cockpit` | Cockpit | `framed` | `framed`, `panorama`, `bubble`, `open`, `none` | Always |
| `cockpitStart` | Cockpit setback | `5` | 0…65 %, step 1 | `cockpit` = `framed`, `panorama`, `bubble`, `open` |
| `cockpitLength` | Windscreen length | `6` | 2…30 %, step 1 | `cockpit` = `framed`, `panorama`, `bubble`, `open` |
| `cockpitHeight` | Side glass depth | `30` | 0…100 %, step 1 | `cockpit` = `framed`, `panorama`, `bubble`, `open` |
| `cockpitRake` | Screen sweep | `50` | 0…100 %, step 1 | `cockpit` = `framed`, `panorama`, `bubble`, `open` |
| `cockpitPanes` | Panels per pilot side | `3` | 1…6, step 1 | `cockpit` = `framed`, `bubble` |
| `cockpitFrame` | Glazing frame | `skin` | `skin`, `metal`, `dark`, `accent` | `cockpit` = `framed`, `panorama`, `bubble`, `open` |
| `frameWidth` | Screen pillars | `38` | 0…100 %, step 1 | `cockpit` = `framed`, `panorama`, `bubble` |
| `canopyRise` | Canopy crown | `52` | 0…100 %, step 1 | `cockpit` = `bubble` |
| `pilots` | Crew stations | `2` | 0…3, step 1 | `cockpit` = `framed`, `panorama`, `bubble`, `open` |
| `instruments` | Dashboard | `displays` | `displays`, `dials`, `none` | `cockpit` = `framed`, `panorama`, `bubble`, `open` |
| `controlColumn` | Pilot controls | `yoke` | `yoke`, `stick`, `none` | `cockpit` = `framed`, `panorama`, `bubble`, `open` |

## Windows and exits

| Key | Meaning | Default | Allowed values | Shown when |
| --- | --- | --- | --- | --- |
| `decks` | Decks | `1` | 1…2, step 1 | Always |
| `windows` | Windows per side per deck | `39` | 0…80, step 1 | Always |
| `windowShape` | Window outline | `rounded` | `rounded`, `porthole`, `square`, `panoramic` | Always |
| `windowWidth` | Pane width | `48` | 0…100 %, step 1 | Always |
| `windowHeight` | Pane height | `32` | 0…100 %, step 1 | Always |
| `windowLine` | Eye line | `53` | 0…100 %, step 1 | Always |
| `windowTrim` | Window surround | `metal` | `metal`, `skin`, `dark`, `accent` | Always |
| `windowFrame` | Window rim | `40` | 0…100 %, step 1 | Always |
| `doors` | Door pairs per deck | `3` | 0…6, step 1 | Always |
| `doorStyle` | Exit mechanism | `hinged` | `hinged`, `sliding`, `hatch`, `stairs` | Always |
| `doorWidth` | Exit pitch allocation | `52` | 0…100 %, step 1 | Always |
| `doorHeight` | Exit headroom | `70` | 0…100 %, step 1 | Always |
| `doorOpen` | Door opening | `0` | 0…100 %, step 1 | Always |
| `doorSelection` | Operate doors | `frontLeft` | `frontLeft`, `frontPair`, `allLeft`, `rearPair`, `all` | Always |
| `doorTrim` | Exit seal | `seam` | `seam`, `accent`, `metal`, `dark` | Always |
| `doorHandles` | Exterior latches | `true` | Boolean | Always |
| `emergencyExits` | Emergency door pairs. Uses existing pairs nearest the middle, excluding a freight hatch pair | `0` | 0…4, step 1 | `interior` = `passenger`, `combi` |
| `cargoHatch` | Aft port cargo hatch | `false` | Boolean | `interior` = `freight`, `combi` |
| `hatchWidth` | Extra cargo bay pitch | `65` | 0…100 %, step 1 | `interior` = `combi`, `freight` and `cargoHatch` = `true` |
| `stairCount` | Boarding treads | `6` | 3…11, step 1 | `doorStyle` = `stairs` |

## Cabin and freight

| Key | Meaning | Default | Allowed values | Shown when |
| --- | --- | --- | --- | --- |
| `interior` | Cabin fit | `passenger` | `passenger`, `freight`, `combi`, `empty`, `none` | Always |
| `rows` | Rows per passenger deck | `29` | 0…45, step 1 | `interior` = `passenger`, `combi` |
| `seatsAcross` | Seats per row | `6` | 1…10, step 1 | `interior` = `passenger`, `combi` |
| `aisles` | Aisles | `1` | 0…2, step 1 | `interior` = `passenger`, `combi` |
| `aisleWidth` | Aisle width | `38` | 0…100 %, step 1 | `interior` = `passenger`, `combi` |
| `seatPitch` | Seat depth | `56` | 0…100 %, step 1 | `interior` = `passenger`, `combi` |
| `seatHeight` | Seat back height | `55` | 0…100 %, step 1 | `interior` = `passenger`, `combi` |
| `headrests` | Head restraints | `true` | Boolean | `interior` = `passenger`, `combi` |
| `bins` | Overhead lockers | `true` | Boolean | `interior` = `passenger`, `combi` |
| `readingLights` | Cabin strip lights | `true` | Boolean | `interior` = `passenger`, `combi` |
| `bulkheads` | Cabin partitions. Between occupied rows, with a passage at each aisle | `0` | 0…3, step 1 | `interior` = `passenger`, `combi` |
| `bulkheadGap` | Extra aisle clearance | `35` | 0…100 %, step 1 | `interior` = `passenger`, `combi` and `bulkheads` = `1`, `2`, `3` |
| `cargoRollers` | Freight floor rollers | `0` | 0…28, step 1 | `interior` = `freight`, `combi` |
| `freightShare` | Cargo zone | `40` | 15…85 %, step 1 | `interior` = `combi` |
| `cargoRows` | Pallets per deck | `5` | 0…14, step 1 | `interior` = `freight`, `combi` |
| `cargoHeight` | Stack height | `60` | 0…100 %, step 1 | `interior` = `freight`, `combi` |
| `cargoStraps` | Pallet straps | `true` | Boolean | `interior` = `freight`, `combi` |
| `ramp` | Ventral loading ramp | `false` | Boolean | Always |
| `rampLength` | Ramp run | `55` | 0…100 %, step 1 | `ramp` = `true` |
| `rampOpen` | Cargo ramp opening | `0` | 0…100 %, step 1 | `ramp` = `true` |

## Paint and markings

| Key | Meaning | Default | Allowed values | Shown when |
| --- | --- | --- | --- | --- |
| `livery` | Cheatline layout | `twin` | `twin`, `solid`, `belt`, `swoop`, `fade`, `racing` | Always |
| `stripeWidth` | Band weight | `42` | 0…100 %, step 1 | `livery` = `twin`, `belt`, `swoop`, `fade`, `racing` |
| `stripeRise` | Tail sweep | `58` | 0…100 %, step 1 | `livery` = `swoop`, `fade` |
| `bellyLine` | Belly split | `42` | 0…100 %, step 1 | Always |
| `registration` | Registration number | `true` | Boolean | Always |
| `registrationSize` | Number height | `46` | 0…100 %, step 1 | `registration` = `true` |
| `registrationInk` | Number colour | `dark` | `dark`, `skin`, `accent` | `registration` = `true` |
| `roofAerials` | Dorsal fin aerials | `2` | 0…6, step 1 | Always |
| `roofBeacon` | Beacon on crown | `true` | Boolean | Always |

## Wing planform

| Key | Meaning | Default | Allowed values | Shown when |
| --- | --- | --- | --- | --- |
| `wingLayout` | Lifting planes | `single` | `single`, `biplane`, `triplane`, `none` | Always |
| `wingShape` | Outline | `tapered` | `tapered`, `elliptical`, `delta`, `cranked`, `rectangular`, `blended` | `wingLayout` = `single`, `biplane`, `triplane` |
| `wingStation` | Leading edge from nose | `32` | 2…80 % length, step 1 | `wingLayout` = `single`, `biplane`, `triplane` |
| `wingHeight` | Root above body axis | `-48` | -95…100 % half height, step 1 | `wingLayout` = `single`, `biplane`, `triplane` |
| `rootChord` | Root chord | `22` | 4…96 % length, step 1 | `wingLayout` = `single`, `biplane`, `triplane` |
| `tipChord` | Tip chord | `19` | 3…100 % root, step 1 | `wingLayout` = `single`, `biplane`, `triplane` and `wingShape` = `tapered`, `elliptical`, `delta`, `cranked`, `blended` |
| `sweep` | Leading edge sweep. Negative angles sweep forward. | `28` | -55…70 °, step 1 | `wingLayout` = `single`, `biplane`, `triplane` and `wingShape` = `tapered`, `elliptical`, `rectangular`, `cranked`, `blended` |
| `dihedral` | Dihedral | `5` | -18…38 °, step 1 | `wingLayout` = `single`, `biplane`, `triplane` |
| `crankStation` | Planform break | `38` | 15…85 % semispan, step 1 | `wingLayout` = `single`, `biplane`, `triplane` and `wingShape` = `cranked` |
| `outerSweep` | Outer sweep | `24` | -55…70 °, step 1 | `wingLayout` = `single`, `biplane`, `triplane` and `wingShape` = `cranked` |
| `outerDihedral` | Outer dihedral | `6` | -18…38 °, step 1 | `wingLayout` = `single`, `biplane`, `triplane` and `wingShape` = `cranked` |
| `wingTwist` | Tip twist | `-3` | -14…12 °, step 1 | `wingLayout` = `single`, `biplane`, `triplane` |
| `wingIncidence` | Root incidence | `2` | -8…14 °, step 1 | `wingLayout` = `single`, `biplane`, `triplane` |
| `wingThickness` | Section thickness | `12` | 5…29 % chord, step 1 | `wingLayout` = `single`, `biplane`, `triplane` |
| `wingCamber` | Camber | `2` | 0…8 % chord, step 0.5 | `wingLayout` = `single`, `biplane`, `triplane` |
| `tierGap` | Interplane gap | `72` | 30…180 % height, step 1 | `wingLayout` = `biplane`, `triplane` |
| `stagger` | Upper wing advance | `10` | -45…65 % root chord, step 1 | `wingLayout` = `biplane`, `triplane` |
| `struts` | Wing bracing | `none` | `none`, `single`, `vee`, `crossed` | `wingLayout` = `single`, `biplane`, `triplane` |
| `strutStation` | Brace position | `59` | 28…88 % semispan, step 1 | `wingLayout` = `single`, `biplane`, `triplane` and `struts` = `single`, `vee`, `crossed` |
| `rigging` | Tension wires | `false` | Boolean | `wingLayout` = `single`, `biplane`, `triplane` and `struts` = `single`, `vee`, `crossed` |

## Tips and wing equipment

| Key | Meaning | Default | Allowed values | Shown when |
| --- | --- | --- | --- | --- |
| `wingtip` | Tip treatment | `blended` | `blended`, `plain`, `raked`, `split`, `fence`, `upright`, `downturned` | `wingLayout` = `single`, `biplane`, `triplane` |
| `wingletHeight` | Tip extension | `12` | 2…32 % semispan, step 1 | `wingLayout` = `single`, `biplane`, `triplane` and `wingtip` = `blended`, `split`, `upright`, `downturned`, `raked`, `fence` |
| `wingletCant` | Cant from vertical | `17` | 0…68 °, step 1 | `wingLayout` = `single`, `biplane`, `triplane` and `wingtip` = `blended`, `split`, `upright`, `downturned` |
| `wingletSweep` | Tip sweep | `29` | -35…68 °, step 1 | `wingLayout` = `single`, `biplane`, `triplane` and `wingtip` = `blended`, `split`, `upright`, `downturned`, `raked`, `fence` |
| `wingletTaper` | Tip taper | `38` | 10…96 % base chord, step 1 | `wingLayout` = `single`, `biplane`, `triplane` and `wingtip` = `blended`, `split`, `upright`, `downturned`, `raked`, `fence` |
| `navLights` | Navigation lights | `true` | Boolean | `wingLayout` = `single`, `biplane`, `triplane` |
| `leadingEdge` | Leading edge | `polished` | `polished`, `painted`, `deiced` | `wingLayout` = `single`, `biplane`, `triplane` |
| `wingPanels` | Skin bays per side | `8` | 0…18, step 1 | `wingLayout` = `single`, `biplane`, `triplane` |
| `flapTracks` | Flap fairings per side | `4` | 0…7, step 1 | `wingLayout` = `single`, `biplane`, `triplane` |
| `tipBand` | Contrasting tip band | `true` | Boolean | `wingLayout` = `single`, `biplane`, `triplane` and `wingtip` = `blended`, `split`, `upright`, `downturned`, `raked`, `fence` |

## Flight controls

| Key | Meaning | Default | Allowed values | Shown when |
| --- | --- | --- | --- | --- |
| `flaps` | Flap deflection | `0` | 0…48 °, step 1 | `wingLayout` = `single`, `biplane`, `triplane` |
| `flapChord` | Flap depth | `28` | 12…45 % chord, step 1 | `wingLayout` = `single`, `biplane`, `triplane` |
| `flapEnd` | Flap outer limit | `67` | 43…80 % semispan, step 1 | `wingLayout` = `single`, `biplane`, `triplane` |
| `ailerons` | Differential aileron | `0` | -30…30 °, step 1 | `wingLayout` = `single`, `biplane`, `triplane` |
| `aileronChord` | Aileron depth | `23` | 12…40 % chord, step 1 | `wingLayout` = `single`, `biplane`, `triplane` |
| `spoilers` | Spoiler lift | `0` | 0…72 °, step 1 | `wingLayout` = `single`, `biplane`, `triplane` |
| `slats` | Leading edge slats | `true` | Boolean | `wingLayout` = `single`, `biplane`, `triplane` |
| `elevator` | Elevator deflection | `0` | -32…32 °, step 1 | `tailType` = `standard`, `high`, `tee`, `vee`, `twin`, `twinBoom` |
| `rudder` | Rudder deflection | `0` | -36…36 °, step 1 | `tailType` = `standard`, `high`, `tee`, `twin`, `twinBoom`, `fin`, `vee` |
| `elevatorChord` | Elevator depth | `31` | 15…46 % chord, step 1 | `tailType` = `standard`, `high`, `tee`, `vee`, `twin`, `twinBoom` |
| `rudderChord` | Rudder depth | `30` | 14…48 % chord, step 1 | `tailType` = `standard`, `high`, `tee`, `twin`, `twinBoom`, `fin` |

## Stabilisers and booms

| Key | Meaning | Default | Allowed values | Shown when |
| --- | --- | --- | --- | --- |
| `tailType` | Arrangement | `standard` | `standard`, `high`, `tee`, `vee`, `twin`, `twinBoom`, `fin`, `none` | Always |
| `tailStation` | Tailplane from nose | `80` | 45…97 % length, step 1 | `tailType` = `standard`, `high`, `tee`, `vee`, `twin`, `twinBoom` |
| `tailSpan` | Tailplane span | `39` | 8…95 % span, step 1 | `tailType` = `standard`, `high`, `tee`, `vee`, `twin`, `twinBoom` |
| `tailChord` | Tailplane root chord | `12` | 3…45 % length, step 1 | `tailType` = `standard`, `high`, `tee`, `vee`, `twin`, `twinBoom` |
| `tailTaper` | Tailplane taper | `28` | 8…100 % root, step 1 | `tailType` = `standard`, `high`, `tee`, `vee`, `twin`, `twinBoom` |
| `tailSweep` | Tailplane sweep | `32` | -38…68 °, step 1 | `tailType` = `standard`, `high`, `tee`, `vee`, `twin`, `twinBoom` |
| `tailDihedral` | Tailplane dihedral | `6` | -24…33 °, step 1 | `tailType` = `standard`, `high`, `tee`, `twin`, `twinBoom` |
| `tailHeight` | Tailplane above local axis | `9` | -70…85 % local radius, step 1 | `tailType` = `standard`, `vee`, `twin`, `twinBoom` |
| `veeAngle` | V angle above horizontal | `38` | 18…74 °, step 1 | `tailType` = `vee` |
| `finStation` | Fin from nose | `79` | 46…97 % length, step 1 | `tailType` = `standard`, `high`, `tee`, `fin` |
| `finHeight` | Fin height | `161` | 10…330 % height, step 1 | `tailType` = `standard`, `high`, `tee`, `twin`, `twinBoom`, `fin` |
| `finChord` | Fin root chord | `18` | 3…52 % length, step 1 | `tailType` = `standard`, `high`, `tee`, `twin`, `twinBoom`, `fin` |
| `finTaper` | Fin taper | `29` | 8…100 % root, step 1 | `tailType` = `standard`, `high`, `tee`, `twin`, `twinBoom`, `fin` |
| `finSweep` | Fin sweep | `36` | -28…70 °, step 1 | `tailType` = `standard`, `high`, `tee`, `twin`, `twinBoom`, `fin` |
| `finCant` | Twin fin cant | `0` | -28…60 °, step 1 | `tailType` = `twin`, `twinBoom` |
| `finSpacing` | Twin fin spacing | `80` | 30…100 % tail span, step 1 | `tailType` = `twin`, `twinBoom` |
| `outriggerRadius` | Boom radius | `14` | 5…40 % half width, step 1 | `tailType` = `twinBoom` |
| `tailThickness` | Tail section thickness | `10` | 5…20 % chord, step 1 | `tailType` = `standard`, `high`, `tee`, `vee`, `twin`, `twinBoom`, `fin` |
| `tailBand` | Fin stripe | `true` | Boolean | `tailType` = `standard`, `high`, `tee`, `twin`, `twinBoom`, `fin` |

## Foreplanes

| Key | Meaning | Default | Allowed values | Shown when |
| --- | --- | --- | --- | --- |
| `canards` | Canards | `false` | Boolean | Always |
| `canardSpan` | Canard span | `25` | 8…65 % span, step 1 | `canards` = `true` |
| `canardStation` | Canard from nose | `15` | 3…53 % length, step 1 | `canards` = `true` |
| `canardChord` | Canard chord | `8` | 3…25 % length, step 1 | `canards` = `true` |
| `canardSweep` | Canard sweep | `12` | -48…62 °, step 1 | `canards` = `true` |
| `canardHeight` | Canard above local axis | `22` | -80…80 % local radius, step 1 | `canards` = `true` |
| `canardAngle` | Canard incidence | `0` | -24…24 °, step 1 | `canards` = `true` |

## Forward propulsion

| Key | Meaning | Default | Allowed values | Shown when |
| --- | --- | --- | --- | --- |
| `propulsion` | Power plant | `turbofan` | `turbofan`, `turbojet`, `turboprop`, `piston`, `electric`, `none` | Always |
| `engineMount` | Installation | `underwing` | `underwing`, `overwing`, `wing`, `rear`, `nose`, `pusher`, `dorsal`, `gondola` | `propulsion` = `turbofan`, `turbojet`, `turboprop`, `piston`, `electric` |
| `engineCount` | Power plants. Mirrored pairs plus a centreline unit for odd counts | `2` | 1…8, step 1 | `propulsion` = `turbofan`, `turbojet`, `turboprop`, `piston`, `electric` and `engineMount` = `wing`, `underwing`, `overwing`, `rear`, `gondola`, `dorsal` |
| `engineDiameter` | Cowl diameter | `2.35` | 0.05…7 m, step 0.01 | `propulsion` = `turbofan`, `turbojet`, `turboprop`, `piston`, `electric` |
| `engineLength` | Nacelle length | `3.5` | 0.05…12 m, step 0.01 | `propulsion` = `turbofan`, `turbojet`, `turboprop`, `piston`, `electric` |
| `engineStation` | Inboard station. Fraction of the half-span from the centreline | `34` | 5…100 %, step 1 | `propulsion` = `turbofan`, `turbojet`, `turboprop`, `piston`, `electric` and `engineMount` = `wing`, `underwing`, `overwing` |
| `engineSpacing` | Station interval. Additional half-span per engine, compressed at the tip | `28` | 5…75 %, step 1 | `propulsion` = `turbofan`, `turbojet`, `turboprop`, `piston`, `electric` and `engineMount` = `wing`, `underwing`, `overwing` |
| `enginePosition` | Fuselage station. Distance from nose as a fraction of body length | `76` | 8…94 %, step 1 | `propulsion` = `turbofan`, `turbojet`, `turboprop`, `piston`, `electric` and `engineMount` = `rear`, `gondola`, `dorsal` |
| `engineLead` | Ahead of wing. Cowl centre ahead of leading edge in nacelle lengths | `20` | -30…85 %, step 1 | `propulsion` = `turbofan`, `turbojet`, `turboprop`, `piston`, `electric` and `engineMount` = `wing`, `underwing`, `overwing` |
| `pylonGap` | Mount clearance. Gap from the carrier surface in engine diameters | `13` | 0…95 %, step 1 | `propulsion` = `turbofan`, `turbojet`, `turboprop`, `piston`, `electric` and `engineMount` = `underwing`, `overwing`, `rear`, `gondola`, `dorsal` |
| `pylonWidth` | Pylon thickness. Fraction of engine diameter | `14` | 5…44 %, step 1 | `propulsion` = `turbofan`, `turbojet`, `turboprop`, `piston`, `electric` and `engineMount` = `underwing`, `overwing`, `rear`, `gondola`, `dorsal`, `wing` |

## Inlets and exhaust

| Key | Meaning | Default | Allowed values | Shown when |
| --- | --- | --- | --- | --- |
| `inletRatio` | Intake diameter. Throat relative to maximum cowl diameter | `82` | 52…89 %, step 1 | `propulsion` = `turbofan`, `turbojet` |
| `fanBlades` | Intake blades | `22` | 8…36, step 1 | `propulsion` = `turbofan`, `turbojet` |
| `fanSweep` | Fan sweep | `16` | -12…38 °, step 1 | `propulsion` = `turbofan`, `turbojet` |
| `spinnerSize` | Spinner radius. Relative to inlet or propeller hub housing radius | `26` | 15…48 %, step 1 | `propulsion` = `turbofan`, `turbojet`, `turboprop`, `piston`, `electric` |
| `spinnerMark` | Spinner spiral | `true` | Boolean | `propulsion` = `turbofan`, `turbojet` |
| `nozzleRatio` | Core outlet. Diameter relative to nacelle | `42` | 26…78 %, step 1 | `propulsion` = `turbofan`, `turbojet` |
| `nozzleChevrons` | Exhaust scallops. Zero gives a plain trailing edge | `0` | 0…16, step 1 | `propulsion` = `turbofan`, `turbojet` |
| `cowlBand` | Inspection bands | `true` | Boolean | `propulsion` = `turbofan`, `turbojet`, `turboprop`, `piston`, `electric` |
| `intakeVents` | Cooling slots per side | `4` | 0…12, step 1 | `propulsion` = `turboprop`, `piston`, `electric` |

## Propellers

| Key | Meaning | Default | Allowed values | Shown when |
| --- | --- | --- | --- | --- |
| `propDiameter` | Propeller diameter | `2.5` | 0.12…10 m, step 0.01 | `propulsion` = `turboprop`, `piston`, `electric` |
| `propBlades` | Blades per shaft | `4` | 2…10, step 1 | `propulsion` = `turboprop`, `piston`, `electric` |
| `propPitch` | Blade pitch at tip | `24` | 0…65 °, step 1 | `propulsion` = `turboprop`, `piston`, `electric` |
| `propTwist` | Extra root pitch | `23` | 0…55 °, step 1 | `propulsion` = `turboprop`, `piston`, `electric` |
| `propSweep` | Blade sweep | `12` | -20…45 °, step 1 | `propulsion` = `turboprop`, `piston`, `electric` |
| `propChord` | Paddle width. Maximum chord in rotor radii | `12` | 5…24 %, step 1 | `propulsion` = `turboprop`, `piston`, `electric` |
| `propPhase` | Propeller azimuth | `18` | 0…359 °, step 1 | `propulsion` = `turboprop`, `piston`, `electric` |
| `propTips` | Painted tips | `true` | Boolean | `propulsion` = `turboprop`, `piston`, `electric` |
| `contraProp` | Counter-rotating pair | `false` | Boolean | `propulsion` = `turboprop`, `piston`, `electric` |
| `propDuct` | Propeller shroud | `false` | Boolean | `propulsion` = `turboprop`, `piston`, `electric` |

## Helicopter drive

| Key | Meaning | Default | Allowed values | Shown when |
| --- | --- | --- | --- | --- |
| `rotorLayout` | Main shafts | `single` | `single`, `coaxial`, `tandem` | `family` = `rotorcraft` |
| `rotorDiameter` | Main rotor diameter | `12` | 0.5…38 m, step 0.01 | `family` = `rotorcraft` |
| `rotorBlades` | Main blades per shaft | `4` | 2…9, step 1 | `family` = `rotorcraft` |
| `rotorPosition` | Forward shaft station. From nose in body lengths | `37` | 12…76 %, step 1 | `family` = `rotorcraft` |
| `rotorSpacing` | Tandem spacing. Fraction of body length, limited by tail station | `47` | 18…75 %, step 1 | `family` = `rotorcraft` and `rotorLayout` = `tandem` |
| `rotorMast` | Mast above roof. Fraction of body height | `24` | 16…94 %, step 1 | `family` = `rotorcraft` |
| `rotorSeparation` | Upper rotor offset. Fraction of body height | `27` | 12…80 %, step 1 | `family` = `rotorcraft` and `rotorLayout` = `tandem`, `coaxial` |
| `rotorChord` | Rotor blade chord. Fraction of blade radius | `6` | 3…12 %, step 0.5 | `family` = `rotorcraft` |
| `rotorPitch` | Collective pitch | `8` | -6…28 °, step 1 | `family` = `rotorcraft` |
| `rotorSweep` | Tip sweep | `4` | -10…28 °, step 1 | `family` = `rotorcraft` |
| `rotorCone` | Coning angle | `1` | -4…9 °, step 1 | `family` = `rotorcraft` |
| `rotorTilt` | Mast tilt. Positive tilt leans towards the nose | `0` | -14…20 °, step 1 | `family` = `rotorcraft` |
| `rotorPhase` | Rotor azimuth | `24` | 0…359 °, step 1 | `family` = `rotorcraft` |
| `rotorTips` | Painted rotor tips | `true` | Boolean | `family` = `rotorcraft` |
| `rotorExhaust` | Twin turboshaft outlets | `true` | Boolean | `family` = `rotorcraft` |

## Tail drive

| Key | Meaning | Default | Allowed values | Shown when |
| --- | --- | --- | --- | --- |
| `tailRotor` | Anti-torque system | `open` | `open`, `fenestron`, `none` | `family` = `rotorcraft` |
| `tailDiameter` | Tail rotor diameter | `2` | 0.12…6 m, step 0.01 | `family` = `rotorcraft` and `tailRotor` = `open`, `fenestron` |
| `tailBlades` | Tail blades | `4` | 2…14, step 1 | `family` = `rotorcraft` and `tailRotor` = `open`, `fenestron` |
| `tailPosition` | Tail hub station. Fraction of length from nose | `95` | 64…99 %, step 1 | `family` = `rotorcraft` and `tailRotor` = `open`, `fenestron` |
| `tailRotorHeight` | Hub above boom. Fraction of fuselage height | `23` | 0…96 %, step 1 | `family` = `rotorcraft` and `tailRotor` = `open`, `fenestron` |
| `tailSide` | Tail drive side | `right` | `right`, `left` | `family` = `rotorcraft` and `tailRotor` = `open` |

## Powered lift

| Key | Meaning | Default | Allowed values | Shown when |
| --- | --- | --- | --- | --- |
| `liftCount` | Lift pods | `4` | 2…12, step 1 | `family` = `multirotor`, `tiltrotor` |
| `liftLayout` | Arm layout | `radial` | `radial`, `wing`, `tandem` | `family` = `multirotor` |
| `armReach` | Arm reach. Distance from centre to motor before fore/aft stretch | `2` | 0.1…24 m, step 0.01 | `family` = `multirotor` and `liftLayout` = `radial`, `tandem` |
| `armAspect` | Lengthwise stretch | `100` | 45…220 %, step 1 | `family` = `multirotor` and `liftLayout` = `radial`, `tandem` |
| `armWidth` | Arm chord. Fraction of lift rotor radius | `12` | 4…32 %, step 1 | `family` = `multirotor`, `tiltrotor` |
| `liftDiameter` | Lift diameter | `2` | 0.1…14 m, step 0.01 | `family` = `multirotor`, `tiltrotor` |
| `liftBlades` | Lift blades | `3` | 2…10, step 1 | `family` = `multirotor`, `tiltrotor` |
| `liftTilt` | Pod tilt. Zero points up, 90° points forward | `0` | 0…90 °, step 1 | `family` = `multirotor`, `tiltrotor` |
| `liftChord` | Lift blade chord. Fraction of lift rotor radius | `11` | 5…23 %, step 1 | `family` = `multirotor`, `tiltrotor` |
| `liftDuct` | Annular lift ducts | `false` | Boolean | `family` = `multirotor`, `tiltrotor` |
| `liftMotor` | Motor diameter. Fraction of rotor diameter | `21` | 10…44 %, step 1 | `family` = `multirotor`, `tiltrotor` |
| `liftStagger` | Alternate longitudinal offset. Fore/aft offset of wing pairs in rotor radii | `0` | 0…120 %, step 1 | `family` = `tiltrotor` or `family` = `multirotor` and `liftLayout` = `wing` |

## Landing gear

| Key | Meaning | Default | Allowed values | Shown when |
| --- | --- | --- | --- | --- |
| `gear` | Undercarriage | `wheels` | `wheels`, `fixed`, `floats`, `skids`, `amphibious`, `none` | Always |
| `extension` | Gear extension | `100` | 0…100 %, step 1 | `gear` = `wheels`, `amphibious` |
| `ride` | Belly clearance. The propeller and nacelle envelopes may require longer legs. | `39` | 10…140 % height, step 1 | `gear` = `wheels`, `fixed`, `skids`, `floats`, `amphibious` |
| `stance` | Truck arrangement | `tricycle` | `tricycle`, `taildragger`, `bicycle`, `quad` | `gear` = `wheels`, `fixed`, `amphibious` |
| `mainPairs` | Main legs per side | `1` | 1…3, step 1 | `gear` = `wheels`, `fixed`, `amphibious` |
| `bogie` | Axles per main leg | `1` | 1…4, step 1 | `gear` = `wheels`, `fixed`, `amphibious` |
| `twin` | Dual main tyres | `true` | Boolean | `gear` = `wheels`, `fixed`, `amphibious` |
| `noseTwin` | Dual steering tyres | `true` | Boolean | `gear` = `wheels`, `fixed`, `amphibious` |
| `wheelSize` | Main tyre diameter | `27` | 9…64 % height, step 1 | `gear` = `wheels`, `fixed`, `amphibious` |
| `tyreAspect` | Tread width | `32` | 14…48 % diameter, step 1 | `gear` = `wheels`, `fixed`, `amphibious` |
| `noseSize` | Steering wheel diameter | `69` | 38…100 % main, step 1 | `gear` = `wheels`, `fixed`, `amphibious` |
| `track` | Main track | `164` | 55…390 % width, step 1 | `gear` = `wheels`, `fixed`, `amphibious` |
| `mainStation` | Main gear from nose | `55` | 18…81 %, step 1 | `gear` = `wheels`, `fixed`, `amphibious` |
| `noseStation` | Steering gear from nose | `12` | 5…40 %, step 1 | `gear` = `wheels`, `fixed`, `amphibious` |
| `rake` | Strut rake | `8` | -15…25 °, step 1 | `gear` = `wheels`, `fixed`, `amphibious` |
| `legGauge` | Oleo diameter | `16` | 9…36 % tyre, step 1 | `gear` = `wheels`, `fixed`, `amphibious` |
| `gearDoors` | Bay doors | `true` | Boolean | `gear` = `wheels`, `amphibious` |
| `wheelSpats` | Wheel fairings | `false` | Boolean | `gear` = `wheels`, `fixed`, `amphibious` |
| `landingLights` | Taxi lamps | `true` | Boolean | `gear` = `wheels`, `fixed`, `amphibious` |
| `brakeHoles` | Wheel hub holes | `6` | 0…12, step 1 | `gear` = `wheels`, `fixed`, `amphibious` |
| `floatLength` | Float length | `77` | 44…108 % length, step 1 | `gear` = `floats`, `amphibious` |
| `floatBeam` | Float beam | `38` | 19…65 % width, step 1 | `gear` = `floats`, `amphibious` |
| `floatTrack` | Float centres | `158` | 90…260 % width, step 1 | `gear` = `floats`, `amphibious` |
| `floatBow` | Bow rise | `31` | 10…65 % beam, step 1 | `gear` = `floats`, `amphibious` |
| `skidLength` | Runner length | `54` | 24…93 % length, step 1 | `gear` = `skids` |
| `skidTrack` | Runner track | `128` | 65…240 % width, step 1 | `gear` = `skids` |
| `skidGauge` | Runner diameter | `4` | 2…10 % height, step 1 | `gear` = `skids` |

## Coatings and optics

| Key | Meaning | Default | Allowed values | Shown when |
| --- | --- | --- | --- | --- |
| `skinPaint` | Airframe paint | `0xf2f3f5` | 24-bit sRGB | Always |
| `bellyPaint` | Belly paint | `0xb3c1cd` | 24-bit sRGB | Always |
| `accentPaint` | Insignia colour | `0x16478d` | 24-bit sRGB | Always |
| `stripePaint` | Band colour | `0x40bad6` | 24-bit sRGB | Always |
| `tailPaint` | Fin colour | `0x16478d` | 24-bit sRGB | Always |
| `wingPaint` | Wing paint | `0xd3d9df` | 24-bit sRGB | Always |
| `enginePaint` | Cowling paint | `0xe3e7ee` | 24-bit sRGB | Always |
| `propPaint` | Blade coating | `0x22282e` | 24-bit sRGB | Always |
| `seatPaint` | Upholstery | `0x385678` | 24-bit sRGB | Always |
| `linerPaint` | Interior trim | `0xe1ddd2` | 24-bit sRGB | Always |
| `cargoPaint` | Freight finish | `0xbb8a54` | 24-bit sRGB | Always |
| `glassPaint` | Windshield tint | `0x102c46` | 24-bit sRGB | Always |
| `finish` | Surface finish | `enamel` | `enamel`, `polished`, `composite`, `canvas`, `satin` | Always |
| `tint` | Glazing opacity | `77` | 8…96 %, step 1 | Always |
| `powered` | Illuminate lamps | `true` | Boolean | Always |
| `lumens` | Lamp intensity | `80` | 0…100 %, step 1 | `powered` = `true` |
| `wear` | Coating wear | `5` | 0…100 %, step 1 | Always |
| `dirt` | Dirt deposits | `3` | 0…100 %, step 1 | Always |
| `grain` | Weathering scale | `100` | 10…400 %, step 1 | Always |
