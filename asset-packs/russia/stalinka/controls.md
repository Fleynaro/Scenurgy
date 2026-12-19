# Stalinka controls

The [builder](README.md) admits these exact low-level fields. The [schema](parameters.ts) supplies defaults to sparse SDK calls. Models opens the first [preset](gallery.ts), which overrides some values. Representation and Simulation are inspection controls only. Dimensions are metres; colour is a packed sRGB8 integer (shown in hex). Ranges are inclusive, and the last number is the increment.

## Representation

| Wire key | Setting         | Domain (step)  | Default |
| -------- | --------------- | -------------- | ------- |
| `lod`    | Geometry detail | near, mid, far | near    |
| `seed`   | Variation seed  | 1–99999 (1)    | 5356    |

## Footprint and storeys

| Wire key        | Setting                            | Domain (step)     | Default |
| --------------- | ---------------------------------- | ----------------- | ------- |
| `sections`      | Street entrance sections           | 1–5 (1)           | 2       |
| `flankBays`     | Bays each side of entrance         | 1–4 (1)           | 2       |
| `bayWidth`      | Bay rhythm                         | 3–4.8 m (0.05)    | 3.65    |
| `depth`         | Depth of street block              | 10–17 m (0.1)     | 12      |
| `floors`        | Storeys including shops            | 2–9 (1)           | 5       |
| `storeyHeight`  | Upper storey                       | 3–4.5 m (0.05)    | 3.45    |
| `groundHeight`  | Ground storey                      | 3.3–6 m (0.05)    | 4.2     |
| `plinth`        | Threshold above grade              | 0.15–1.2 m (0.05) | 0.45    |
| `endBays`       | Stacks on exposed ends             | 2–4 (1)           | 3       |
| `corner`        | Return at street end               | left, right, none | left    |
| `pavilionBays`  | Corner width in bays               | 2–5 (1)           | 3       |
| `extraFloors`   | Storeys above corner               | 0–3 (1)           | 1       |
| `wingBays`      | Extra return length in bays        | 0–12 (1)          | 5       |
| `projection`    | Entrance risalit depth             | 0–0.78 m (0.01)   | 0.27    |
| `bayStart`      | Projected window stack from storey | 1–10 (1)          | 3       |
| `bayProjection` | Faceted bay depth                  | 0–0.87 m (0.01)   | 0       |
| `baySpacing`    | Faceted stack spacing              | 2–8 (1)           | 4       |

## Masonry and orders

| Wire key       | Setting                              | Domain (step)         | Default |
| -------------- | ------------------------------------ | --------------------- | ------- |
| `finish`       | Upper facing                         | plaster, brick, stone | plaster |
| `baseFinish`   | Lower facing                         | plaster, stone, brick | plaster |
| `baseFloors`   | Lower colour storeys                 | 0–6 (1)               | 1       |
| `rusticated`   | Storeys with ashlar joints           | 0–6 (1)               | 1       |
| `courses`      | Courses per rusticated storey        | 4–13 (1)              | 9       |
| `joint`        | Rustication groove                   | 0–0.045 m (0.001)     | 0.024   |
| `crossJoints`  | Vertical staggered joints            | 0–1 (0.01)            | 0.64    |
| `quoinWidth`   | Alternating corner blocks            | 0–0.65 m (0.01)       | 0.44    |
| `belt`         | String course at base transition     | 0–0.5 m (0.01)        | 0.25    |
| `upperBelt`    | Frieze below upper order             | 0–0.3 m (0.01)        | 0.12    |
| `upperFloors`  | Upper order storeys                  | 0–4 (1)               | 1       |
| `orderSpacing` | Pilaster interval in bays · zero off | 0–6 (1)               | 0       |
| `orderHeight`  | Pilaster height in storeys           | 1–9 (1)               | 3       |
| `orderInset`   | Plain storeys over pilaster          | 0–3 (1)               | 1       |
| `pilaster`     | Pilaster width                       | 0.2–0.8 m (0.01)      | 0.48    |
| `relief`       | Pilaster projection                  | 0.06–0.32 m (0.01)    | 0.19    |
| `flutes`       | Fillets per shaft                    | 0–5 (1)               | 2       |
| `capital`      | Capital spread                       | 0–1 (0.01)            | 0.74    |
| `drainpipes`   | Street downpipes                     | 0–1 (0.01)            | 0.8     |

## Windows and portals

| Wire key        | Setting                              | Domain (step)       | Default |
| --------------- | ------------------------------------ | ------------------- | ------- |
| `openingWidth`  | Upper opening width                  | 0.96–2.3 m (0.01)   | 1.46    |
| `openingHeight` | Upper opening height                 | 1.4–2.7 m (0.01)    | 1.95    |
| `sill`          | Window sill height                   | 0.56–1.13 m (0.01)  | 0.79    |
| `reveal`        | Glass recess                         | 0.08–0.24 m (0.01)  | 0.16    |
| `frame`         | Joinery width                        | 0.04–0.11 m (0.001) | 0.074   |
| `replacement`   | Replaced sash proportion             | 0–1 (0.01)          | 0.7     |
| `triple`        | Three-light proportion               | 0–1 (0.01)          | 0.18    |
| `fanlights`     | Transom proportion                   | 0–1 (0.01)          | 0.92    |
| `transom`       | Transom height fraction              | 0.15–0.45 (0.01)    | 0.29    |
| `shopRate`      | Street display window fraction       | 0–1 (0.01)          | 0.72    |
| `shopWidth`     | Display window / bay                 | 0.46–0.85 (0.01)    | 0.68    |
| `shopLights`    | Shop vertical lights                 | 2–5 (1)             | 3       |
| `surround`      | Window moulding                      | 0–0.19 m (0.005)    | 0.085   |
| `hoodSpacing`   | Pediment interval in bays · zero off | 0–8 (1)             | 2       |
| `hoodStart`     | Lowest pediment storey               | 1–12 (1)            | 3       |
| `hoodEnd`       | Highest pediment storey              | 1–12 (1)            | 5       |
| `hoodRise`      | Window pediment rise                 | 0–0.64 m (0.01)     | 0.34    |
| `hoodRound`     | Raked to curved pediment             | 0–1 (0.01)          | 0       |
| `keystone`      | Keystone depth                       | 0–1 (0.01)          | 0.31    |
| `doorWidth`     | Double leaf clear width              | 1.22–2.2 m (0.01)   | 1.69    |
| `doorHeight`    | Entry leaf height                    | 2.08–2.85 m (0.01)  | 2.37    |
| `arch`          | Portal fanlight rise                 | 0–1.22 m (0.01)     | 0.83    |
| `jamb`          | Portal jamb width                    | 0.12–0.36 m (0.01)  | 0.24    |
| `landing`       | Stoop run                            | 1.18–2 m (0.01)     | 1.31    |
| `tread`         | Stair run                            | 0.26–0.45 m (0.01)  | 0.33    |
| `step`          | Maximum stair rise                   | 0.12–0.2 m (0.01)   | 0.16    |

## Balconies and porticoes

| Wire key       | Setting                          | Domain (step)      | Default |
| -------------- | -------------------------------- | ------------------ | ------- |
| `stackSpacing` | Spacing from centre · zero off   | 0–6 (1)            | 2       |
| `stackOffset`  | First stack from axis            | 0–4 (1)            | 1       |
| `startFloor`   | First balcony storey             | 2–10 (1)           | 2       |
| `endFloor`     | Last balcony storey              | 2–12 (1)           | 5       |
| `interval`     | Every Nth storey                 | 1–4 (1)            | 2       |
| `streetRate`   | Front stack density              | 0–1 (0.01)         | 0.89    |
| `yardRate`     | Yard stack density               | 0–1 (0.01)         | 0.25    |
| `balconyWidth` | Slab / bay                       | 0.52–0.92 (0.01)   | 0.68    |
| `cantilever`   | Slab projection                  | 0.48–1.55 m (0.01) | 0.94    |
| `railHeight`   | Rail height                      | 0.82–1.21 m (0.01) | 0.98    |
| `stoneRails`   | Cast balustrade fraction         | 0–1 (0.01)         | 0.36    |
| `spindles`     | Spindles across front            | 6–18 (1)           | 11      |
| `brackets`     | Supporting console drop          | 0–0.63 m (0.01)    | 0.41    |
| `portico`      | Giant columns on accented stacks | 0–1 (0.01)         | 0.9     |
| `porticoSpan`  | Column height in floors          | 1–4 (1)            | 2       |

## Crown and roof

| Wire key      | Setting                       | Domain (step)      | Default |
| ------------- | ----------------------------- | ------------------ | ------- |
| `cornice`     | Main cornice projection       | 0.16–0.89 m (0.01) | 0.53    |
| `dentilPitch` | Dentil spacing · zero off     | 0–0.9 m (0.01)     | 0.44    |
| `attic`       | Parapet upstand               | 0.12–0.86 m (0.01) | 0.34    |
| `gableHeight` | Attic pavilion height         | 0–3.7 m (0.01)     | 0       |
| `gableWidth`  | Attic pavilion span in bays   | 1–2.8 (0.1)        | 2       |
| `gableRound`  | Attic raked to segmental      | 0–1 (0.01)         | 1       |
| `balustrade`  | Corner roof balustrade height | 0–1.1 m (0.01)     | 0.71    |
| `roof`        | Roof profile                  | hip, flat, gable   | hip     |
| `pitch`       | Pitch                         | 6–27 ° (1)         | 12      |
| `chimneys`    | Stacks per roof               | 0–9 (1)            | 3       |
| `chimneyRise` | Stack rise above roof         | 0.58–1.9 m (0.01)  | 0.91    |

## Wear and repairs

| Wire key    | Setting             | Domain (step) | Default |
| ----------- | ------------------- | ------------- | ------- |
| `age`       | Pigment fading      | 0–1 (0.01)    | 0.27    |
| `grime`     | Surface deposits    | 0–1 (0.01)    | 0.19    |
| `wear`      | Finish erosion      | 0–1 (0.01)    | 0.24    |
| `repairs`   | Plaster repairs     | 0–1 (0.01)    | 0.11    |
| `scatter`   | Pigment variation   | 0–1 (0.01)    | 0.19    |
| `rust`      | Metal oxidation     | 0–1 (0.01)    | 0.23    |
| `glassHaze` | Glass contamination | 0–1 (0.01)    | 0.14    |
| `roughness` | Wall roughness      | 0.42–1 (0.01) | 0.82    |

## Palette

| Wire key       | Setting              | Domain (step)  | Default |
| -------------- | -------------------- | -------------- | ------- |
| `wallColour`   | Main wall            | 0–0xffffff (1) | #f1ad48 |
| `baseColour`   | Lower order          | 0–0xffffff (1) | #eeb566 |
| `upperColour`  | Upper order          | 0–0xffffff (1) | #f1ad48 |
| `stoneColour`  | Cut stone            | 0–0xffffff (1) | #e8dbc4 |
| `trimColour`   | Cornice and moulding | 0–0xffffff (1) | #ffefcf |
| `plinthColour` | Stone plinth         | 0–0xffffff (1) | #6c5148 |
| `frameColour`  | Repainted frames     | 0–0xffffff (1) | #efe6d5 |
| `timberColour` | Original joinery     | 0–0xffffff (1) | #795641 |
| `glassColour`  | Glazing              | 0–0xffffff (1) | #526773 |
| `railColour`   | Ironwork             | 0–0xffffff (1) | #423839 |
| `roofColour`   | Roof sheet           | 0–0xffffff (1) | #706e67 |
| `metalColour`  | Downpipes and coping | 0–0xffffff (1) | #6e6054 |
| `doorColour`   | Entry door           | 0–0xffffff (1) | #624037 |

## Simulation

| Wire key       | Setting      | Domain (step) | Default |
| -------------- | ------------ | ------------- | ------- |
| `destructible` | Destructible | boolean       | false   |

The boolean `interior` defaults to false. See [occupied masonry blocks](README.md#occupied-masonry-blocks)
for the relationship between shop frontage, stair pitch and return wings.
