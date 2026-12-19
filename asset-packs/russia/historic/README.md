# Historic town house · Исторический городской дом

[Russia](../README.md) / Residential buildings / **Historic town house** · [Card](gallery.ts) · [SDK](index.ts)

Pick an example in **Models → Russia → Residential buildings**. The examples are editable combinations of the same construction controls, not a switch on architectural style or reproductions of named monuments.

To make a restrained corner house from _Copper lantern_, reduce `floors` to 3, turn off `spire` and `lantern`, lower `dome` and keep the projecting `oriel`. To see damage without changing its paint, set `abandonment` and `cracks` to 0, `missing` to 0.25 and `shattered` to 0.5. Change the seed to vary which bays are affected.

## Examples

[Reproducible cameras and settings](views.json) · Babylon, 1280 × 720, Near, Ultra geometry and materials. Each caption describes the controls that shape the example.

**Mint mansion.** Ivory shafts and sculpted balcony supports frame a single tall arched light.

![Mint mansion: Ivory shafts and sculpted balcony supports frame a single tall arched light.](mint.jpg)

**Petersburg collegiate frontage.** Sixteen bays and a lower west wing. Repeated entrances subdivide the long frontage.

![Petersburg collegiate frontage: Sixteen bays and a lower west wing. Repeated entrances subdivide the long frontage.](red.jpg)

**Copper lantern.** A five-storey corner stack capped by a dark metal bell and spire.

![Copper lantern: A five-storey corner stack capped by a dark metal bell and spire.](lantern.jpg)

**Limestone corner.** An off-white oriel above rustication, with spaced iron balconies.

![Limestone corner: An off-white oriel above rustication, with spaced iron balconies.](stone.jpg)

**Blue portico.** Two columns under the balcony. Straight upper lights and spare blue wall panels.

![Blue portico: Two columns under the balcony. Straight upper lights and spare blue wall panels.](blue.jpg)

**Ivory exchange.** Two ribbed domes, high arched lights and a mineral base.

![Ivory exchange: Two ribbed domes, high arched lights and a mineral base.](ivory.jpg)

**Salmon reception rooms.** Paired giant pilasters, a curved pediment and iron balcony rails.

![Salmon reception rooms: Paired giant pilasters, a curved pediment and iron balcony rails.](rose.jpg)

**Shuttered merchant house.** Missing lights, jagged glass remnants and boarded sashes on weathered brick.

![Shuttered merchant house: Missing lights, jagged glass remnants and boarded sashes on weathered brick.](aged.jpg)

## How the parts fit

- [Survey](survey.ts): the main volume is centred in X/Z with its street elevation facing +Z. +Y is up. Street width is `bays × bayWidth`. The cornice datum above grade is `plinth + groundHeight + (floors − 1) × storeyHeight`. Floor numbering starts at 1. The entrance axis starts at `floor(bays / 2)` (zero-based), shifts by `entranceOffset` and stops at the outer bays. A positive `entrancePeriod` repeats that doorway on both sides. `returnOrder` extends the decorated front along +X, −Z and −X in turn.
- [Wings](wing.ts): west and east extensions contribute their own foundations, bearings, windows and hipped roofs. Each uses the main floor datums; wing storeys and depth cannot exceed the main storey and end-bay counts. Setback ranges from the yard to the street. A shared wall suppresses windows where the wing meets the main body.
- [Windows and portals](joinery.ts): `groundWidth` and `axisWidth` are fractions of a bay, whereas `openingWidth` is in metres. The builder fits clear spans, arch rises and surrounds to the remaining pier and storey. Deck lights receive a lowered sill. Entrance portals reuse the [measured doorway](../stalinka/openings.ts). In Models, select an entrance leaf to move it after building. Only the occupied recipe opens into a physical room.
- [Columns and relief](relief.ts): a balcony needs an upper storey, so `balconyFloor` below 2 or above the roof produces no deck. The main slab is limited by the facade edge and adjacent deck stacks, including when their repeat periods differ. Ground supports need a storey-2 balcony at a portal: a portico takes precedence over the cast pair and both respect the door clearance. Sculpted pilaster brackets use their own control. `baseFloors` takes precedence when the lower and upper colour bands overlap.
- [Crown](crown.ts): cupolas occupy the street +X corner first, then the opposite street corner, then the rear pair. Radius fits the footprint. Only the first dome can extend into a projecting oriel. An attached east wing disables that projection, not the dome. An entrance at that corner reserves the ground floor. The oriel replaces the corresponding wall openings, and its own sashes use the same loss and breakage rules.
- [Finishes](finishes.ts): pigment, substrate, oxidation, weathering, glass and roughness vary without baking sunlight. Neglect compounds fading, grime, erosion, haze and rust. It never chooses a cracked pier or removes a window. `missing` is tested first; `shattered` applies to surviving panes; `boards` can cover damaged openings. These are seeded rates, not exact counts. A damaged opening has a separate opaque recess, not an intact virtual room. Close non-Eco fragments remain physical glass. Cracks, stains and repair lots are separately addressed.
- [Projection](../architecture.ts): the exterior-only main body and each attached wing declare supported occupied cores for the optional Models damage mode. Masonry, doors and glass retain semantic ranges across material batches. Neither opt-in flight damage nor Models controls mutate the signed SDK recipe. `russia:historic` supplies a provider, not automatic city placement.

## Cost and distance

In Models, use `seed` (integer 1–99,999) for variation and `lod` (Near, Mid, Far) for distance. Geometry controls sampling and secondary detail; material quality controls surface rendering independently. Eco keeps the floor grid, doorway positions and major masses but omits fine stock such as dentils and glass splinters. Far suppresses small defects and simplifies openings. The signed provider uses its three own distance schedules, not the Models quality override.

Measured **Mint mansion** asset triangles on the same camera and seed:

| Geometry |   Near |          Mid |          Far |
| -------- | -----: | -----------: | -----------: |
| Eco      |  9,576 | not measured | not measured |
| Standard | 18,494 | not measured | not measured |
| High     | 20,514 | not measured | not measured |
| Ultra    | 23,472 |        5,410 |        1,264 |

The eight Ultra/Near examples span 23,472–127,886 triangles and 18–19 asset geometry draws. This is not an FPS guarantee or a universal maximum. For a small device start with Eco and Mid or Far. Long wings, close-spaced orders, arched lights and six storeys can exceed provider record or drawing limits when combined. Reduce the count or density instead of assuming an automatic downgrade.

## Parameter reference

[Schema](parameters.ts) defaults before preset overrides. Distances are metres; pitch is in degrees; other continuous values are dimensionless. A dash in the step column denotes a finite choice. Paint swatches show hexadecimal sRGB; pass integers to the SDK.

### Footprint and storeys

| Key              | Role                                  | Initial | Domain      | Step |
| ---------------- | ------------------------------------- | ------- | ----------- | ---- |
| `westBays`       | West wing bays · 0 off                | 0       | 0…6         | 1    |
| `eastBays`       | East wing bays · 0 off                | 0       | 0…6         | 1    |
| `wingDepth`      | Wing depth in end bays                | 3       | 1…7         | 1    |
| `wingSetback`    | Wing position · yard to street        | 0.76    | 0…1         | 0.01 |
| `wingFloors`     | Wing storeys                          | 2       | 1…5         | 1    |
| `bays`           | Street openings                       | 9       | 3…17        | 1    |
| `endBays`        | Side openings                         | 4       | 1…7         | 1    |
| `bayWidth`       | Street bay span                       | 3.2     | 2.5…5 m     | 0.05 |
| `depth`          | Footprint depth                       | 13      | 7…30 m      | 0.1  |
| `floors`         | Storeys                               | 2       | 1…6         | 1    |
| `groundHeight`   | Ground storey                         | 4.1     | 3.2…6 m     | 0.05 |
| `storeyHeight`   | Upper storey                          | 4.7     | 3.1…6 m     | 0.05 |
| `entranceOffset` | Entrance offset from central bay      | 0       | -8…8        | 1    |
| `entrancePeriod` | Repeat entrance every N bays · 0 once | 0       | 0…10        | 1    |
| `returnOrder`    | Extra decorated sides                 | 1       | 0…3         | 1    |
| `upperFloors`    | Accent colour at top                  | 0       | 0…4         | 1    |
| `projection`     | Entrance pavilion relief              | 0.26    | 0…1 m       | 0.01 |
| `plinth`         | Plinth rise                           | 0.62    | 0.14…1.25 m | 0.01 |

### Masonry and orders

| Key            | Role                              | Initial | Domain                | Step  |
| -------------- | --------------------------------- | ------- | --------------------- | ----- |
| `finish`       | Upper facing                      | plaster | plaster, brick, stone | —     |
| `baseFinish`   | Lower facing                      | plaster | plaster, stone, brick | —     |
| `baseFloors`   | Lower colour storeys              | 1       | 0…6                   | 1     |
| `rusticated`   | Storeys with ashlar joints        | 1       | 0…6                   | 1     |
| `courses`      | Courses per rusticated storey     | 9       | 4…13                  | 1     |
| `joint`        | Rustication groove                | 0.024   | 0…0.045 m             | 0.001 |
| `crossJoints`  | Vertical staggered joints         | 0.64    | 0…1                   | 0.01  |
| `belt`         | String course at base transition  | 0.25    | 0…0.5 m               | 0.01  |
| `relief`       | Pilaster projection               | 0.19    | 0.06…0.32 m           | 0.01  |
| `capital`      | Capital spread                    | 0.74    | 0…1                   | 0.01  |
| `flutes`       | Fillets per shaft                 | 2       | 0…5                   | 1     |
| `orderSpacing` | Pilaster interval · 0 off         | 2       | 0…6                   | 1     |
| `orderStart`   | First ordered storey              | 2       | 1…6                   | 1     |
| `paired`       | Separate paired shafts            | 0.9     | 0…1                   | 0.01  |
| `herms`        | Carved pair below balcony         | 0.84    | 0…1                   | 0.01  |
| `pierHerms`    | Sculpted brackets below pilasters | 0       | 0…1                   | 0.01  |
| `pilaster`     | Pilaster width                    | 0.49    | 0.18…0.75 m           | 0.01  |
| `medallion`    | Cast rosette size                 | 0.85    | 0…1                   | 0.01  |

### Virtual rooms

Each complete sash, including its transoms, shares one room. The two occupancy controls affect only the virtual space seen through intact glazing. Choose from residential, office, retail, hotel, civic and service uses without changing geometry or adding physical rooms.

| Key         | Zone              | Default     |
| ----------- | ----------------- | ----------- |
| `streetUse` | Ground floor      | residential |
| `upperUse`  | All higher floors | residential |

### Windows and portals

| Key             | Role                            | Initial | Domain      | Step  |
| --------------- | ------------------------------- | ------- | ----------- | ----- |
| `sill`          | Window sill height              | 0.79    | 0.56…1.13 m | 0.01  |
| `reveal`        | Glass recess                    | 0.16    | 0.08…0.24 m | 0.01  |
| `frame`         | Joinery width                   | 0.074   | 0.04…0.11 m | 0.001 |
| `replacement`   | Replaced sash proportion        | 0.7     | 0…1         | 0.01  |
| `doorWidth`     | Double leaf clear width         | 1.69    | 1.22…2.2 m  | 0.01  |
| `doorHeight`    | Entry leaf height               | 2.37    | 2.08…2.85 m | 0.01  |
| `arch`          | Portal fanlight rise            | 0.83    | 0…1.22 m    | 0.01  |
| `jamb`          | Portal jamb width               | 0.24    | 0.12…0.36 m | 0.01  |
| `landing`       | Stoop run                       | 1.31    | 1.18…2 m    | 0.01  |
| `step`          | Maximum stair rise              | 0.16    | 0.12…0.2 m  | 0.01  |
| `tread`         | Stair run                       | 0.33    | 0.26…0.45 m | 0.01  |
| `openingWidth`  | Clear window span               | 1.47    | 0.84…3.1 m  | 0.01  |
| `openingHeight` | Light height incl. head         | 2.8     | 1.5…4 m     | 0.01  |
| `groundWidth`   | Ground width / bay              | 0.44    | 0.3…0.82    | 0.01  |
| `groundRise`    | Ground fanlight rise / radius   | 0.2     | 0…1         | 0.01  |
| `upperRise`     | Upper fanlight rise / radius    | 0.32    | 0…1         | 0.01  |
| `axisRise`      | Pavilion fanlight rise / radius | 1       | 0…1         | 0.01  |
| `axisWidth`     | Pavilion opening / bay          | 0.62    | 0.34…0.84   | 0.01  |
| `lights`        | Sash divisions                  | 2       | 1…5         | 1     |
| `fanRays`       | Fanlight spokes                 | 3       | 0…9         | 1     |
| `transom`       | Transom from sill               | 0.7     | 0.3…0.93    | 0.01  |
| `surround`      | Opening moulding width          | 0.13    | 0…0.25 m    | 0.01  |
| `hoodRise`      | Window pediment rise            | 0.31    | 0…0.6 m     | 0.01  |
| `hoodRound`     | Raked to segmental window hood  | 0.74    | 0…1         | 0.01  |
| `hoodPeriod`    | Hood interval · 0 off           | 1       | 0…6         | 1     |

### Balconies and porticoes

| Key             | Role                                 | Initial | Domain      | Step |
| --------------- | ------------------------------------ | ------- | ----------- | ---- |
| `cantilever`    | Slab projection                      | 0.94    | 0.48…1.55 m | 0.01 |
| `railHeight`    | Rail height                          | 0.98    | 0.82…1.21 m | 0.01 |
| `spindles`      | Spindles across front                | 11      | 6…18        | 1    |
| `brackets`      | Supporting console drop              | 0.41    | 0…0.63 m    | 0.01 |
| `stoneRails`    | Balustrade vs iron                   | 0.28    | 0…1         | 0.01 |
| `balconyFloor`  | Main balcony storey · 0 off          | 2       | 0…6         | 1    |
| `balconyRepeat` | Repeat decks every N levels · 0 once | 0       | 0…4         | 1    |
| `balconyWidth`  | Main balcony span in bays            | 1.14    | 0.7…3       | 0.01 |
| `extraStack`    | Extra balcony interval · 0 off       | 0       | 0…8         | 1    |
| `portico`       | Portico columns                      | 0       | 0…4         | 1    |
| `columnRadius`  | Portico shaft radius                 | 0.2     | 0.11…0.4 m  | 0.01 |

### Crown and roof

| Key             | Role                           | Initial | Domain           | Step |
| --------------- | ------------------------------ | ------- | ---------------- | ---- |
| `pitch`         | Pitch                          | 12      | 6…27°            | 1    |
| `chimneys`      | Stacks per roof                | 3       | 0…9              | 1    |
| `chimneyRise`   | Stack rise above roof          | 0.91    | 0.58…1.9 m       | 0.01 |
| `roof`          | Slope layout                   | hip     | hip, flat, gable | —    |
| `cornice`       | Cornice projection             | 0.47    | 0.17…0.85 m      | 0.01 |
| `dentilPitch`   | Dentil spacing · 0 off         | 0.26    | 0…0.8 m          | 0.01 |
| `attic`         | Parapet height                 | 0.26    | 0.13…0.9 m       | 0.01 |
| `balustrade`    | Roof balustrade                | 0.44    | 0…1.1 m          | 0.01 |
| `pedimentRise`  | Pavilion pediment rise         | 1.46    | 0…3.5 m          | 0.01 |
| `pedimentSpan`  | Pavilion pediment span in bays | 2.12    | 0.84…3.6         | 0.01 |
| `pedimentRound` | Triangle to segmental attic    | 0.96    | 0…1              | 0.01 |

### Tower and cupolas

| Key          | Role                          | Initial | Domain     | Step |
| ------------ | ----------------------------- | ------- | ---------- | ---- |
| `cupolas`    | Corner domes                  | 0       | 0…4        | 1    |
| `oriel`      | Front corner oriel projection | 0       | 0…1        | 0.01 |
| `orielStart` | First projecting floor        | 2       | 1…6        | 1    |
| `drum`       | Cupola drum height            | 0.93    | 0.4…5 m    | 0.01 |
| `radius`     | Drum radius                   | 1.86    | 0.78…3.5 m | 0.01 |
| `dome`       | Cupola rise                   | 1.92    | 0.45…5 m   | 0.01 |
| `bulge`      | Bell to rounded cap           | 0.83    | 0…1        | 0.01 |
| `lantern`    | Lantern height                | 0.55    | 0…1.8 m    | 0.01 |
| `spire`      | Finial rise                   | 1.34    | 0…5.4 m    | 0.01 |
| `ribs`       | Standing seams on cap         | 12      | 0…28       | 1    |

### Wear and repairs

| Key           | Role                         | Initial | Domain       | Step  |
| ------------- | ---------------------------- | ------- | ------------ | ----- |
| `abandonment` | Neglect and exposure         | 0.12    | 0…1          | 0.01  |
| `cracks`      | Cracked plaster incidence    | 0.06    | 0…1          | 0.01  |
| `fissure`     | Crack mouth                  | 0.018   | 0.006…0.06 m | 0.001 |
| `shattered`   | Breakage of remaining panes  | 0       | 0…1          | 0.01  |
| `missing`     | Lost glazing fraction        | 0       | 0…1          | 0.01  |
| `boards`      | Boarding of damaged openings | 0       | 0…1          | 0.01  |
| `scars`       | Damp and spall marks         | 0.12    | 0…1          | 0.01  |
| `age`         | Pigment fading               | 0.27    | 0…1          | 0.01  |
| `grime`       | Surface deposits             | 0.19    | 0…1          | 0.01  |
| `wear`        | Finish erosion               | 0.24    | 0…1          | 0.01  |
| `repairs`     | Plaster repairs              | 0.11    | 0…1          | 0.01  |
| `scatter`     | Pigment variation            | 0.19    | 0…1          | 0.01  |
| `rust`        | Metal oxidation              | 0.23    | 0…1          | 0.01  |
| `glassHaze`   | Glass contamination          | 0.14    | 0…1          | 0.01  |
| `roughness`   | Wall roughness               | 0.82    | 0.42…1       | 0.01  |

### Palette

| Key            | Role                 | Initial | Domain       | Step |
| -------------- | -------------------- | ------- | ------------ | ---- |
| `wallColour`   | Main wall            | #F1AD48 | 0…16,777,215 | 1    |
| `baseColour`   | Lower order          | #EEB566 | 0…16,777,215 | 1    |
| `upperColour`  | Upper order          | #F1AD48 | 0…16,777,215 | 1    |
| `stoneColour`  | Cut stone            | #E8DBC4 | 0…16,777,215 | 1    |
| `trimColour`   | Cornice and moulding | #FFEFCF | 0…16,777,215 | 1    |
| `plinthColour` | Stone plinth         | #6C5148 | 0…16,777,215 | 1    |
| `frameColour`  | Repainted frames     | #EFE6D5 | 0…16,777,215 | 1    |
| `timberColour` | Original joinery     | #795641 | 0…16,777,215 | 1    |
| `glassColour`  | Glazing              | #526773 | 0…16,777,215 | 1    |
| `railColour`   | Ironwork             | #423839 | 0…16,777,215 | 1    |
| `roofColour`   | Roof sheet           | #706E67 | 0…16,777,215 | 1    |
| `metalColour`  | Downpipes and coping | #6E6054 | 0…16,777,215 | 1    |
| `doorColour`   | Entry door           | #624037 | 0…16,777,215 | 1    |

## Fitted street shop glazing

`displayWidth` is an optional clear width in metres. Zero keeps the original divided sash without changing an existing saved recipe. A fitted insert is only placed in an intact non-door bay of the main ground-floor retail frontage. It does not widen side or yard windows or invent new entrances. At least 540 mm of masonry remains to each pier centreline; tall pilasters and larger mouldings require a wider return. If the aperture cannot fit a 1.85 m clear span and a 1.6 m straight opening below the fanlight, the original sash remains.

The insert keeps the original sill datum, arch and exterior wall plane. A fixed lower plate sits below two physically separate upper lights, supported by a continuous transom and an upper-only mullion. The frame is recessed at every LOD; Near plates have thickness while Mid and Far retain separate outward panes. The historic door leaves, swing, approach and foundation remain untouched. The modern Russian urban resolver may widen a qualifying street-facing residential building's retail bay to fit the insert, but only where its masonry bay allows at least 2.1 m; the shared yard and commercial stock remain independent.

## Reproduce

The [integration tests](../../../tests/integration/assets/russia-historic.test.ts) exercise the card, stock, tier changes, geometry constraints, three signed schedules and independently seeded defects. From the repository root:

```bash
npx vitest run tests/integration/assets/russia-historic.test.ts
SCENURGY_NO_GAMEPADS=1 SCENURGY_REVIEW_WIDTH=1280 SCENURGY_REVIEW_SCOPED=1 node tools/provider-fixtures/asset-review.mjs .historic-review asset-packs/russia/historic/views.json
```

## Street galleries

Set `interior: true` (boolean, off by default) in Models or in the Russia
1.1 recipe. All street portals land on a common passage facing a 3.2 m
dogleg stair. The [public plan](../interiors/public.ts) reads `streetUse` on
the first floor and `upperUse` above. Retail and ground civic halls stay open.
Residential and hotel suites have wider rooms. Other uses subdivide at
office spacing. The [section rules](../interiors/README.md) size the stair
for the taller pitch and preserve the well through every occupied floor.
The [side wings](wing.ts) bridge the reveal at every common storey.
Each return wall clips to the wing depth and setback, including partial
bay intersections. Longer wings have communicating rooms. Lime plaster
and painted lower panels use the plinth pigment and timber caps.

The SDK keeps clear entry frames. Models retains the opened hinges.
Broken apertures have no opaque stop in this mode. Openings, floors and
partitions survive all three distance tiers. The [walk replay](../../../tests/integration/vector/building-walk.test.ts)
exercises the changed footprint at each tier. Run `npx vitest run tests/integration/vector/building-walk.test.ts tests/integration/assets/russia-historic.test.ts` from the root.

![Entrance hall](lobby.png)
![Upper gallery](gallery.png)

With Vite on port 5186 run
`node --experimental-strip-types tools/provider-fixtures/interior-views.mjs russia historic 0`
and repeat with index 1. Both HD studio sheets were inspected. Preset 0
uses 25,280 / 10,918 / 5,999 triangles and 1,568,928 / 788,580 / 428,738
bytes of geometry streams in Near / Mid / Far. Page and SDK limits apply
independently to larger authored combinations.
