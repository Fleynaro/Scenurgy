# Commercial controls

[Building guide](README.md) · [Input contract](parameters.ts) · [Presets](examples.ts)

The 125 design fields below apply to Asset SDK parameters and gallery drafts. The range limits are inclusive. Slider steps are for editing. Counts, packed colours and booleans are discrete. The model translator uses the same keys and validates the complete draft after each patch.

The gallery adds three fields under Representation. `lod` selects near, mid or far. `cutaway` takes a one-based floor from 1 to 120, or 0 for the exterior. `seed` takes an integer from 1 to 99,999. SDK callers select a numeric level and supply the world seed and feature identity separately. Never include these three gallery controls in construction parameters.

## Use and dimensions

| Key             | Meaning               | Domain                                                                                                    | Editor step | Default  |
| --------------- | --------------------- | --------------------------------------------------------------------------------------------------------- | ----------- | -------- |
| `purpose`       | Building use          | office, bank, mall, shop, hotel, civic, museum, market, station, library, exhibition, theatre, laboratory, sports | —           | `office` |
| `width`         | Frontage per tower    | 22…86 m                                                                                                   | 0.1         | `30`     |
| `depth`         | Depth per tower       | 18…86 m                                                                                                   | 0.1         | `22`     |
| `floors`        | Storeys               | 1…120                                                                                                     | 1           | `3`      |
| `storeyHeight`  | Floor to floor        | 3.2…5 m                                                                                                   | 0.05        | `3.8`    |
| `wallThickness` | Exterior skin         | 0.18…0.48 m                                                                                               | 0.01        | `0.26`   |
| `doorWidth`     | Public entrance width | 1.4…3.2 m                                                                                                 | 0.05        | `2.4`    |
| `luxury`        | Luxury                | 0…1                                                                                                       | 0.01        | `0.36`   |
| `technology`    | Technology            | 0…1                                                                                                       | 0.01        | `0.4`    |
| `abandonment`   | Abandonment           | 0…1                                                                                                       | 0.01        | `0`      |

## Covered market

The inspector exposes these fields when `purpose = market`, `floors = 1`, `towers = 1` and `composition = linear`. An enclosed market uses the ordinary wall and roof controls. Choose one of the two open sections for four trading banks and two crossing public walks. The transverse street is always 3.2 m clear.

| Key | Label | Domain | Step | Default |
| --- | --- | --- | --- | --- |
| `marketRoof` | Trading hall section | enclosed, monitor, butterfly | — | `enclosed` |
| `marketRise` | Canopy rise | 0.9…4.2 m | 0.05 | `2.4` |
| `marketAisle` | Clear market street | 3.2…6 m | 0.1 | `4.8` |
| `marketBays` | Stalls per bank (space permitting) | 1…5 | 1 | `3` |
| `marketGoods` | Vendor district | mixed, fresh, craft | — | `mixed` |
| `marketLoad` | Stocked displays | 0…1 | 0.01 | `0.9` |

The [crossing plan](passage.ts) sets the number of bays from the available depth, allowing at least 2.25 m of frontage per bay. At Near with Interior enabled, set Cutaway storey to 1 to lift the canopy and inspect the circulation. Turning off Interior removes the entry ports but preserves the exposed street stock.

## Sports hall

Select `purpose = sports`, `floors = 1`, `towers = 1`, `composition = linear`. One double-height playing volume meets a one-storey club wing. Multi-storey and multi-wing programmes use the normal programmable campus instead. The clear door stays centred on the public walk even when the wing slides. The editor's Interior switch adds practice markings, backboards and rings in Near. A cut removes the sports roof without removing the adjoining entrance canopy.

| Key | Meaning | Range | Step | Default |
| --- | --- | --- | --- | --- |
| `sportRoof` | Court profile | vault, northlight | — | `vault` |
| `sportRise` | Crown above eaves | 1…5 m | 0.05 | `2.55` |
| `highLights` | High daylight aperture | 0…1 | 0.01 | `0.66` |
| `clubInset` | Fraction of court frontage used by the low wing | 0.5…0.9 | 0.01 | `0.67` |
| `clubOffset` | Wing bias along local X | −1…1 | 0.01 | `0.6` |

## Wings and bridges

| Key                | Meaning                    | Domain               | Editor step | Default  |
| ------------------ | -------------------------- | -------------------- | ----------- | -------- |
| `composition`      | Plan composition           | linear, ell, u, comb | —           | `linear` |
| `towers`           | Tower count (minimum)      | 1…5                  | 1           | `1`      |
| `gap`              | Clearance between towers   | 5…38 m               | 0.5         | `9`      |
| `asymmetry`        | Height loss across the row | 0…0.85               | 0.01        | `0`      |
| `returnDepth`      | Rear wing extension        | 0.1…2 ×              | 0.05        | `0.85`   |
| `podiumFloors`     | Shared podium levels       | 0…8                  | 1           | `0`      |
| `podiumProjection` | Podium apron               | 0…9 m                | 0.1         | `2`      |
| `bridges`          | Skybridges per pair        | 0…5                  | 1           | `0`      |
| `bridgeLevel`      | Skybridge elevation        | 0…1                  | 0.01        | `0.63`   |
| `bridgeWidth`      | Skybridge width            | 4…9 m                | 0.1         | `4.8`    |
| `bridgeTruss`      | Bridge lattice             | 0…1                  | 0.01        | `0.55`   |

## Storey profile

| Key           | Meaning                   | Domain                                               | Editor step | Default     |
| ------------- | ------------------------- | ---------------------------------------------------- | ----------- | ----------- |
| `footprint`   | Tower section             | rectangle, polygon, round, oval, soft, chamfer, lens | —           | `rectangle` |
| `facets`      | Facets per quadrant       | 2…7                                                  | 1           | `3`         |
| `roundness`   | Corner curvature          | 0…1                                                  | 0.01        | `0.6`       |
| `taper`       | Taper (+) or flare (−)    | -0.65…0.65                                           | 0.01        | `0`         |
| `twist`       | Twist                     | -225…225 °                                           | 0.5         | `0`         |
| `driftX`      | Lean across frontage      | -22…22 m                                             | 0.1         | `0`         |
| `driftZ`      | Lean along depth          | -22…22 m                                             | 0.1         | `0`         |
| `setbacks`    | Discrete setback stages   | 0…12                                                 | 1           | `0`         |
| `wave`        | Floor undulation          | 0…1                                                  | 0.01        | `0`         |
| `waveCycles`  | Wave cycles               | 1…7                                                  | 1           | `2`         |
| `belly`       | Mid-height bulge or pinch | -1…1                                                 | 0.01        | `0`         |
| `cantilever`  | Alternating cantilever    | -8…8 m                                               | 0.1         | `0`         |
| `blockFloors` | Cantilever group height   | 1…12                                                 | 1           | `3`         |
| `mirror`      | Mirror alternate towers   | true, false                                          | —           | `true`      |
| `ledge`       | Slab projection           | 0…1.8 m                                              | 0.02        | `0.12`      |
| `terraces`    | Terrace ribbons           | 0…1                                                  | 0.01        | `0`         |

## Style mix

| Key              | Meaning              | Domain | Editor step | Default |
| ---------------- | -------------------- | ------ | ----------- | ------- |
| `roman`          | Ancient Rome         | 0…1    | 0.01        | `0`     |
| `medieval`       | Medieval             | 0…1    | 0.01        | `0`     |
| `gothic`         | Gothic               | 0…1    | 0.01        | `0`     |
| `renaissance`    | Renaissance          | 0…1    | 0.01        | `0`     |
| `baroque`        | Baroque              | 0…1    | 0.01        | `0`     |
| `neoclassical`   | Neoclassical         | 0…1    | 0.01        | `0`     |
| `oriental`       | Islamic geometric    | 0…1    | 0.01        | `0`     |
| `japanese`       | Japanese             | 0…1    | 0.01        | `0`     |
| `artNouveau`     | Art Nouveau          | 0…1    | 0.01        | `0`     |
| `artDeco`        | Art Deco             | 0…1    | 0.01        | `0`     |
| `industrial`     | Industrial           | 0…1    | 0.01        | `0`     |
| `constructivism` | Constructivism       | 0…1    | 0.01        | `0`     |
| `streamline`     | Streamline Moderne   | 0…1    | 0.01        | `0`     |
| `brutalism`      | Brutalism            | 0…1    | 0.01        | `0`     |
| `modern`         | International modern | 0…1    | 0.01        | `0`     |
| `tropical`       | Tropical             | 0…1    | 0.01        | `0`     |
| `highTech`       | High tech            | 0…1    | 0.01        | `0`     |
| `parametric`     | Parametric           | 0…1    | 0.01        | `0`     |
| `eco`            | Bioclimatic          | 0…1    | 0.01        | `0`     |
| `scifi`          | Science fiction      | 0…1    | 0.01        | `0`     |

## Facade and entrances

| Key           | Meaning                | Domain                                         | Editor step | Default |
| ------------- | ---------------------- | ---------------------------------------------- | ----------- | ------- |
| `groundUse` | Ground floor use | auto, private, retail, hospitality, lobby, service | — | `auto` |
| `tenant` | Street tenant | auto, bakery, books, market, deli, cafe, bistro, diner, grill | — | `auto` |
| `galleryVeil` | Gallery screen relief | 0…1 | 0.01 | `0` |
| `glazing`     | Window area            | 0…1                                            | 0.01        | `0.65`  |
| `rhythm`      | Bay frequency          | 0…1                                            | 0.01        | `0.5`   |
| `curtainWall` | Continuous glazing     | 0…1                                            | 0.01        | `0.25`  |
| `windowStyle` | Window profile         | auto, punched, ribbon, arched, lancet, lattice | —           | `auto`  |
| `frameDepth`  | Frame relief           | 0…1                                            | 0.01        | `0.4`   |
| `mullions`    | Glazing bar density    | 0…1                                            | 0.01        | `0.35`  |
| `storefront`  | Street display glazing | 0…1                                            | 0.01        | `0.6`   |
| `signage`     | Entrance sign          | 0…1                                            | 0.01        | `0.5`   |
| `canopy`      | Entrance canopy        | 0…1                                            | 0.01        | `0.45`  |
| `awnings`     | Shop awnings           | 0…1                                            | 0.01        | `0`     |
| `columns`     | Colonnade              | 0…1                                            | 0.01        | `0`     |
| `ornament`    | Architectural ornament | 0…1                                            | 0.01        | `0.45`  |
| `bands`       | String courses         | 0…1                                            | 0.01        | `0.35`  |
| `fins`        | Sun fins               | 0…1                                            | 0.01        | `0.12`  |
| `bracing`     | Exposed diagonal truss | 0…1                                            | 0.01        | `0`     |
| `screens`     | Sun screens            | 0…1                                            | 0.01        | `0`     |

The tenant belongs to an occupied ground-floor entrance. A bakery, bookshop, market or deli requires retail; a cafe, bistro, diner or grill requires hospitality. Auto or an incompatible name selects a compatible tenant by entrance seed. The enterprise is a visual programme, not an operating or enterable shop. The host purpose continues to supply the room use on upper storeys. Zero signage means no lettering. Gallery relief instead follows upper-level apertures: zero restores the normal shading system and higher values narrow the openings and raise the lips. The screen never occupies a bridge abutment.

## Roof and terraces

| Key              | Meaning              | Domain                                                                        | Editor step | Default |
| ---------------- | -------------------- | ----------------------------------------------------------------------------- | ----------- | ------- |
| `roof`           | Roof profile         | auto, flat, pediment, pavilion, mansard, dome, vault, pyramid, stepped, spire | —           | `auto`  |
| `pitch`          | Crown rise           | 0…1                                                                           | 0.01        | `0.45`  |
| `overhang`       | Cornice projection   | 0…1                                                                           | 0.01        | `0.25`  |
| `parapet`        | Parapet height       | 0…1                                                                           | 0.01        | `0.38`  |
| `crownSpan`      | Crown spread         | 0…1                                                                           | 0.01        | `0.77`  |
| `roofGlazing`    | Glazed roof coverage | 0…1                                                                           | 0.01        | `0.78`  |
| `roofRibs`       | Roof rib density     | 0…1                                                                           | 0.01        | `0.5`   |
| `roofTiers`      | Crown tiers          | 1…5                                                                           | 1           | `3`     |
| `lantern`        | Roof lantern         | 0…1                                                                           | 0.01        | `0`     |
| `rooftopTerrace` | Roof terrace         | 0…1                                                                           | 0.01        | `0`     |
| `plant`          | Mechanical plant     | 0…1                                                                           | 0.01        | `0`     |
| `solar`          | Solar array          | 0…1                                                                           | 0.01        | `0`     |
| `antenna`        | Aerial height        | 0…1                                                                           | 0.01        | `0`     |

## Interior

| Key                  | Meaning                        | Domain                                    | Editor step | Default |
| -------------------- | ------------------------------ | ----------------------------------------- | ----------- | ------- |
| `interior`           | Build empty interiors (Near)   | true, false                               | —           | `true`  |
| `plan`               | Floor layout                   | auto, paired, open, arcade, suites, mixed | —           | `auto`  |
| `roomsPerWing`       | Rooms per bank                 | 1…3                                       | 1           | `2`     |
| `openingWidth`       | Room opening                   | 0.9…1.7 m                                 | 0.05        | `1.3`   |
| `partitionThickness` | Partition thickness            | 0.1…0.18 m                                | 0.01        | `0.14`  |
| `roomBias`           | Larger rooms towards perimeter | -1…1                                      | 0.01        | `0`     |
| `hallWidth`          | Public aisle width             | 3.6…4.8 m                                 | 0.05        | `3.6`   |
| `stairWidth`         | Flight width                   | 1.1…1.55 m                                | 0.05        | `1.3`   |
| `stairSide`          | Stair side                     | left, right                               | —           | `left`  |
| `stairFinish`        | Stair finish                   | stone, tile, wood                         | —           | `stone` |
| `elevator`           | Lift shaft                     | true, false                               | —           | `true`  |
| `atrium`             | Multi-storey atrium            | true, false                               | —           | `false` |
| `atriumSize`         | Atrium expansion               | 0…1                                       | 0.01        | `0.5`   |

## Surfaces

| Key             | Meaning                | Domain                                             | Editor step | Default |
| --------------- | ---------------------- | -------------------------------------------------- | ----------- | ------- |
| `cladding`      | Wall material          | auto, concrete, plaster, brick, stone, metal, wood | —           | `auto`  |
| `glassOpacity`  | Glass opacity          | 0.05…1                                             | 0.01        | `0.75`  |
| `wallRoughness` | Wall roughness         | 0…1                                                | 0.01        | `0.65`  |
| `metalness`     | Metal finish           | 0…1                                                | 0.01        | `0.66`  |
| `lighting`      | Architectural lights   | 0…1                                                | 0.01        | `0.52`  |
| `customColours` | Override style colours | true, false                                        | —           | `false` |

## Colours

| Key            | Meaning | Domain                  | Editor step | Default    |
| -------------- | ------- | ----------------------- | ----------- | ---------- |
| `wallColour`   | Walls   | sRGB integer 0…16777215 | 1           | `0xe4d5be` |
| `roofColour`   | Roof    | sRGB integer 0…16777215 | 1           | `0x465263` |
| `trimColour`   | Frames  | sRGB integer 0…16777215 | 1           | `0xfff5de` |
| `panelColour`  | Panels  | sRGB integer 0…16777215 | 1           | `0x586574` |
| `accentColour` | Accent  | sRGB integer 0…16777215 | 1           | `0xb64c2c` |
| `glassColour`  | Glass   | sRGB integer 0…16777215 | 1           | `0x345670` |
