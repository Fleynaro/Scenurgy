# Industrial design controls

[Builder guide](README.md) · [Measured examples](verification.md) · [Validation](parameters.ts) · [Presentation](gallery.ts)

The 127 fields below are the parameters of the installed provider. The key is also the identifier used in a model prompt patch. Omitted keys use the listed defaults in a fresh recipe. An edit to an existing draft preserves its other values. Unknown keys or values outside the domain fail validation.

All bounds are inclusive. A step of one requires an integer. Other steps describe the editor increment. Fractions without a unit control intensity or proportion. The colour picker serializes a packed RGB integer. Its hexadecimal swatch is included here for readability.

Three additional gallery inputs are separate from the design. `seed` ranges from 1 to 99999 in this editor. `lod` accepts `near`, `mid` or `far`. Set `cutaway` to zero for the whole model or 1–10 for the top visible storey. The cut is available with a Near interior, clamped to the last storey.

## Hall

These are clear internal dimensions before secondary wings, thick walls, eaves, docks and service yards. A round hall takes the larger dimension as its diameter.

| Key             | Editor label               | Domain                                                                                                                                             | Step | Default   |
| --------------- | -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ---: | --------- |
| `purpose`       | Use                        | factory, mill, forge, warehouse, hangar, depot, power, logistics, workshop, laboratory, refinery, utility, foundry, shipyard, station, fabrication |    — | `factory` |
| `width`         | Clear span                 | 16–96 m                                                                                                                                            |  0.5 | `32`      |
| `depth`         | Hall length                | 18–144 m                                                                                                                                           |  0.5 | `42`      |
| `floors`        | Full storeys               | 1–10                                                                                                                                               |    1 | `1`       |
| `storeyHeight`  | Storey pitch               | 4–12 m                                                                                                                                             |  0.1 | `7`       |
| `wallThickness` | Outer skin thickness       | 0.18–0.46 m                                                                                                                                        | 0.01 | `0.28`    |
| `profile`       | Plan profile               | rect, chamfer, soft, oval, round                                                                                                                   |    — | `rect`    |
| `corner`        | Corner cut or rounding     | 0–1                                                                                                                                                | 0.01 | `0.54`    |
| `facets`        | Curve intervals per corner | 1–6                                                                                                                                                |    1 | `3`       |

## Campus and access

Return layouts lengthen selected halls. Heights are rounded to whole floors. The bridge uses the highest permitted common floor up to the requested level. Its approach stays level even when hall centres differ.

| Key          | Editor label             | Domain                              | Step | Default    |
| ------------ | ------------------------ | ----------------------------------- | ---: | ---------- |
| `bodies`     | Hall count               | 1–5                                 |    1 | `1`        |
| `layout`     | Campus layout            | parallel, ell, court, comb, cascade |    — | `parallel` |
| `wingWidth`  | Secondary span ratio     | 0.35–1.3                            | 0.01 | `0.74`     |
| `wingLength` | Return length multiplier | 1.05–3                              | 0.01 | `1.65`     |
| `wingHeight` | Secondary floor ratio    | 0.1–1                               | 0.01 | `0.65`     |
| `gap`        | Clear service yard       | 3–24 m                              |  0.5 | `6`        |
| `bridges`    | Connect adjoining halls  | boolean                             |    — | `true`     |
| `linkLevel`  | Preferred bridge storey  | 1–10                                |    1 | `2`        |
| `linkWidth`  | Bridge deck width        | 2.6–4 m                             | 0.05 | `2.8`      |
| `linkSkin`   | Bridge enclosure         | open, glass, truss, panel           |    — | `open`     |
| `escape`     | Exterior access stair    | boolean                             |    — | `false`    |
| `stairRun`   | Outdoor tread depth      | 0.25–0.36 m                         | 0.01 | `0.29`     |

## Style mix

Weights can sum to more than one. Geometry receives each raw weight. Only the blended palette balances the total.

| Key              | Editor label       | Domain | Step | Default |
| ---------------- | ------------------ | ------ | ---: | ------- |
| `medieval`       | Medieval           | 0–1    | 0.01 | `0`     |
| `vernacular`     | Vernacular timber  | 0–1    | 0.01 | `0`     |
| `gothic`         | Gothic revival     | 0–1    | 0.01 | `0`     |
| `victorian`      | Victorian          | 0–1    | 0.01 | `0`     |
| `steampunk`      | Steampunk          | 0–1    | 0.01 | `0`     |
| `artDeco`        | Art Deco           | 0–1    | 0.01 | `0`     |
| `constructivist` | Constructivist     | 0–1    | 0.01 | `0`     |
| `soviet`         | Soviet industrial  | 0–1    | 0.01 | `0`     |
| `bauhaus`        | Bauhaus            | 0–1    | 0.01 | `0`     |
| `streamline`     | Streamline Moderne | 0–1    | 0.01 | `0`     |
| `brutalist`      | Brutalist          | 0–1    | 0.01 | `0`     |
| `modern`         | Contemporary       | 0–1    | 0.01 | `0`     |
| `highTech`       | High-tech          | 0–1    | 0.01 | `0`     |
| `sustainable`    | Green architecture | 0–1    | 0.01 | `0`     |
| `scifi`          | Science fiction    | 0–1    | 0.01 | `0`     |
| `cyberpunk`      | Cyberpunk          | 0–1    | 0.01 | `0`     |

## Facade

The enclosure determines how much infill is available. Mullions, broken panes and reveal need a window. Open and skeleton variants expose structure. See the [opening rules](facade/README.md).

| Key            | Editor label             | Domain                                               | Step | Default  |
| -------------- | ------------------------ | ---------------------------------------------------- | ---: | -------- |
| `enclosure`    | Wall enclosure           | closed, open, skeleton                               |    — | `closed` |
| `bayPitch`     | Preferred column spacing | 3–12 m                                               |  0.1 | `6`      |
| `columnSize`   | Post width               | 0.16–0.66 m                                          | 0.01 | `0.32`   |
| `bracing`      | Cross-braced bays        | 0–1                                                  | 0.01 | `0.24`   |
| `glazing`      | Window area              | 0–1                                                  | 0.01 | `0.55`   |
| `clerestory`   | Raise window sill        | 0–1                                                  | 0.01 | `0.21`   |
| `windowSystem` | Window profile           | auto, grid, strip, lancet, arched, curtain, porthole |    — | `auto`   |
| `mullions`     | Sash subdivision         | 0–1                                                  | 0.01 | `0.54`   |
| `reveal`       | Recess in wall           | 0–1                                                  | 0.01 | `0.43`   |
| `ornament`     | Architectural relief     | 0–1                                                  | 0.01 | `0.62`   |
| `ribs`         | Cladding ribs and seams  | 0–1                                                  | 0.01 | `0.48`   |
| `brokenGlass`  | Missing panes            | 0–1                                                  | 0.01 | `0`      |
| `panelLoss`    | Missing wall bays        | 0–1                                                  | 0.01 | `0`      |

## Loading

Counts and gate dimensions are fitting targets. The centre stays clear even when all secondary gates are shut. A sloping transfer deck belongs to a side bay.

| Key             | Editor label           | Domain                     | Step | Default  |
| --------------- | ---------------------- | -------------------------- | ---: | -------- |
| `gates`         | Target front gates     | 0–12                       |    1 | `1`      |
| `gateWidth`     | Preferred clear width  | 2.4–16 m                   |  0.1 | `4.8`    |
| `gateHeight`    | Preferred clear height | 2.6–10 m                   |  0.1 | `4.2`    |
| `gateSystem`    | Gate leaves            | roller, sectional, folding |    — | `roller` |
| `openGates`     | Open secondary gates   | 0–1                        | 0.01 | `0.5`    |
| `docks`         | Target loading docks   | 0–8                        |    1 | `0`      |
| `dockHeight`    | Platform height        | 0.4–1.35 m                 | 0.01 | `0.84`   |
| `canopy`        | Entrance canopy        | 0–1                        | 0.01 | `0.42`   |
| `bollards`      | Gate guards            | boolean                    |    — | `true`   |
| `hazardStripes` | Warning bands          | 0–1                        | 0.01 | `0.76`   |

## Roof

The ridge direction applies to swept roofs. Radial roofs follow the wall ring. The seam and framing controls govern secondary detail independently of the structural profile.

| Key              | Editor label                   | Domain                                                                            | Step | Default |
| ---------------- | ------------------------------ | --------------------------------------------------------------------------------- | ---: | ------- |
| `roof`           | Roof section                   | auto, flat, gable, shed, folded, sawtooth, monitor, barrel, butterfly, dome, cone |    — | `auto`  |
| `transverseRoof` | Turn ridge across the frontage | boolean                                                                           |    — | `false` |
| `pitch`          | Roof rise                      | 0–1                                                                               | 0.01 | `0.48`  |
| `roofBays`       | Repeated roof bays             | 1–8                                                                               |    1 | `4`     |
| `overhang`       | Eave projection                | 0–1.25 m                                                                          | 0.01 | `0.48`  |
| `skylights`      | Skylight width                 | 0–1                                                                               | 0.01 | `0.48`  |
| `parapet`        | Flat roof parapet              | 0–1                                                                               | 0.01 | `0.45`  |
| `roofSeams`      | Standing seams                 | 0–1                                                                               | 0.01 | `0.6`   |
| `roofVents`      | Vent cowls                     | 0–1                                                                               | 0.01 | `0.36`  |
| `trusses`        | Roof framing                   | 0–1                                                                               | 0.01 | `0.65`  |

## Interior

The switch enables immediate Near generation. Service rooms share the rear approach. Stairs need an upper floor or a gallery. A goods shaft needs two full floors.

| Key             | Editor label                           | Domain                     | Step | Default |
| --------------- | -------------------------------------- | -------------------------- | ---: | ------- |
| `interior`      | Build occupied layout (Near)           | boolean                    |    — | `true`  |
| `serviceRooms`  | Service rooms per floor                | auto, open, single, paired |    — | `auto`  |
| `serviceDepth`  | Preferred room depth                   | 2.4–9 m                    |  0.1 | `4`     |
| `openingWidth`  | Clear service doorway                  | 0.95–1.5 m                 | 0.05 | `1.2`   |
| `stairSide`     | Stair side                             | left, right                |    — | `left`  |
| `stairWidth`    | Flight width                           | 1.05–1.3 m                 | 0.05 | `1.15`  |
| `freightLift`   | Freight shaft between floors           | boolean                    |    — | `true`  |
| `mezzanine`     | Upper service gallery (height ≥ 5.2 m) | boolean                    |    — | `false` |
| `platformDepth` | Gallery depth                          | 1.4–3 m                    |  0.1 | `2.1`   |

## Chimneys

Set the count to zero to omit the entire bank. Height is measured above yard level. Increasing taper narrows the upper rim.

| Key            | Editor label      | Domain                            | Step | Default  |
| -------------- | ----------------- | --------------------------------- | ---: | -------- |
| `stacks`       | Chimney count     | 0–6                               |    1 | `1`      |
| `stackHeight`  | Height above yard | 6–100 m                           |  0.5 | `21`     |
| `stackRadius`  | Flue base radius  | 0.5–4 m                           | 0.05 | `1.2`    |
| `stackTaper`   | Taper             | 0–1                               | 0.01 | `0.36`   |
| `stackBands`   | Flue bands        | 0–12                              |    1 | `4`      |
| `stackCap`     | Chimney rim       | flared, straight, crowned         |    — | `flared` |
| `stackPattern` | Chimney finish    | auto, brick, metal, striped, dark |    — | `auto`   |
| `stackGallery` | Inspection crown  | boolean                           |    — | `true`   |

## Storage

Silos and tanks are independent rows of fixed envelope structures. Counts of zero remove their associated construction.

| Key           | Editor label       | Domain            | Step | Default |
| ------------- | ------------------ | ----------------- | ---: | ------- |
| `silos`       | Silo cells         | 0–10              |    1 | `0`     |
| `siloRadius`  | Cell radius        | 1–6 m             |  0.1 | `2.1`   |
| `siloHeight`  | Cell height        | 5–44 m            |  0.5 | `14`    |
| `siloRoof`    | Silo head          | cone, flat, domed |    — | `cone`  |
| `headhouse`   | Elevator headhouse | 0–1               | 0.01 | `0.5`   |
| `tanks`       | Fixed tanks        | 0–5               |    1 | `0`     |
| `tankRadius`  | Tank radius        | 1–9 m             |  0.1 | `3.5`   |
| `tankHeight`  | Tank height        | 2.5–22 m          |  0.5 | `6`     |
| `tankRibs`    | Tank belt rings    | 0–8               |    1 | `3`     |
| `containment` | Tank bund          | boolean           |    — | `true`  |

## Utilities

The tower is a fixed landmark. Exterior access uses the separate stair control. Pipe count, radius and rack fraction control the rear service line.

| Key              | Editor label         | Domain                               | Step | Default       |
| ---------------- | -------------------- | ------------------------------------ | ---: | ------------- |
| `tower`          | Service tower        | none, lattice, stair, cooling, clock |    — | `none`        |
| `towerHeight`    | Tower height         | 8–96 m                               |  0.5 | `24`          |
| `towerWidth`     | Tower base width     | 3.5–22 m                             |  0.1 | `6`           |
| `towerTiers`     | Tower sections       | 2–10                                 |    1 | `5`           |
| `pipes`          | External pipe runs   | 0–6                                  |    1 | `2`           |
| `pipeRadius`     | Pipe radius          | 0.08–0.5 m                           | 0.01 | `0.19`        |
| `rackHeight`     | Pipe rack elevation  | 0.18–0.85                            | 0.01 | `0.62`        |
| `pipeColour`     | Line identification  | alternating, steel, accent, dark     |    — | `alternating` |
| `rackBracing`    | Rack diagonals       | boolean                              |    — | `true`        |
| `serviceSpacing` | Rear utility setback | 1.8–18 m                             |  0.1 | `3`           |
| `beacons`        | Obstruction lights   | 0–1                                  | 0.01 | `0.6`         |

## Surfaces

The physical wall choice can override the dominant style. Abandonment affects intact stock, paint and lighting. Additional loss controls in Facade allow local damage at low abandonment.

| Key             | Editor label           | Domain                                             | Step | Default |
| --------------- | ---------------------- | -------------------------------------------------- | ---: | ------- |
| `cladding`      | Wall material          | auto, concrete, plaster, brick, stone, metal, wood |    — | `auto`  |
| `roofStock`     | Weather skin           | metal, wood, ceramic, concrete                     |    — | `metal` |
| `technology`    | Exposed technology     | 0–1                                                | 0.01 | `0.38`  |
| `abandonment`   | Abandonment            | 0–1                                                | 0.01 | `0`     |
| `glassOpacity`  | Glass opacity          | 0–1                                                | 0.01 | `0.69`  |
| `wallRoughness` | Wall roughness         | 0–1                                                | 0.01 | `0.75`  |
| `metalness`     | Bare metal response    | 0–1                                                | 0.01 | `0.68`  |
| `lighting`      | Architectural lighting | 0–1                                                | 0.01 | `0.52`  |
| `signalPower`   | Service illumination   | 0–1                                                | 0.01 | `0.55`  |
| `customColours` | Override style colours | boolean                                            |    — | `false` |

## Colours

Enable customColours to expose these controls. The palette uses packed sRGB channels. Changing paint preserves the substance and optical class.

| Key            | Editor label  | Domain     | Step | Default              |
| -------------- | ------------- | ---------- | ---: | -------------------- |
| `wallColour`   | Cladding      | 0–16777215 |    1 | `12236195` (#bab5a3) |
| `roofColour`   | Roof          | 0–16777215 |    1 | `4544870` (#455966)  |
| `trimColour`   | Frames        | 0–16777215 |    1 | `14735037` (#e0d6bd) |
| `panelColour`  | Panel         | 0–16777215 |    1 | `3426646` (#344956)  |
| `accentColour` | Accent        | 0–16777215 |    1 | `15371561` (#ea8d29) |
| `glassColour`  | Glazing       | 0–16777215 |    1 | `2639193` (#284559)  |
| `metalColour`  | Steel         | 0–16777215 |    1 | `9476767` (#909a9f)  |
| `lampColour`   | Service lamps | 0–16777215 |    1 | `16768677` (#ffdea5) |
| `floorColour`  | Deck          | 0–16777215 |    1 | `8748916` (#857f74)  |
