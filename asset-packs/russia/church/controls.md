# Orthodox church controls

[Church builder](README.md) · [Schema](parameters.ts) · [Examples](gallery.ts)

All entries are editable. Distances are in metres, counts are integral, colours are opaque sRGB swatches. Fractions have no units. A count with endpoints 0 and 1 is an installation switch. Geometry and material quality are independent Models controls.

## Representation

| Parameter | Meaning         | Default | Domain            |
| --------- | --------------- | ------- | ----------------- |
| `lod`     | Geometry detail | `near`  | near, mid, far    |
| `seed`    | Variation seed  | `1824`  | 1 … 99999; step 1 |

## Plan and annexes

| Parameter    | Meaning                           | Default | Domain                 |
| ------------ | --------------------------------- | ------- | ---------------------- |
| `width`      | Nave width                        | `31`    | 6 … 50 m; step 0.25    |
| `depth`      | Nave length                       | `29`    | 6 … 54 m; step 0.25    |
| `height`     | Wall height above threshold       | `19`    | 5 … 38 m; step 0.25    |
| `plinth`     | Threshold above grade             | `1.2`   | 0.2 … 4.8 m; step 0.1  |
| `bays`       | Bays on either side of portal     | `2`     | 0 … 4; step 1          |
| `sideBays`   | Bays along nave                   | `5`     | 1 … 9; step 1          |
| `apsePairs`  | Flanking pairs of apses           | `1`     | 0 … 2; step 1          |
| `apseSpan`   | East apses / nave width           | `0.69`  | 0 … 1; step 0.01       |
| `apseHeight` | Apses / wall height               | `0.57`  | 0.36 … 0.86; step 0.01 |
| `apseRun`    | Projection / apse radius          | `0.96`  | 0.45 … 1.45; step 0.01 |
| `wingSide`   | Side of daughter church           | `left`  | left, right            |
| `wingScale`  | Daughter church / nave · zero off | `0`     | 0 … 0.9; step 0.01     |
| `linkLength` | Length of low connecting wing     | `14`    | 5 … 36 m; step 0.5     |
| `linkWidth`  | Width of low connecting wing      | `6`     | 3 … 11 m; step 0.25    |
| `wingShift`  | Offset of connecting axis         | `0`     | -1 … 1; step 0.01      |
| `linkRise`   | Connecting wing / wall height     | `0.44`  | 0.25 … 0.7; step 0.01  |

## Bays and approaches

| Parameter       | Meaning                          | Default | Domain                   |
| --------------- | -------------------------------- | ------- | ------------------------ |
| `bayRise`       | Curved gables / bay width        | `0.43`  | 0 … 0.65; step 0.01      |
| `ogive`         | Point on arches                  | `0.12`  | 0 … 1; step 0.01         |
| `pediment`      | Triangular pediment rise / width | `0`     | 0 … 0.34; step 0.01      |
| `portico`       | Portico depth · zero off         | `0`     | 0 … 4 m; step 0.1        |
| `terrace`       | Arcade terrace depth · zero off  | `0`     | 0 … 6 m; step 0.1        |
| `arcadeBays`    | Vaults across terrace            | `7`     | 3 … 11; step 1           |
| `lateralStairs` | Run steps along facade           | `0`     | 0 … 1; step 1            |
| `step`          | Maximum riser                    | `0.16`  | 0.12 … 0.22 m; step 0.01 |
| `eaves`         | Roof overhang                    | `0.35`  | 0.1 … 0.7 m; step 0.01   |
| `hipRise`       | Roof rise / narrow side          | `0.045` | 0.01 … 0.25; step 0.005  |
| `pilaster`      | Pier width / bay                 | `0.14`  | 0.05 … 0.24; step 0.001  |
| `relief`        | Engaged pier projection          | `0.26`  | 0.08 … 0.52 m; step 0.01 |
| `arcature`      | Blind arches over clear bays     | `3`     | 0 … 8; step 1            |
| `dentils`       | Dentils between piers            | `6`     | 0 … 12; step 1           |
| `courses`       | Raised mouldings per portal      | `3`     | 1 … 5; step 1            |
| `windows`       | Arched light / bay width         | `0.31`  | 0.16 … 0.63; step 0.01   |
| `windowRise`    | Glazed height / wall             | `0.37`  | 0.24 … 0.58; step 0.01   |
| `lights`        | Lights per nave bay              | `2`     | 1 … 3; step 1            |
| `mullions`      | Vertical bars per light          | `1`     | 0 … 4; step 1            |
| `grille`        | Horizontal glazing bars          | `4`     | 0 … 8; step 1            |
| `oculus`        | Upper oculus / bay width         | `0.31`  | 0 … 0.62; step 0.01      |
| `roundels`      | Oculus above every bay           | `0`     | 0 … 1; step 1            |
| `mural`         | Painted lunette coverage         | `0`     | 0 … 1; step 0.01         |
| `doorWidth`     | Requested double leaf width      | `3.6`   | 1.1 … 5 m; step 0.01     |
| `doorHeight`    | Door rise to spring              | `4`     | 2 … 6 m; step 0.01       |

## Drums and cupolas

| Parameter      | Meaning                            | Default | Domain                  |
| -------------- | ---------------------------------- | ------- | ----------------------- |
| `radius`       | Central drum radius / short side   | `0.198` | 0.1 … 0.38; step 0.001  |
| `drum`         | Drum height in radii               | `1.18`  | 0.45 … 3.2; step 0.01   |
| `faces`        | Drum facets                        | `16`    | 8 … 24; step 1          |
| `drumLights`   | Drum light / facet width           | `0.49`  | 0.15 … 0.72; step 0.01  |
| `tiers`        | Receding octagons under drum       | `0`     | 0 … 3; step 1           |
| `tierHeight`   | Octagon height / central radius    | `1.14`  | 0.55 … 2.15; step 0.01  |
| `crownHeight`  | Cap height in radii                | `1.43`  | 0.78 … 2.3; step 0.01   |
| `bulge`        | Onion swelling                     | `0.31`  | 0 … 1; step 0.01        |
| `point`        | Helm to ogee cap                   | `0.75`  | 0 … 1; step 0.01        |
| `ribs`         | Raised standing ribs · zero smooth | `24`    | 0 … 32; step 1          |
| `lantern`      | Upper lantern and finial onion     | `0`     | 0 … 1; step 0.01        |
| `cross`        | Cross height / radius              | `0.73`  | 0.25 … 1.55; step 0.01  |
| `bars`         | Transverse bars on cross           | `3`     | 1 … 3; step 1           |
| `corners`      | Corner cupolas                     | `4`     | 0 … 4; step 1           |
| `inset`        | Corner set-in / short side         | `0.17`  | 0.12 … 0.32; step 0.001 |
| `cornerRadius` | Companion drum / central drum      | `0.34`  | 0.24 … 1.15; step 0.01  |
| `cornerHeight` | Corner drum height in radii        | `2.15`  | 0.75 … 4; step 0.01     |
| `cornerBells`  | Open bell stages on corners        | `1`     | 0 … 1; step 1           |
| `stars`        | Gilt stars per course              | `0`     | 0 … 18; step 1          |

## West belfry

| Parameter     | Meaning                          | Default | Domain                 |
| ------------- | -------------------------------- | ------- | ---------------------- |
| `towerWidth`  | West bell tower width · zero off | `0`     | 0 … 13 m; step 0.25    |
| `towerRise`   | West tower to belfry             | `21`    | 6 … 48 m; step 0.25    |
| `towerGap`    | Tower to nave                    | `0`     | 0 … 23 m; step 0.25    |
| `gallery`     | Join offset belfry with hall     | `1`     | 0 … 1; step 1          |
| `bellHeight`  | Belfry rise / base width         | `0.68`  | 0.45 … 1.14; step 0.01 |
| `towerTaper`  | Crown shaft / base               | `0.73`  | 0.55 … 0.89; step 0.01 |
| `towerStages` | Shaft stages                     | `2`     | 1 … 3; step 1          |
| `bellScale`   | Bell / opening                   | `0.76`  | 0.48 … 0.87; step 0.01 |

## Material and weathering

| Parameter      | Meaning                  | Default   | Domain                |
| -------------- | ------------------------ | --------- | --------------------- |
| `finish`       | Wall stock               | `stone`   | stone, plaster, brick |
| `age`          | Pigment fading           | `0.09`    | 0 … 1; step 0.01      |
| `grime`        | Pollution deposits       | `0.11`    | 0 … 1; step 0.01      |
| `wear`         | Local finish erosion     | `0.12`    | 0 … 1; step 0.01      |
| `rust`         | Metal oxidation          | `0.08`    | 0 … 1; step 0.01      |
| `cracks`       | Cracked wall fraction    | `0`       | 0 … 1; step 0.01      |
| `glassHaze`    | Glass haze               | `0.1`     | 0 … 1; step 0.01      |
| `broken`       | Missing glazing fraction | `0`       | 0 … 1; step 0.01      |
| `gilt`         | Leaf metallic response   | `0.9`     | 0 … 1; step 0.01      |
| `roughness`    | Wall roughness           | `0.75`    | 0.4 … 1; step 0.01    |
| `wallColour`   | Wall field               | `#e4dfd1` | #000000 … #ffffff     |
| `trimColour`   | Mouldings                | `#f6f1de` | #000000 … #ffffff     |
| `plinthColour` | Foundation and stair     | `#928579` | #000000 … #ffffff     |
| `stoneColour`  | Door surround            | `#e6ddc5` | #000000 … #ffffff     |
| `glassColour`  | Window glass             | `#415363` | #000000 … #ffffff     |
| `frameColour`  | Window iron              | `#504941` | #000000 … #ffffff     |
| `roofColour`   | Roof sheet               | `#625452` | #000000 … #ffffff     |
| `doorColour`   | Oak doors                | `#623523` | #000000 … #ffffff     |
| `giltColour`   | Gilding                  | `#ffbe3c` | #000000 … #ffffff     |
| `crownColour`  | Main cap                 | `#ffbc33` | #000000 … #ffffff     |
| `sideColour`   | Satellite caps           | `#f7b83a` | #000000 … #ffffff     |
| `muralColour`  | Lunette ground           | `#587588` | #000000 … #ffffff     |

## Simulation

| Parameter      | Meaning      | Default | Domain      |
| -------------- | ------------ | ------- | ----------- |
| `destructible` | Destructible | `false` | false, true |

Optional `interior` defaults to false. See [occupied sanctuary](README.md#occupied-sanctuary) for the fitted dimensions and clearances.
