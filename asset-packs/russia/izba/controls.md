# Izba controls

[Builder](README.md) · [Authoritative input domains](parameters.ts)

All controls are independent construction settings, not preset IDs. The common gallery adds Variation seed (1–99999), Geometry detail (Near / Mid / Far) and Damage (off by default). Material quality is separate. Distances are metres.

## House and extension

| Control        | Meaning                            | Domain                  | Default |
| -------------- | ---------------------------------- | ----------------------- | ------- |
| `width`        | Street frontage                    | 4.8–15 m (step 0.1)     | 7       |
| `depth`        | Return depth                       | 5–17 m (step 0.1)       | 9       |
| `floors`       | Full storeys                       | 1–2 (step 1)            | 1       |
| `storeyHeight` | Floor to plate                     | 2.6–3.8 m (step 0.05)   | 2.85    |
| `plinth`       | Raised floor                       | 0.16–1.26 m (step 0.02) | 0.52    |
| `footing`      | Plinth stock                       | stone, brick, concrete  | stone   |
| `lower`        | Lower level on a two-storey house  | timber, brick, plaster  | timber  |
| `arch`         | Masonry arch rise                  | 0–1 (step 0.01)         | 0.6     |
| `wing`         | West lean-to width · zero disables | 0–4 m (step 0.1)        | 0       |
| `wingLength`   | Lean-to / depth                    | 0.4–0.95 (step 0.01)    | 0.69    |
| `wingOffset`   | Lean-to location · yard to front   | 0–1 (step 0.01)         | 0.48    |

## Timber assembly

| Control      | Meaning                | Domain                    | Default |
| ------------ | ---------------------- | ------------------------- | ------- |
| `cut`        | Timber facing          | round, hewn, lap, upright | round   |
| `course`     | Nominal log height     | 0.15–0.38 m (step 0.005)  | 0.235   |
| `projection` | Corner tail projection | 0–0.44 m (step 0.01)      | 0.23    |
| `endScatter` | Uneven log ends        | 0–1 (step 0.01)           | 0.25    |
| `roundness`  | Course relief          | 0–1 (step 0.01)           | 0.84    |
| `plank`      | Siding board width     | 0.09–0.36 m (step 0.01)   | 0.16    |
| `warp`       | Board irregularity     | 0–1 (step 0.01)           | 0.32    |
| `band`       | Horizontal skirt       | 0.06–0.28 m (step 0.01)   | 0.15    |

## Windows and carving

| Control         | Meaning                          | Domain                     | Default |
| --------------- | -------------------------------- | -------------------------- | ------- |
| `front`         | Street bays                      | 1–7 (step 1)               | 3       |
| `returns`       | Side bays                        | 1–6 (step 1)               | 3       |
| `rear`          | Yard bays                        | 0–6 (step 1)               | 2       |
| `openingWidth`  | Nominal window width             | 0.64–1.58 m (step 0.01)    | 1.05    |
| `openingHeight` | Nominal window height            | 0.86–1.96 m (step 0.01)    | 1.41    |
| `sill`          | Sill elevation                   | 0.48–1.04 m (step 0.01)    | 0.72    |
| `frame`         | Sash section                     | 0.028–0.088 m (step 0.001) | 0.047   |
| `lights`        | Lights across                    | 1–4 (step 1)               | 2       |
| `transoms`      | Horizontal glazing bars          | 0–4 (step 1)               | 2       |
| `upperLight`    | Top light height fraction        | 0.18–0.49 (step 0.01)      | 0.32    |
| `trim`          | Surround breadth                 | 0.065–0.22 m (step 0.005)  | 0.14    |
| `crest`         | Crown rise                       | 0–1 (step 0.01)            | 0.62    |
| `curve`         | Peak to elliptical crown         | 0–1 (step 0.01)            | 0.74    |
| `lace`          | Pierced trim and pendant density | 0–1 (step 0.01)            | 0.78    |
| `shutters`      | Pairs of shutters                | 0–1 (step 0.01)            | 0.16    |
| `shutterOpen`   | Initial shutter travel           | 0–1 (step 0.01)            | 0.96    |

## Roof and attic

| Control         | Meaning                           | Domain                              | Default    |
| --------------- | --------------------------------- | ----------------------------------- | ---------- |
| `hip`           | Hip fraction · zero gives a gable | 0–1 (step 0.01)                     | 0          |
| `pitch`         | Roof pitch                        | 16–50 ° (step 1)                    | 35         |
| `overhang`      | Eaves                             | 0.28–1 m (step 0.02)                | 0.58       |
| `verge`         | Gable overhang                    | 0.2–1 m (step 0.01)                 | 0.59       |
| `roof`          | Cover stock                       | corrugated, standing, boards, slate | corrugated |
| `ribPitch`      | Sheet fold spacing                | 0.08–0.55 m (step 0.01)             | 0.14       |
| `ribHeight`     | Fold relief                       | 0.006–0.048 m (step 0.001)          | 0.021      |
| `dormer`        | East dormer                       | 0–1 (step 1)                        | 0          |
| `attic`         | Gable windows                     | 0–3 (step 1)                        | 1          |
| `apron`         | Gable drip awning                 | 0–0.67 m (step 0.01)                | 0.36       |
| `flues`         | Chimneys                          | 0–3 (step 1)                        | 1          |
| `chimneyHeight` | Stack rise                        | 0.52–2.4 m (step 0.01)              | 1          |
| `stackOffset`   | Flue offset from ridge            | 0.08–0.6 (step 0.01)                | 0.24       |

## Entrance and galleries

| Control        | Meaning                                      | Domain                  | Default |
| -------------- | -------------------------------------------- | ----------------------- | ------- |
| `entrance`     | Entrance elevation                           | east, front, yard       | east    |
| `doorPosition` | Entrance bay · left to right                 | 0–1 (step 0.01)         | 0.54    |
| `doorWidth`    | Door leaf                                    | 0.76–1.19 m (step 0.01) | 0.95    |
| `deck`         | Porch depth                                  | 1.24–2.4 m (step 0.02)  | 1.44    |
| `canopy`       | Porch breadth                                | 1.36–3.4 m (step 0.01)  | 2.05    |
| `stairRise`    | Target stair rise                            | 0.13–0.2 m (step 0.01)  | 0.17    |
| `railing`      | Side rail height                             | 0–1.12 (step 0.01)      | 0.82    |
| `balusters`    | Rail spindles / metre                        | 2–10 (step 1)           | 6       |
| `porchShelter` | Entrance side screening | auto, open, left, right, both | auto |
| `screenHeight` | Boarding top above the deck | 1.12–1.74 m (step 0.02) | 1.42 |
| `balcony`      | Upper street balcony / width · zero disables | 0–1 (step 0.01)         | 0       |

## Age, exposure and repairs

| Control       | Meaning                                          | Domain          | Default |
| ------------- | ------------------------------------------------ | --------------- | ------- |
| `age`         | Silvering of timber                              | 0–1 (step 0.01) | 0.47    |
| `wear`        | Loss of paint                                    | 0–1 (step 0.01) | 0.27    |
| `abandonment` | Disuse · clouding, boarded windows and roof loss | 0–1 (step 0.01) | 0.08    |
| `grime`       | Dirt and staining                                | 0–1 (step 0.01) | 0.3     |
| `weather`     | Patchy timber tones                              | 0–1 (step 0.01) | 0.4     |
| `repairs`     | Renewed pieces                                   | 0–1 (step 0.01) | 0.09    |
| `boarding`    | Board closures                                   | 0–1 (step 0.01) | 0.01    |
| `damage`      | Lost covering and damaged ornament               | 0–1 (step 0.01) | 0.03    |
| `sag`         | Roof settlement                                  | 0–1 (step 0.01) | 0.08    |
| `rust`        | Steel corrosion                                  | 0–1 (step 0.01) | 0.36    |
| `haze`        | Glass contamination                              | 0–1 (step 0.01) | 0.14    |

## Palette

| Control          | Meaning          | Domain | Default |
| ---------------- | ---------------- | ------ | ------- |
| `logColour`      | Heartwood        | sRGB8  | #825437 |
| `endColour`      | End grain        | sRGB8  | #c3935c |
| `sidingColour`   | Cladding         | sRGB8  | #9b7757 |
| `gableColour`    | Gable            | sRGB8  | #91785e |
| `baseColour`     | Foundation       | sRGB8  | #847565 |
| `lowerColour`    | Lower masonry    | sRGB8  | #e0ceae |
| `surroundColour` | Carved surrounds | sRGB8  | #e8e5d4 |
| `accentColour`   | Applied motifs   | sRGB8  | #38729f |
| `sashColour`     | Sashes           | sRGB8  | #f0efe3 |
| `shutterColour`  | Shutters         | sRGB8  | #517e99 |
| `glassColour`    | Window glass     | sRGB8  | #526572 |
| `doorColour`     | Door             | sRGB8  | #73523c |
| `roofColour`     | Roof covering    | sRGB8  | #838681 |
| `chimneyColour`  | Chimney          | sRGB8  | #994f35 |

The optional boolean `interior` defaults to false. See [timber rooms](README.md#timber-rooms) for clearance limits and the occupied lean-to threshold.
