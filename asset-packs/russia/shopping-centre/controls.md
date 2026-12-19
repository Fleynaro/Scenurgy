# Shopping centre controls

[Builder](README.md) · [Input domains](parameters.ts)

The gallery also supplies a **seed** (1–99999), **LOD** (Near, Mid, Far) and **Destructible** (off). Geometry quality and material quality are independent display budgets, not editable building pins. Measurements use metres; fractional controls without a unit are ratios or paint multipliers.

## Wings and masses

| Pin          | Meaning                   | Domain                 | Default |
| ------------ | ------------------------- | ---------------------- | ------- |
| `interior` | Walkable retail floors and open entrance pairs | boolean | false |
| `leftBays`   | West wing bays            | 0–12 (step 1)          | 3       |
| `rightBays`  | East wing bays            | 0–12 (step 1)          | 3       |
| `bay`        | Structural bay            | 4–10 m (step 0.1)      | 6       |
| `depth`      | Hall depth                | 10–120 m (step 0.5)    | 29      |
| `levels`     | Main storeys              | 1–7 (step 1)           | 3       |
| `leftStep`   | West storey offset        | -4–4 (step 1)          | 0       |
| `rightStep`  | East storey offset        | -4–4 (step 1)          | 0       |
| `westRecess` | West setback              | 0–12 m (step 0.1)      | 0       |
| `eastRecess` | East setback              | 0–12 m (step 0.1)      | 0       |
| `storey`     | Upper floor height        | 3.2–6.4 m (step 0.05)  | 4.4     |
| `base`       | Ground floor height       | 3.8–7.2 m (step 0.05)  | 4.8     |
| `plinth`     | Raised threshold          | 0.08–0.6 m (step 0.01) | 0.16    |
| `podium`     | Apron depth               | 0–5 m (step 0.1)       | 2.1     |
| `cantilever` | Project upper wings       | 0–2.5 m (step 0.05)    | 0.75    |
| `towerRise`  | Directory tower extension | 0–15 m (step 0.1)      | 0       |
| `towerEnd`   | End of sign tower         | east, west             | east    |
| `spire`      | Tower lattice sign rise   | 0–3 m (step 0.05)      | 1.45    |
| `towerDepth` | Directory return          | 2–12 m (step 0.1)      | 5       |

## Entrance and curtain wall

| Pin          | Meaning                 | Domain                  | Default |
| ------------ | ----------------------- | ----------------------- | ------- |
| `span`       | Atrium frontage         | 6–72 m (step 0.5)       | 19      |
| `projection` | Entrance projection     | 0–5 m (step 0.1)        | 1.2     |
| `bow`        | Glazed cheek projection | 0–20 m (step 0.1)       | 3       |
| `neck`       | Flat centre fraction    | 0.1–1 (step 0.01)       | 0.42    |
| `facets`     | Lites per cheek         | 1–12 (step 1)           | 4       |
| `rounding`   | Cheek roundness         | 0–1 (step 0.01)         | 0.82    |
| `entrances`  | Paired entry portals    | 1–6 (step 1)            | 1       |
| `doorWidth`  | Clear pair width        | 1.4–2.8 m (step 0.05)   | 1.95    |
| `doorHeight` | Entry head              | 2.1–3.1 m (step 0.05)   | 2.55    |
| `reveal`     | Portal recess           | 0.12–1.3 m (step 0.01)  | 0.51    |
| `canopy`     | Steel canopy depth      | 0–5 m (step 0.05)       | 1.9     |
| `canopyFall` | Canopy fascia height    | 0.14–0.7 m (step 0.01)  | 0.31    |
| `finPitch`   | Soffit blade pitch      | 0.55–3.5 m (step 0.05)  | 1.25    |
| `drumGlass`  | Atrium glazing ratio    | 0–1 (step 0.01)         | 0.94    |
| `drumRibs`   | Project atrium uprights | 0.05–0.62 m (step 0.01) | 0.12    |
| `drumCrown`  | Portal crown rise       | 0.35–3 m (step 0.05)    | 1.1     |

## Envelope

| Pin             | Meaning                 | Domain                                   | Default |
| --------------- | ----------------------- | ---------------------------------------- | ------- |
| `facing`        | Rainscreen substrate    | metal, ceramic, plaster, concrete, brick | metal   |
| `streetGlass`   | Shop glazing ratio      | 0–1 (step 0.01)                          | 0.84    |
| `wingGlass`     | Upper glazing ratio     | 0–1 (step 0.01)                          | 0.27    |
| `returnGlass`   | End glazing ratio       | 0–1 (step 0.01)                          | 0.51    |
| `blindFloors`   | Blind top storeys       | 0–7 (step 1)                             | 1       |
| `pier`          | Opaque pier             | 0.16–2.1 m (step 0.01)                   | 0.55    |
| `sash`          | Mullion face            | 0.04–0.26 m (step 0.01)                  | 0.09    |
| `panePitch`     | Target glass width      | 0.65–3 m (step 0.05)                     | 1.65    |
| `transoms`      | Horizontal subdivisions | 0–5 (step 1)                             | 2       |
| `sill`          | Sill to header share    | 0–1 (step 0.01)                          | 0.34    |
| `glassSet`      | Pane recess             | 0.05–0.25 m (step 0.01)                  | 0.12    |
| `cassette`      | Cladding grid           | 0.6–3.5 m (step 0.05)                    | 1.35    |
| `ribbon`        | Belt depth vertically   | 0–1.1 m (step 0.05)                      | 0.15    |
| `bladeInterval` | Accent rhythm in bays   | 0–6 (step 1)                             | 3       |
| `blade`         | Blade projection        | 0.05–0.9 m (step 0.05)                   | 0.25    |
| `parapet`       | Roof fascia             | 0.18–2.4 m (step 0.01)                   | 0.62    |

## Signs, roof and deliveries

| Pin            | Meaning                   | Domain                                      | Default |
| -------------- | ------------------------- | ------------------------------------------- | ------- |
| `title`        | Crown lettering           | МИР, ЦЕНТР, ПЛАНЕТА, ТЦ, МОЛЛ, КОСМОС, ПОРТ | МИР     |
| `directory`    | Tenant signs per stack    | 0–7 (step 1)                                | 4       |
| `stacks`       | Directory stacks per wing | 0–4 (step 1)                                | 2       |
| `shopSigns`    | Tenant sign occupancy     | 0–1 (step 0.01)                             | 0.87    |
| `fasciaHeight` | Shop sign band            | 0.3–1.2 m (step 0.01)                       | 0.82    |
| `billboard`    | Upper advertising area    | 0–1 (step 0.01)                             | 0       |
| `marquee`      | High sign panel height    | 0–5 m (step 0.05)                           | 1.75    |
| `signSpan`     | High sign span            | 0.3–1 (step 0.01)                           | 0.75    |
| `letterPower`  | Emitting letters          | 0–2 (step 0.01)                             | 0.48    |
| `lights`       | Entry light output        | 0–2 (step 0.01)                             | 0.72    |
| `gable`        | Central gable rise        | 0–7 m (step 0.1)                            | 0       |
| `skylight`     | Roof light strips         | 0–9 (step 1)                                | 2       |
| `plant`        | Plant packages per volume | 0–6 (step 1)                                | 2       |
| `docks`        | Delivery bays             | 0–6 (step 1)                                | 2       |
| `dockDepth`    | Delivery platform depth   | 0.5–4 m (step 0.1)                          | 1.6     |

## Condition

| Pin         | Meaning                 | Domain                | Default |
| ----------- | ----------------------- | --------------------- | ------- |
| `age`       | Pigment fade            | 0–1 (step 0.01)       | 0.16    |
| `neglect`   | Abandonment and vacancy | 0–1 (step 0.01)       | 0.08    |
| `grime`     | Runoff and soiling      | 0–1 (step 0.01)       | 0.13    |
| `oxide`     | Oxidation               | 0–1 (step 0.01)       | 0.09    |
| `cracks`    | Wall fissure coverage   | 0–1 (step 0.01)       | 0.03    |
| `breakage`  | Lost glazing            | 0–1 (step 0.01)       | 0       |
| `boards`    | Board broken lites      | 0–1 (step 0.01)       | 0.56    |
| `haze`      | Glazing haze            | 0–1 (step 0.01)       | 0.13    |
| `patch`     | Mixed cladding lots     | 0–1 (step 0.01)       | 0.18    |
| `roughness` | Wall roughness          | 0.22–0.91 (step 0.01) | 0.49    |

## Pigments

| Pin          | Meaning          | Domain | Default |
| ------------ | ---------------- | ------ | ------- |
| `wallTint`   | Cladding         | sRGB8  | #d3c4ac |
| `pierTint`   | Outer piers      | sRGB8  | #bda587 |
| `crownTint`  | Parapets         | sRGB8  | #d9d3c3 |
| `stripeTint` | Ribbons          | sRGB8  | #935047 |
| `glassTint`  | Shop glazing     | sRGB8  | #48849b |
| `frameTint`  | Mullions         | sRGB8  | #394651 |
| `plinthTint` | Thresholds       | sRGB8  | #706c68 |
| `roofTint`   | Roof membrane    | sRGB8  | #999d9e |
| `signTint`   | Fascia A         | sRGB8  | #b73830 |
| `inkTint`    | Fascia B         | sRGB8  | #214573 |
| `tileTint`   | Fascia C         | sRGB8  | #178073 |
| `lettering`  | Light box colour | sRGB8  | #ffefd1 |
| `titleTint`  | High sign        | sRGB8  | #303846 |
