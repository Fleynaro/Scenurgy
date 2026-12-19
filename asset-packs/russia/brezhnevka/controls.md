# Brezhnevka controls

The [builder](README.md) admits these exact low-level fields. The [schema](parameters.ts) supplies defaults to sparse SDK calls. Models opens the first [preset](gallery.ts), which overrides some values. Representation and Simulation are inspection controls only. Dimensions are metres; colour is a packed sRGB8 integer (shown in hex). Ranges are inclusive, and the last number is the increment.

## Representation

| Wire key | Setting         | Domain (step)  | Default |
| -------- | --------------- | -------------- | ------- |
| `lod`    | Geometry detail | near, mid, far | near    |
| `seed`   | Variation seed  | 1–99999 (1)    | 3051    |

## Section and relief

| Wire key       | Setting                            | Domain (step)      | Default |
| -------------- | ---------------------------------- | ------------------ | ------- |
| `sections`     | Entrance sections                  | 1–4 (1)            | 2       |
| `floors`       | Storeys                            | 4–16 (1)           | 9       |
| `bays`         | Bays per wing                      | 1–4 (1)            | 3       |
| `bayWidth`     | Apartment bay                      | 2.9–4.1 m (0.05)   | 3.35    |
| `coreWidth`    | Stair and lift bay                 | 2.7–4.4 m (0.05)   | 3.2     |
| `depth`        | Main slab depth                    | 10–17 m (0.1)      | 12.6    |
| `storeyHeight` | Floor to floor                     | 2.7–3.2 m (0.01)   | 2.82    |
| `plinth`       | Ground-floor datum                 | 0.42–1.32 m (0.01) | 0.76    |
| `stagger`      | Alternating section offset         | -3.5–3.5 m (0.02)  | 0.72    |
| `coreStep`     | Stair projection (+) or recess (−) | -1.2–1.35 m (0.01) | -0.34   |
| `shoulder`     | Outside bay projection             | 0–1.5 m (0.01)     | 0.32    |
| `shoulderBays` | Offset outer bays                  | 0–4 (1)            | 1       |
| `ribDepth`     | Loggia pier projection             | 0–1.55 m (0.01)    | 0.15    |
| `ribWidth`     | Loggia pier width                  | 0.1–0.39 m (0.01)  | 0.21    |

## Facing and joints

| Wire key       | Setting                  | Domain (step)                     | Default  |
| -------------- | ------------------------ | --------------------------------- | -------- |
| `finish`       | Wall facing              | concrete, ceramic, brick, plaster | concrete |
| `endFinish`    | End facing               | brick, concrete, ceramic, plaster | brick    |
| `jointWidth`   | Sealant width            | 0–0.1 m (0.001)                   | 0.049    |
| `jointRecess`  | Sealant recess           | 0.007–0.04 m (0.001)              | 0.021    |
| `jointColumns` | Panel columns across end | 0–7 (1)                           | 4        |
| `endBelt`      | Corner pilaster width    | 0–1.25 m (0.01)                   | 0.42     |
| `endLights`    | Stacks on blind end      | 0–2 (1)                           | 0        |
| `endShift`     | End stack bias           | -1–1 (0.01)                       | 0        |
| `coreStripe`   | Stairwell edge stripe    | 0–0.35 m (0.01)                   | 0.22     |
| `colourBands`  | Spandrel stripe interval | 0–8 (1)                           | 3        |
| `bandHeight`   | Spandrel stripe height   | 0.06–0.46 m (0.01)                | 0.21     |

## Apartment windows

| Wire key      | Setting                  | Domain (step)         | Default |
| ------------- | ------------------------ | --------------------- | ------- |
| `opening`     | Apartment light width    | 1.18–2.28 m (0.01)    | 1.8     |
| `height`      | Apartment light height   | 1.12–1.66 m (0.01)    | 1.51    |
| `sill`        | Sill level               | 0.65–0.92 m (0.01)    | 0.84    |
| `reveal`      | Jamb depth               | 0.065–0.225 m (0.005) | 0.145   |
| `frame`       | Frame thickness          | 0.036–0.095 m (0.001) | 0.061   |
| `narrowLight` | Side sash ratio          | 0.29–0.48 (0.01)      | 0.36    |
| `triples`     | Three-light frequency    | 0–1 (0.01)            | 0.53    |
| `transoms`    | Transom frequency        | 0–1 (0.01)            | 0.63    |
| `replacement` | Replacement frames       | 0–1 (0.01)            | 0.64    |
| `stairWindowOrder` | Stair landing construction | auto, single, split, legacy | auto |
| `stairLight`  | Stairwell opening span   | 0.91–1.98 m (0.01)    | 1.52    |
| `stairSill`   | Landing sill (+/− floor) | -0.19–0.64 m (0.01)   | 0.28    |
| `stairHeight` | Stairwell window height  | 1.31–2.28 m (0.01)    | 1.84    |

## Loggia stacks

| Wire key       | Setting                     | Domain (step)      | Default |
| -------------- | --------------------------- | ------------------ | ------- |
| `frontRate`    | Entrance face stack density | 0–1 (0.01)         | 1       |
| `backRate`     | Courtyard stack density     | 0–1 (0.01)         | 0.92    |
| `firstFloor`   | Lowest loggia floor         | 1–17 (1)           | 2       |
| `stride`       | Repeat every N bays         | 1–5 (1)            | 3       |
| `run`          | Adjacent bays per repeat    | 1–4 (1)            | 1       |
| `phase`        | First repeat offset         | 0–4 (1)            | 1       |
| `backShift`    | Opposite side offset        | 0–4 (1)            | 1       |
| `balconyDepth` | Slab depth                  | 0.85–2.1 m (0.01)  | 1.47    |
| `inset`        | Depth inside wall line      | 0–1 (0.01)         | 0.18    |
| `cheek`        | Solid side returns          | 0–1 (0.01)         | 0.8     |
| `slab`         | Slab thickness              | 0.1–0.24 m (0.01)  | 0.15    |
| `guardHeight`  | Parapet                     | 0.86–1.17 m (0.01) | 1.02    |
| `grilleRate`   | Open metal guards           | 0–1 (0.01)         | 0.21    |
| `infillRate`   | Replacement guard panels    | 0–1 (0.01)         | 0.53    |
| `glazing`      | Tenant enclosures           | 0–1 (0.01)         | 0.58    |
| `lights`       | Loggia lights               | 3–7 (1)            | 5       |
| `ventilators`  | Enclosure top vents         | 0–1 (0.01)         | 0.41    |
| `railCount`    | Vertical guard bars         | 7–17 (1)           | 13      |

## Entrance and shops

| Wire key        | Setting                   | Domain (step)      | Default |
| --------------- | ------------------------- | ------------------ | ------- |
| `doorWidth`     | Entrance leaf             | 0.85–1.25 m (0.01) | 1.06    |
| `porchDepth`    | Entry canopy depth        | 1.2–2.12 m (0.01)  | 1.52    |
| `steps`         | Step target rise          | 0.13–0.2 m (0.01)  | 0.16    |
| `annexDepth`    | Retail projection (0 off) | 0–5 m (0.1)        | 0       |
| `awning`        | Retail overhang           | 0.1–1.35 m (0.01)  | 0.45    |
| `shopLights`    | Shopfront lights          | 2–5 (1)            | 3       |
| `basementVents` | Basement grille frequency | 0–1 (0.01)         | 0.81    |
| `pipes`         | Risers per stairwell      | 0–2 (1)            | 1       |
| `cooling`       | Retrofit condensers       | 0–1 (0.01)         | 0.09    |

## Roof and plant

| Wire key        | Setting                      | Domain (step)      | Default |
| --------------- | ---------------------------- | ------------------ | ------- |
| `roof`          | Roof plane                   | flat, gable        | flat    |
| `pitch`         | Gabled roof angle            | 5–24 ° (1)         | 13      |
| `eaves`         | Roof projection              | 0.08–0.65 m (0.01) | 0.19    |
| `attic`         | Vented technical storey      | 0–1.45 m (0.01)    | 0.65    |
| `atticGrilles`  | Grilles along each elevation | 0–10 (1)           | 6       |
| `parapetHeight` | Flat roof parapet height     | 0.12–0.68 m (0.01) | 0.31    |
| `liftWidth`     | Machine room width           | 3–5.5 m (0.01)     | 4.2     |
| `liftDepth`     | Machine room depth           | 2.8–4.5 m (0.01)   | 3.3     |
| `liftRise`      | Machine room above roof      | 0–3.5 m (0.01)     | 2.3     |
| `ventilation`   | Vent stacks per wing         | 0–3 (1)            | 2       |
| `ventRise`      | Vent stack height            | 0.56–1.75 m (0.01) | 1.18    |
| `masts`         | Television aerial density    | 0–1 (0.01)         | 0.67    |

## Age and maintenance

| Wire key        | Setting               | Domain (step)    | Default |
| --------------- | --------------------- | ---------------- | ------- |
| `age`           | Age • pigment fade    | 0–1 (0.01)       | 0.51    |
| `wear`          | Finish loss           | 0–1 (0.01)       | 0.34    |
| `grime`         | Runoff and dirt       | 0–1 (0.01)       | 0.49    |
| `repairs`       | Patched bays          | 0–1 (0.01)       | 0.14    |
| `scatter`       | Panel colour scatter  | 0–1 (0.01)       | 0.33    |
| `oxidation`     | Sheet metal oxidation | 0–1 (0.01)       | 0.33    |
| `haze`          | Glass haze            | 0–1 (0.01)       | 0.14    |
| `wallRoughness` | Wall roughness        | 0.46–0.95 (0.01) | 0.82    |

## Paint

| Wire key        | Setting         | Domain (step)  | Default |
| --------------- | --------------- | -------------- | ------- |
| `wallColour`    | Wall            | 0–0xffffff (1) | #d4cebd |
| `endColour`     | End walls       | 0–0xffffff (1) | #8d4f48 |
| `coreColour`    | Stair panels    | 0–0xffffff (1) | #baac98 |
| `accentColour`  | Band            | 0–0xffffff (1) | #7d99a5 |
| `plinthColour`  | Plinth          | 0–0xffffff (1) | #574f4c |
| `roofColour`    | Roof            | 0–0xffffff (1) | #5c6060 |
| `jointColour`   | Grout           | 0–0xffffff (1) | #777166 |
| `glassColour`   | Glazing         | 0–0xffffff (1) | #4a6577 |
| `frameColour`   | New frames      | 0–0xffffff (1) | #f6f5ec |
| `timberColour`  | Original frames | 0–0xffffff (1) | #9a7255 |
| `railColour`    | Railings        | 0–0xffffff (1) | #474f51 |
| `entryColour`   | Entrance        | 0–0xffffff (1) | #4c6068 |
| `balconyColour` | Original guard  | 0–0xffffff (1) | #dacbb0 |
| `infillColour`  | Guard inserts   | 0–0xffffff (1) | #8f6460 |

## Simulation

| Wire key       | Setting      | Domain (step) | Default |
| -------------- | ------------ | ------------- | ------- |
| `destructible` | Destructible | boolean       | false   |
