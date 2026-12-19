# Urban civic and commercial buildings · Городские общественно-деловые здания

[Russia](../README.md) / Public and commercial buildings / [Civic-commercial card](gallery.ts) · [SDK provider](index.ts)

Start with an example in **Models → Russia → Public and commercial buildings**. The geometry depends on measured components, not a choice between hotel, administration and office. This family covers a public podium and a regular upper slab with different facade systems. The interior switch adds circulation and empty rooms. For speculative mixed-use plans with interior options see [Commercial](../../buildings/commercial/README.md); for a lower masonry house with full classical ornament see [Historic](../historic/README.md).

For example, keep the _Institute slab_ mass and set `screenFirst` to 2, `screenWidth` to 3 and `screenPeriod` to 0. A glazed strip is not a single pane: each occupied storey retains its own panel, pressure caps and opaque thermal band. Set `endDecks` to 2 for two side galleries. Neither change determines what happens inside the building.

## Presets

All eight [camera recipes](views.json) are real Babylon captures at Near, Ultra geometry and Ultra materials. These are procedural studies, not surveyed replicas.

**Stepped business centre.** Unequal podium returns, terracotta blades, alternating curtain and mineral sectors and a raised plant room.

![Stepped business centre: Unequal podium returns, terracotta blades, alternating curtain and mineral sectors and a raised plant room.](business.jpg)

**Institute slab.** Tall panel slab, ribbon lights and repeated retrofit condensers above a high plinth.

![Institute slab: Tall panel slab, ribbon lights and repeated retrofit condensers above a high plinth.](institute.jpg)

**Mirrored bank.** A pressure-capped screen and lateral galleries with segmented smoked guards.

![Mirrored bank: A pressure-capped screen and lateral galleries with segmented smoked guards.](bank.jpg)

**Bowed city offices.** Three-light projecting bays above a rusticated lower order. Slender round shafts split the upper bay grid.

![Bowed city offices: Three-light projecting bays above a rusticated lower order. Slender round shafts split the upper bay grid.](bow.jpg)

**Civic arcades.** Street arches, giant columns and two ribbed, metal-clad domes.

![Civic arcades: Street arches, giant columns and two ribbed, metal-clad domes.](arcades.jpg)

**Stripe office.** An off-centre glazed strip, striped spandrels and a shallow entrance shelter.

![Stripe office: An off-centre glazed strip, striped spandrels and a shallow entrance shelter.](stripe.jpg)

**Unfinished annex.** Incomplete glazing, repairs and independently seeded cracks beside a dark stair strip.

![Unfinished annex: Incomplete glazing, repairs and independently seeded cracks beside a dark stair strip.](annex.jpg)

**Long hotel.** A regular twenty-nine-bay grid, raised entrance fascia, ventilated attic and freestanding roof lettering.

![Long hotel: A regular twenty-nine-bay grid, raised entrance fascia, ventilated attic and freestanding roof lettering.](hotel.jpg)

## Measured system

- [Survey](survey.ts): +Z is the street front, +X runs along it, +Y points up. The upper slab is centred at the origin. Its footprint is `bays × bayWidth` by `depth`. Side projections add that many whole bays at either end of the podium. `forecourt` and `yard` are projections, not world offsets. The podium wraps the stationary upper slab. Podium height is limited to at most `floors − 1` storeys. The upper datum is `plinth + groundHeight + (floors − 1) × storeyHeight`.
- Ground entrances start at the middle upper bay, shift by `entranceOffset` and stop at the podium edge. A positive `entrancePeriod` repeats the entrance on both sides. A [portal](../stalinka/openings.ts) is genuine joinery with its own movable double leaves, handles and hinges. Select an entrance in Models to change its opening after construction. Landing, stairs and canopy respect the available span. A short or narrow canopy omits its columns.
- [Facade](frontage.ts): `screenFirst` is a one-based bay index on the upper grid. A period of zero gives a single run; a positive period repeats it. The vertical range is inclusive; a reversed range produces no curtain. `backScreen` repeats the rhythm on the opposing elevation in its own coordinates. An entrance takes precedence at grade. End piers reserve their punched openings before curved bays, curved bays before curtain panels. Ordinary lights and damaged sashes share the [measured window kit](../historic/joinery.ts). Extra mullions are hardware on a unitized panel, not extra rooms.
- A bow projects on each `bowEvery`-th bay from `bowStart` upward. Its three facets are separate, so each light has its own normal, glazing, breakage and local address. Column and blade faces are measured at pier lines. The raised end volumes clip to less than half the total number of bays per edge. `blankReturns` counts from the yard; a front gallery takes priority over a blind return.
- [Terraces and roof](terraces.ts): end galleries only occur above the podium. `deckBays` fits the available side length. A smoked glass guard is physical brittle stock without an apartment chart. The service attic above the last room is not counted as a floor. The operator can combine corner domes, vents, an overrun and metal letters. `header` chooses one of five supported words, not free text, and the rack fits the roof. It never changes the building use or proportions.
- [Finishes](finishes.ts): mineral facings, metal pressure caps, painted units, timber, glass and enamel remain distinct. Coating wear, pigmentation and finish roughness are intrinsic. `glassColour` specifies the curtain coating. `filterContrast` dims ordinary punched panes relative to it, up to 80% at full strength. Both keep the shared, angle-dependent optical effect. Lighting, reflections and the HD/Ultra virtual room depth belong to the renderer. `abandonment` affects wear, pigment, haze and oxidation, not `cracks`, `missing` or `shattered`. Cracks and repairs belong to masonry, not unsupported decals across glass. Missing glass takes precedence; shattering applies to remaining panes. Boards apply only to damaged lights. These controls describe independent incidence, not guaranteed incident counts.
- [Runtime](../architecture.ts): `destructible` is an optional Models inspection mode, off by default. In exterior-only mode the two occupied volumes meet at the transfer plane, with neither a fictitious room nor an access port. The grade and real steps anchor the building. A damaged exterior-only window has an opaque stop and surviving glass, if present, is distinct from that stop. Door motion and local damage do not change signed SDK recipes. `russia:civic-commercial` is an installable provider, not automatic vector-city placement.

## Detail and device choice

`seed` is a Models integer from 1 through 99,999. `lod` selects Near, Mid or Far. Geometry and material tiers are separate. Eco retains storey, footprint and opening positions but omits close hardware. Higher geometry samples column and dome profiles, adds service grilles, joints and pressure caps. More distant schedules replace relief with simpler faces. The signed SDK uses three fixed distance schedules; a Models quality selection is not a fourth signed recipe.

Measured asset geometry for the business-centre camera, with the same seed and material tier:

| Geometry | LOD  | Triangles | Geometry draws | Mesh bytes |
| -------- | ---- | --------: | -------------: | ---------: |
| Eco      | Near |    35,392 |             15 |  2,546,880 |
| Standard | Near |    44,342 |             17 |  3,036,740 |
| High     | Near |    46,334 |             17 |  3,144,276 |
| Ultra    | Near |    49,556 |             17 |  3,321,112 |
| Ultra    | Mid  |    15,038 |             13 |  1,163,412 |
| Ultra    | Far  |     7,986 |             12 |    662,540 |

The eight Ultra/Near examples span 22,776–101,362 triangles. This measures the selected assets, not the entire scene or device FPS. Start with Eco and Mid or Far on constrained devices. A very long tower with densely divided glazing can exceed the Models or SDK record and drawing budgets. Reduce bay counts and subdivisions rather than relying on silent coarsening.

## Parameter reference

The [schema](parameters.ts) validates sparse SDK values before construction. Initial values below precede preset overrides. Lengths are in metres unless noted. Step 1 denotes whole numbers; a dash denotes a finite selection. Pass integer sRGB8 values to the SDK for colour swatches.

### Podium and slab

| Key              | Role                                  | Initial | Domain      | Step |
| ---------------- | ------------------------------------- | ------- | ----------- | ---- |
| `bays`           | Upper front bays                      | 8       | 3…32        | 1    |
| `endBays`        | Upper end bays                        | 4       | 2…9         | 1    |
| `bayWidth`       | Bay pitch                             | 3.8     | 2.8…6 m     | 0.05 |
| `depth`          | Slab depth                            | 16      | 11…38 m     | 0.1  |
| `floors`         | Storeys including lobby               | 7       | 2…24        | 1    |
| `plinth`         | Street threshold                      | 0.39    | 0.14…1.8 m  | 0.01 |
| `groundHeight`   | Entrance storey                       | 4.6     | 3.4…7 m     | 0.05 |
| `storeyHeight`   | Typical storey                        | 3.35    | 3…5.4 m     | 0.05 |
| `podiumFloors`   | Podium storeys                        | 1       | 1…4         | 1    |
| `westBays`       | Podium extension −X                   | 1       | 0…6         | 1    |
| `eastBays`       | Podium extension +X                   | 1       | 0…6         | 1    |
| `forecourt`      | Front podium projection               | 2.9     | 0…14 m      | 0.1  |
| `yard`           | Rear podium projection                | 0.8     | 0…12 m      | 0.1  |
| `terrace`        | Podium fascia height                  | 0.37    | 0.12…0.84 m | 0.01 |
| `entranceOffset` | Entrance shift in podium bays         | 0       | -16…16      | 1    |
| `entrancePeriod` | Repeat entrance every N bays · 0 once | 0       | 0…15        | 1    |
| `canopy`         | Canopy reach · 0 off                  | 2.9     | 0…7 m       | 0.05 |
| `canopyWidth`    | Canopy width in bays                  | 2.4     | 0.8…5       | 0.05 |
| `canopyBand`     | Canopy fascia                         | 0.36    | 0.08…0.8 m  | 0.01 |
| `postRadius`     | Canopy post radius · 0 cantilever     | 0.14    | 0…0.32 m    | 0.01 |

### Virtual rooms

Each complete sash, including its transoms, shares one room. The two occupancy controls affect only the virtual space seen through intact glazing. Choose from residential, office, retail, hotel, civic and service uses without changing geometry or adding physical rooms.

| Key         | Zone              | Default |
| ----------- | ----------------- | ------- |
| `streetUse` | Ground floor      | civic   |
| `upperUse`  | All higher floors | office  |

### Facings and orders

| Key            | Role                                  | Initial | Domain      | Step |
| -------------- | ------------------------------------- | ------- | ----------- | ---- |
| `openingWidth` | Upper clear span                      | 2.52    | 0.8…5.2 m   | 0.02 |
| `podiumWidth`  | Mezzanine width / bay                 | 0.76    | 0.25…0.91   | 0.01 |
| `podiumSill`   | Shop sill                             | 0.32    | 0.1…1.15 m  | 0.01 |
| `rusticated`   | Bonded storeys from bottom            | 1       | 0…24        | 1    |
| `blankReturns` | Blind end bays from rear              | 0       | 0…9         | 1    |
| `bandStart`    | First cladding stripe (storey)        | 2       | 1…24        | 1    |
| `bandRepeat`   | Stripe interval · 0 off               | 0       | 0…10        | 1    |
| `stripe`       | Cladding stripe height                | 0.34    | 0.08…0.64 m | 0.01 |
| `finEvery`     | Vertical blade interval · 0 off       | 2       | 0…10        | 1    |
| `finWidth`     | Blade face                            | 0.24    | 0.06…0.9 m  | 0.01 |
| `finDepth`     | Blade projection                      | 0.39    | 0.08…1.15 m | 0.01 |
| `finInset`     | Blade setback from roof               | 0.2     | 0…5 m       | 0.1  |
| `twin`         | Paired shaft separation               | 0       | 0…1         | 0.01 |
| `orderRound`   | Rounded shafts                        | 0       | 0…1         | 0.01 |
| `pierBays`     | Solid end cores (bays per edge)       | 0       | 0…3         | 1    |
| `pierWidth`    | Light width in end cores              | 0.28    | 0.12…0.6    | 0.01 |
| `pierDepth`    | End core relief                       | 0.6     | 0…1.45 m    | 0.05 |
| `cooling`      | Retrofit condenser incidence          | 0.09    | 0…1         | 0.01 |
| `condWidth`    | Condenser width                       | 0.83    | 0.58…1.16 m | 0.01 |
| `bowEvery`     | First and subsequent bow bays · 0 off | 0       | 0…9         | 1    |
| `bowDepth`     | Bay projection                        | 1.1     | 0.15…2.2 m  | 0.01 |
| `bowStart`     | First bow storey                      | 3       | 2…24        | 1    |

### Curtain and galleries

| Key              | Role                                          | Initial | Domain      | Step  |
| ---------------- | --------------------------------------------- | ------- | ----------- | ----- |
| `filterContrast` | Tint of punched panes relative to curtain     | 0       | 0…1         | 0.01  |
| `screenFirst`    | First curtain bay from −X · 1 based           | 2       | 1…32        | 1     |
| `screenWidth`    | Curtain span · 0 off                          | 2       | 0…32        | 1     |
| `screenPeriod`   | Repeat every N bays · 0 once                  | 4       | 0…32        | 1     |
| `screenStart`    | First curtain storey                          | 2       | 1…24        | 1     |
| `screenEnd`      | Last curtain storey                           | 24      | 1…24        | 1     |
| `screenDepth`    | Projection of glass wall                      | 0.34    | 0…1.5 m     | 0.02  |
| `backScreen`     | Repeat curtain rhythm at rear · 1 yes         | 0       | 0…1         | 1     |
| `screenLights`   | Vertical glass divisions                      | 3       | 1…7         | 1     |
| `screenRows`     | Horizontal glass divisions                    | 2       | 1…4         | 1     |
| `mullion`        | Pressure cap width                            | 0.075   | 0.04…0.15 m | 0.005 |
| `spandrel`       | Opaque insulated band                         | 0.63    | 0.12…1.4 m  | 0.01  |
| `projection`     | Projected window band at plinth               | 0.12    | 0…0.6 m     | 0.01  |
| `endDecks`       | Balcony returns · 1 right, 2 both             | 0       | 0…2         | 1     |
| `deckBays`       | Occupied end bays from front                  | 2       | 1…9         | 1     |
| `deckDepth`      | End balcony depth                             | 0.91    | 0.6…2 m     | 0.01  |
| `parapet`        | Balcony guard height                          | 1       | 0.86…1.3 m  | 0.01  |
| `glassRails`     | Guard infill · 0 coated metal, 1 smoked glass | 1       | 0…1         | 1     |

### Roof stock

| Key            | Role                              | Initial | Domain                                 | Step |
| -------------- | --------------------------------- | ------- | -------------------------------------- | ---- |
| `attic`        | Attic band above top light        | 0.65    | 0.18…4.8 m                             | 0.01 |
| `coping`       | Projecting roof edge              | 0.25    | 0.08…0.8 m                             | 0.01 |
| `ventEvery`    | Vent interval in attic · 0 off    | 0       | 0…8                                    | 1    |
| `liftBays`     | Roof plant width in bays · 0 off  | 2       | 0…8                                    | 1    |
| `liftRise`     | Lift overrun height               | 2.4     | 0.6…6 m                                | 0.01 |
| `liftPosition` | Plant position from left to right | 0.58    | 0…1                                    | 0.01 |
| `header`       | Roof lettering                    | none    | none, ОТЕЛЬ, РОССИЯ, БАНК, ОФИС, ЦЕНТР | —    |
| `letterRise`   | Letter height                     | 1.6     | 0.55…3.4 m                             | 0.05 |
| `letterGap`    | Extra letter spacing              | 0.18    | 0…1                                    | 0.01 |
| `enamelGloss`  | Enamel clear coat                 | 0.68    | 0…1                                    | 0.01 |
| `enamelColour` | Opaque spandrel panels            | #344658 | 0…16777215                             | 1    |

### Masonry and orders

| Key           | Role                          | Initial | Domain                | Step  |
| ------------- | ----------------------------- | ------- | --------------------- | ----- |
| `finish`      | Upper facing                  | plaster | plaster, brick, stone | —     |
| `baseFinish`  | Lower facing                  | plaster | plaster, stone, brick | —     |
| `courses`     | Courses per rusticated storey | 9       | 4…13                  | 1     |
| `joint`       | Rustication groove            | 0.024   | 0…0.045 m             | 0.001 |
| `crossJoints` | Vertical staggered joints     | 0.64    | 0…1                   | 0.01  |

### Windows and portals

| Key             | Role                          | Initial | Domain      | Step  |
| --------------- | ----------------------------- | ------- | ----------- | ----- |
| `sill`          | Window sill height            | 0.79    | 0.56…1.13 m | 0.01  |
| `reveal`        | Glass recess                  | 0.16    | 0.08…0.24 m | 0.01  |
| `frame`         | Joinery width                 | 0.074   | 0.04…0.11 m | 0.001 |
| `replacement`   | Replaced sash proportion      | 1       | 0…1         | 0.01  |
| `doorWidth`     | Double leaf clear width       | 1.69    | 1.22…2.2 m  | 0.01  |
| `doorHeight`    | Entry leaf height             | 2.37    | 2.08…2.85 m | 0.01  |
| `arch`          | Portal fanlight rise          | 0       | 0…1.22 m    | 0.01  |
| `jamb`          | Portal jamb width             | 0.24    | 0.12…0.36 m | 0.01  |
| `landing`       | Stoop run                     | 1.31    | 1.18…2 m    | 0.01  |
| `step`          | Maximum stair rise            | 0.16    | 0.12…0.2 m  | 0.01  |
| `tread`         | Stair run                     | 0.33    | 0.26…0.45 m | 0.01  |
| `openingHeight` | Light height incl. head       | 1.91    | 1.5…4 m     | 0.01  |
| `groundWidth`   | Ground width / bay            | 0.76    | 0.3…0.82    | 0.01  |
| `groundRise`    | Ground fanlight rise / radius | 0       | 0…1         | 0.01  |
| `upperRise`     | Upper fanlight rise / radius  | 0       | 0…1         | 0.01  |
| `lights`        | Sash divisions                | 2       | 1…5         | 1     |
| `fanRays`       | Fanlight spokes               | 3       | 0…9         | 1     |
| `transom`       | Transom from sill             | 0.7     | 0.3…0.93    | 0.01  |
| `surround`      | Opening moulding width        | 0       | 0…0.25 m    | 0.01  |

### Tower and cupolas

| Key       | Role                  | Initial | Domain     | Step |
| --------- | --------------------- | ------- | ---------- | ---- |
| `cupolas` | Corner domes          | 0       | 0…4        | 1    |
| `drum`    | Cupola drum height    | 0.93    | 0.4…5 m    | 0.01 |
| `radius`  | Drum radius           | 1.86    | 0.78…3.5 m | 0.01 |
| `dome`    | Cupola rise           | 1.92    | 0.45…5 m   | 0.01 |
| `bulge`   | Bell to rounded cap   | 0.83    | 0…1        | 0.01 |
| `lantern` | Lantern height        | 0.55    | 0…1.8 m    | 0.01 |
| `spire`   | Finial rise           | 1.34    | 0…5.4 m    | 0.01 |
| `ribs`    | Standing seams on cap | 12      | 0…28       | 1    |

### Wear and repairs

| Key           | Role                         | Initial | Domain       | Step  |
| ------------- | ---------------------------- | ------- | ------------ | ----- |
| `abandonment` | Neglect and exposure         | 0.04    | 0…1          | 0.01  |
| `cracks`      | Cracked plaster incidence    | 0.02    | 0…1          | 0.01  |
| `fissure`     | Crack mouth                  | 0.018   | 0.006…0.06 m | 0.001 |
| `shattered`   | Breakage of remaining panes  | 0       | 0…1          | 0.01  |
| `missing`     | Lost glazing fraction        | 0       | 0…1          | 0.01  |
| `boards`      | Boarding of damaged openings | 0       | 0…1          | 0.01  |
| `scars`       | Damp and spall marks         | 0.05    | 0…1          | 0.01  |
| `age`         | Pigment fading               | 0.19    | 0…1          | 0.01  |
| `grime`       | Surface deposits             | 0.19    | 0…1          | 0.01  |
| `wear`        | Finish erosion               | 0.24    | 0…1          | 0.01  |
| `repairs`     | Plaster repairs              | 0.11    | 0…1          | 0.01  |
| `scatter`     | Pigment variation            | 0.19    | 0…1          | 0.01  |
| `rust`        | Metal oxidation              | 0.12    | 0…1          | 0.01  |
| `glassHaze`   | Glass contamination          | 0.08    | 0…1          | 0.01  |
| `roughness`   | Wall roughness               | 0.82    | 0.42…1       | 0.01  |

### Palette

| Key            | Role                 | Initial | Domain     | Step |
| -------------- | -------------------- | ------- | ---------- | ---- |
| `wallColour`   | Main wall            | #E4DCD3 | 0…16777215 | 1    |
| `baseColour`   | Lower order          | #8A888A | 0…16777215 | 1    |
| `upperColour`  | Upper order          | #7B8386 | 0…16777215 | 1    |
| `stoneColour`  | Cut stone            | #E8DBC4 | 0…16777215 | 1    |
| `trimColour`   | Cornice and moulding | #D8D2C8 | 0…16777215 | 1    |
| `plinthColour` | Stone plinth         | #6C5148 | 0…16777215 | 1    |
| `frameColour`  | Repainted frames     | #CFD5D4 | 0…16777215 | 1    |
| `timberColour` | Original joinery     | #795641 | 0…16777215 | 1    |
| `glassColour`  | Glazing              | #536B87 | 0…16777215 | 1    |
| `roofColour`   | Roof sheet           | #706E67 | 0…16777215 | 1    |
| `metalColour`  | Downpipes and coping | #595963 | 0…16777215 | 1    |
| `doorColour`   | Entry door           | #51453E | 0…16777215 | 1    |

## Reproduce

[Integration tests](../../../tests/integration/assets/russia-civic-commercial.test.ts) cover admission, occupied slabs, semantic picks, glass stock, moving leaves, geometry schedules, extreme dimensions, damage and SDK seals. From the repository root:

```bash
npx vitest run tests/integration/assets/russia-civic-commercial.test.ts
SCENURGY_NO_GAMEPADS=1 SCENURGY_REVIEW_WIDTH=1280 SCENURGY_REVIEW_SCOPED=1 node tools/provider-fixtures/asset-review.mjs .civic-review asset-packs/russia/civic-commercial/views.json
```

## Street galleries

Set `interior: true` (boolean, off by default) in Models or in the Russia
1.1 recipe. All street portals land on a common passage facing a 3.2 m
dogleg stair. The [public plan](../interiors/public.ts) reads `streetUse` on
the first floor and `upperUse` above. Retail and ground civic halls stay open.
Residential and hotel suites have wider rooms. Other uses subdivide at
office spacing. The [section rules](../interiors/README.md) size the stair
for the taller pitch and preserve the well through every occupied floor.
The [survey](survey.ts) divides the podium around the upper slab.
Four edge strips include the terrace fascia at the transfer floor and keep
the landing open. [Curtain and bow panels](frontage.ts) have brittle panes,
separate spandrels and side returns. Interior paint picks up the enamel
colour. Lift machinery on the roof has no operational passenger car.

The SDK keeps clear entry frames. Models retains the opened hinges.
Broken apertures have no opaque stop in this mode. Openings, floors and
partitions survive all three distance tiers. The [walk replay](../../../tests/integration/vector/building-walk.test.ts)
exercises the changed footprint at each tier. Run `npx vitest run tests/integration/vector/building-walk.test.ts tests/integration/assets/russia-civic-commercial.test.ts` from the root.

![Entrance hall](lobby.png)
![Upper gallery](gallery.png)

With Vite on port 5186 run
`node --experimental-strip-types tools/provider-fixtures/interior-views.mjs russia civic-commercial 0`
and repeat with index 1. Both HD studio sheets were inspected. Preset 0
uses 126,650 / 55,026 / 43,620 triangles and 8,498,012 / 4,312,716 / 2,854,104
bytes of geometry streams in Near / Mid / Far. Page and SDK limits apply
independently to larger authored combinations.
