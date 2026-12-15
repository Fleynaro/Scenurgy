# Apartment controls

[Building guide](README.md) · [Source of truth](parameters.ts) · [Examples](examples.ts)

The 99 design fields apply identically to a gallery draft and an Asset SDK assignment. Unspecified values use the defaults below. Real-valued inputs can lie between slider stops. The viewer adds three controls in Representation. `seed` is an integer from 1 to 99,999, `lod` selects near, mid or far, and `cutaway` selects 0 for a closed building or 1–100 for the highest visible floor. The SDK derives its variation from the World seed and the feature address. A build request chooses its own numeric level. Camera cuts only affect the gallery.

## Mass and section

| Key            | Meaning                | Domain                                                           | Default |
| -------------- | ---------------------- | ---------------------------------------------------------------- | ------- |
| `floors`       | Storeys                | 2…100 (integer)                                                  | `5`     |
| `width`        | Section frontage       | 17…44 m                                                          | `21`    |
| `depth`        | Section depth          | 13…30 m                                                          | `14`    |
| `storeyHeight` | Floor to floor         | 2.8…4 m                                                          | `3.05`  |
| `sections`     | Entrance sections      | 1…5 (integer)                                                    | `1`     |
| `footprint`    | Footprint              | bar, ell, u, courtyard, towers, round, oval, soft, zigzag, cross | `bar`   |
| `wingFloors`   | Relative wing height   | 0.2…1                                                            | `0.78`  |
| `asymmetry`    | Stepped skyline        | 0…1                                                              | `0`     |
| `gap`          | Court or tower spacing | 7…36 m                                                           | `14`    |
| `annex`        | Side addition          | none, studio, arcade, wintergarden                               | `none`  |
| `annexHeight`  | Addition height        | 0.1…1                                                            | `0.28`  |
| `annexSpan`    | Addition width         | 4…14 m                                                           | `7`     |

## Floor profile

| Key          | Meaning                     | Domain        | Default |
| ------------ | --------------------------- | ------------- | ------- |
| `taper`      | Taper (+) or flare (−)      | -0.55…0.55    | `0`     |
| `twist`      | Total rotation              | -150…150 °    | `0`     |
| `driftX`     | Roof displacement X         | -6…6 m        | `0`     |
| `driftZ`     | Roof displacement Z         | -6…6 m        | `0`     |
| `setbacks`   | Profile steps               | 0…8 (integer) | `0`     |
| `roundness`  | Soft corners                | 0…1           | `0.56`  |
| `facets`     | Curve segments per quadrant | 2…7 (integer) | `4`     |
| `wave`       | Undulating perimeter        | 0…1           | `0`     |
| `waveCycles` | Undulations                 | 1…6 (integer) | `2`     |
| `ledge`      | Slab projection             | 0…1.6 m       | `0.14`  |

## Style mix

| Key              | Meaning            | Domain | Default |
| ---------------- | ------------------ | ------ | ------- |
| `roman`          | Roman insula       | 0…1    | `0`     |
| `medieval`       | Medieval           | 0…1    | `0`     |
| `gothic`         | Gothic revival     | 0…1    | `0`     |
| `classical`      | Classical          | 0…1    | `0`     |
| `mediterranean`  | Mediterranean      | 0…1    | `0`     |
| `haussmann`      | Haussmann          | 0…1    | `0`     |
| `artNouveau`     | Art Nouveau        | 0…1    | `0`     |
| `artDeco`        | Art Deco           | 0…1    | `0`     |
| `russian`        | Russian revival    | 0…1    | `0`     |
| `alpine`         | Alpine             | 0…1    | `0`     |
| `japanese`       | Japanese           | 0…1    | `0`     |
| `pagoda`         | Pagoda             | 0…1    | `0`     |
| `industrial`     | Industrial loft    | 0…1    | `0`     |
| `constructivism` | Constructivism     | 0…1    | `0`     |
| `streamline`     | Streamline Moderne | 0…1    | `0`     |
| `panel`          | Soviet panel       | 0…1    | `0`     |
| `brutalism`      | Brutalism          | 0…1    | `0`     |
| `modern`         | Contemporary       | 0…1    | `0`     |
| `tropical`       | Tropical           | 0…1    | `0`     |
| `sustainable`    | Green terraces     | 0…1    | `0`     |
| `scifi`          | Science fiction    | 0…1    | `0`     |

## Facade and openings

| Key             | Meaning              | Domain      | Default |
| --------------- | -------------------- | ----------- | ------- |
| `groundUse` | Ground floor use | auto, private, retail, hospitality, lobby, service | `auto` |
| `guestFloors` | Guest floors immediately above the street | 0…99, integer (limited by actual floor count) | `0` |
| `glazing`       | Glazing ratio        | 0…1         | `0.53`  |
| `rhythm`        | Window frequency     | 0…1         | `0.45`  |
| `curtainWall`   | Curtain wall         | 0…1         | `0`     |
| `frameDepth`    | Frame relief         | 0…1         | `0.45`  |
| `mullions`      | Mullion density      | 0…1         | `0.38`  |
| `ornament`      | Ornament             | 0…1         | `0.48`  |
| `bands`         | String courses       | 0…1         | `0.36`  |
| `fins`          | Vertical fins        | 0…1         | `0.12`  |
| `shutters`      | Shutters             | 0…1         | `0`     |
| `wallThickness` | External wall        | 0.18…0.48 m | `0.26`  |
| `doorWidth`     | Entrance clear width | 1.1…1.85 m  | `1.4`   |
| `unfinished` | Fraction of work left (0: finished, 1: foundation only) | 0…1 | `0` |
| `abandonment`   | Abandonment          | 0…1         | `0`     |

## Balconies and bays

| Key            | Meaning              | Domain      | Default |
| -------------- | -------------------- | ----------- | ------- |
| `balconies`    | Balcony frequency    | 0…1         | `0.34`  |
| `balconyDepth` | Balcony projection   | 0.65…2.25 m | `1.2`   |
| `loggias`      | Loggia frequency     | 0…1         | `0.15`  |
| `balconyGlass` | Glass parapets       | 0…1         | `0.18`  |
| `railDensity`  | Railing density      | 0…1         | `0.42`  |
| `bayWindows`   | Bay window frequency | 0…1         | `0.07`  |
| `bayDepth`     | Bay projection       | 0.25…1.2 m  | `0.65`  |

## Roof and terraces

| Key        | Meaning             | Domain                                              | Default |
| ---------- | ------------------- | --------------------------------------------------- | ------- |
| `roof`     | Crown               | auto, hip, flat, mansard, spire, pavilion, sawtooth | `auto`  |
| `pitch`    | Rise                | 0…1                                                 | `0.46`  |
| `overhang` | Overhang            | 0…1                                                 | `0.35`  |
| `parapet`  | Parapet height      | 0…1                                                 | `0.45`  |
| `chimneys` | Chimney density     | 0…1                                                 | `0.2`   |
| `plant`    | Rooftop equipment   | 0…1                                                 | `0.35`  |
| `terraces` | Terraced slab edges | 0…1                                                 | `0`     |
| `antenna`  | Aerial height       | 0…1                                                 | `0`     |
| `dormers`  | Dormer density      | 0…1                                                 | `0.4`   |
| `towerCap` | Crown lantern       | 0…1                                                 | `0`     |
| `solar`    | Solar collectors    | 0…1                                                 | `0`     |

## Interior

| Key                  | Meaning                     | Domain            | Default |
| -------------------- | --------------------------- | ----------------- | ------- |
| `interior`           | Build empty rooms (Near)    | boolean           | `true`  |
| `apartmentsPerFloor` | Flats per section and floor | 2…4 (integer)     | `4`     |
| `roomsPerApartment`  | Rooms per flat              | 1…3 (integer)     | `2`     |
| `hallWidth`          | Public corridor             | 1.5…2.2 m         | `1.8`   |
| `openingWidth`       | Interior door width         | 0.85…1.2 m        | `1`     |
| `partitionThickness` | Partition                   | 0.1…0.18 m        | `0.12`  |
| `roomBias`           | Room size bias              | -1…1              | `0`     |
| `stairWidth`         | Flight width                | 1.05…1.35 m       | `1.15`  |
| `stairSide`          | Stair side                  | left, right       | `left`  |
| `stairFinish`        | Stair finish                | stone, tile, wood | `stone` |
| `elevator`           | Lift shaft                  | boolean           | `true`  |

## Surfaces

| Key             | Meaning                | Domain                                             | Default |
| --------------- | ---------------------- | -------------------------------------------------- | ------- |
| `cladding`      | Wall material          | auto, concrete, plaster, brick, stone, metal, wood | `auto`  |
| `glassOpacity`  | Glass opacity          | 0…1                                                | `0.7`   |
| `wallRoughness` | Wall roughness         | 0…1                                                | `0.77`  |
| `metalness`     | Metal finish           | 0…1                                                | `0.66`  |
| `lighting`      | Architectural lights   | 0…1                                                | `0.35`  |
| `customColours` | Override style colours | boolean                                            | `false` |

## Colours

| Key            | Meaning | Domain                   | Default    |
| -------------- | ------- | ------------------------ | ---------- |
| `wallColour`   | Walls   | sRGB integer, 0–16777215 | `0xe4d5be` |
| `roofColour`   | Roof    | sRGB integer, 0–16777215 | `0x465263` |
| `trimColour`   | Frames  | sRGB integer, 0–16777215 | `0xfff5de` |
| `panelColour`  | Panels  | sRGB integer, 0–16777215 | `0x586574` |
| `accentColour` | Accent  | sRGB integer, 0–16777215 | `0xb64c2c` |
| `glassColour`  | Glass   | sRGB integer, 0–16777215 | `0x345670` |
