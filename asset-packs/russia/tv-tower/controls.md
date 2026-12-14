# Television tower controls

[Back to the builder](README.md). The complete [schema](parameters.ts) is shared by Models and the SDK, except Representation and Simulation which are inspection only. Defaults match the first preset. Dimensions in metres unless labelled otherwise. Integer labels with hexadecimal defaults are sRGB colour controls. The last parenthesis is the increment.

## Representation

| Wire key | Setting         | Domain (step)  | Default |
| -------- | --------------- | -------------- | ------- |
| `lod`    | Geometry detail | near, mid, far | near    |
| `seed`   | Variation seed  | 1–99999 (1)    | 127     |

## Frame and foundations

| Wire key   | Setting                                    | Domain (step)     | Default |
| ---------- | ------------------------------------------ | ----------------- | ------- |
| `height`   | Height to top plate                        | 36–360 (1)        | 134     |
| `base`     | Leg pitch circle radius                    | 4–32 (0.1)        | 16      |
| `head`     | Top / base radius                          | 0.07–0.6 (0.01)   | 0.13    |
| `knee`     | Lower shoulder height fraction             | 0.1–0.8 (0.01)    | 0.3     |
| `flare`    | Added taper below shoulder                 | 0–1 (0.01)        | 0.33    |
| `curve`    | Curvature of upper legs                    | 0–1 (0.01)        | 0.38    |
| `sides`    | Legs or paired nodes                       | 3–16 (1)          | 4       |
| `twist`    | Counter-wound leg shift · nodes            | 0–4 (1)           | 0       |
| `clock`    | Ring advance · node pitches                | -0.45–0.45 (0.01) | 0       |
| `stages`   | Structural bays                            | 6–24 (1)          | 16      |
| `rise`     | Bays shorter at top                        | 0–1 (0.01)        | 0.51    |
| `heading`  | Plan rotation                              | 0–360 (1)         | 45      |
| `foot`     | Raised concrete plinth                     | 0.4–2.5 (0.05)    | 0.85    |
| `pad`      | Plinth width                               | 1–4 (0.05)        | 2       |
| `leg`      | Foot chord width                           | 0.21–0.96 (0.01)  | 0.52    |
| `section`  | Steel chord section · High geometry and up | tube, square      | tube    |
| `thinning` | Leg gauge reduction at head                | 0–0.78 (0.01)     | 0.62    |
| `concrete` | Fraction with cast legs                    | 0–1 (0.01)        | 0       |
| `core`     | Solid pier / clear inner radius            | 0–1 (0.01)        | 0       |

## Trusses and access

| Wire key       | Setting                  | Domain (step)                   | Default |
| -------------- | ------------------------ | ------------------------------- | ------- |
| `brace`        | Web connections          | cross, diamond, zigzag, chevron | cross   |
| `web`          | Diagonal / leg gauge     | 0.18–1 (0.01)                   | 0.46    |
| `belt`         | Tie / leg gauge          | 0.25–1 (0.01)                   | 0.58    |
| `intermediate` | Additional belts per bay | 0–2 (1)                         | 1       |
| `gusset`       | Joint collars            | 0–1 (0.01)                      | 0.66    |
| `feeders`      | Vertical cable bundles   | 0–4 (1)                         | 2       |
| `ladder`       | Ladder width · 0 off     | 0–0.85 (0.01)                   | 0.56    |
| `rung`         | Climbing step pitch      | 0.25–0.45 (0.01)                | 0.32    |

## Platforms and lantern

| Wire key   | Setting                          | Domain (step)    | Default |
| ---------- | -------------------------------- | ---------------- | ------- |
| `decks`    | Intermediate service platforms   | 0–4 (1)          | 2       |
| `low`      | First platform height fraction   | 0.14–0.62 (0.01) | 0.32    |
| `high`     | Last platform height fraction    | 0.65–0.93 (0.01) | 0.81    |
| `overhang` | Deck projection beyond leg       | 0.45–4 (0.05)    | 1.1     |
| `slab`     | Deck depth                       | 0.16–0.72 (0.01) | 0.32    |
| `rail`     | Guard rail height · 0 off        | 0–1.5 (0.01)     | 1.08    |
| `posts`    | Guard stations                   | 6–32 (1)         | 16      |
| `crown`    | Extra top deck projection        | 0–8 (0.1)        | 0.9     |
| `pod`      | Enclosed lantern floors          | 0–3 (1)          | 0       |
| `lantern`  | Lantern storey height            | 2.6–5 (0.1)      | 3.4     |
| `bays`     | Windows per storey               | 8–36 (1)         | 18      |
| `glazing`  | Glazing fraction                 | 0.25–0.85 (0.01) | 0.66    |
| `lip`      | Roof visor projection            | 0.12–1.5 (0.01)  | 0.46    |
| `skirt`    | Flared skirt or equipment collar | 0–5 (0.1)        | 0       |

## Antenna and signals

| Wire key     | Setting                              | Domain (step)    | Default |
| ------------ | ------------------------------------ | ---------------- | ------- |
| `antenna`    | Antenna extension above roof         | 6–95 (1)         | 29      |
| `diameter`   | Antenna bottom diameter              | 0.38–3.5 (0.01)  | 1.46    |
| `sections`   | Telescoping sections                 | 2–14 (1)         | 6       |
| `taper`      | Diameter reduction at tip            | 0.25–0.92 (0.01) | 0.8     |
| `panels`     | Panel antenna courses                | 0–6 (1)          | 2       |
| `faces`      | Panel directions per course          | 3–8 (1)          | 4       |
| `dishes`     | Microwave drums                      | 0–10 (1)         | 4       |
| `dish`       | Drum diameter                        | 0.6–4 (0.05)     | 1.65    |
| `dishLevel`  | Relay centre · bay fraction          | 0.1–0.9 (0.01)   | 0.65    |
| `dishSpread` | Relay vertical spread · bay fraction | 0–1 (0.01)       | 0.48    |
| `dishStep`   | Azimuth step between drums           | 0–180 (0.5)      | 137.5   |
| `bearing`    | First drum azimuth                   | 0–360 (1)        | 12      |
| `beacons`    | Rim warning lights per deck          | 0–6 (1)          | 2       |
| `tipLight`   | Top warning light                    | 0–1 (1)          | 1       |
| `output`     | Rated lamp emission                  | 0.1–6 (0.1)      | 2.4     |

## Age, exposure and repairs

| Wire key  | Setting                              | Domain (step) | Default |
| --------- | ------------------------------------ | ------------- | ------- |
| `fading`  | Pigment fading                       | 0–1 (0.01)    | 0.15    |
| `rust`    | Steel oxidation                      | 0–1 (0.01)    | 0.18    |
| `grime`   | Surface contamination                | 0–1 (0.01)    | 0.19    |
| `patch`   | Local repainted pieces               | 0–1 (0.01)    | 0.09    |
| `aging`   | Concrete weathering                  | 0–1 (0.01)    | 0.2     |
| `neglect` | Disuse · missing secondary equipment | 0–1 (0.01)    | 0       |

## Palette

| Wire key      | Setting                               | Domain (step)   | Default |
| ------------- | ------------------------------------- | --------------- | ------- |
| `stripes`     | Alternating paint bands · 0 unstriped | 0–18 (1)        | 9       |
| `phase`       | Stripe offset in cycles               | 0–1 (0.01)      | 0       |
| `contrast`    | Paint on bracing                      | 0–1 (0.01)      | 0.76    |
| `paintColour` | Signal enamel                         | #000000–#ffffff | #b13e34 |
| `whiteColour` | Light enamel                          | #000000–#ffffff | #e3e5df |
| `metalColour` | Galvanised stock                      | #000000–#ffffff | #90979b |
| `coreColour`  | Cast pier                             | #000000–#ffffff | #b2ada6 |
| `glassColour` | Lantern glazing                       | #000000–#ffffff | #485f6e |
| `lampColour`  | Warning lens                          | #000000–#ffffff | #ff2713 |

## Simulation

| Wire key       | Setting      | Domain (step) | Default |
| -------------- | ------------ | ------------- | ------- |
| `destructible` | Destructible | on, off       | false   |
