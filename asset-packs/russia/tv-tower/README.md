# Television tower · Телебашня

Open **Models → Russia → Communications → Television tower**. Start with an example, then change the dimensions, lattice, decks, equipment or coatings independently. All eight presets are assignments of the [same 74 controls](controls.md), not different builders. The first four interpret the silhouettes of four supplied photographs. They are not surveyed replicas.

| Flared base · red truss and wide foot                    | White network · open double lattice         |
| -------------------------------------------------------- | ------------------------------------------- |
| ![Cross-braced flared base](flared.jpg)                  | ![Counter-wound legs](network.jpg)          |
| **Polar relay · six-sided shaft and drums**              | **Open country · sparse alternating bands** |
| ![Broadcast head and lower service platforms](relay.jpg) | ![Light open frame](country.jpg)            |

## Building a variant

- `height` measures grade to top plate. The slab, skirt, lantern floors and antenna extend **above** it. `base` is a **radius** to the leg centres; the feet, balconies and antennas need additional clearance. +Y is up; `heading` and `bearing` are in degrees from +Z towards +X. Origin is the centre at grade. Use a level support.
- `sides` sets real joints per ring. Set `twist=0` to choose cross, chevron, zigzag or diamond bracing. For the white net use `sides=14`, `twist=2`: every lower joint meets two upper joints offset by ±2 positions. Each line is straight. The waist in a bay comes from the changing radius along those chords, not a texture or a solid tube. `clock` turns the entire next ring by a fraction of a pitch. Intermediate hoops pass through the chords. The builder limits twist and gauge to keep the centre open; head radius has a 1 m floor.
- Change `knee`, `flare` and `curve` together for a steep lower skirt and slender upper stem. `rise` compresses the upper bays without moving the foot or top plate. Straight runs of cable and ladder use the untwisted, unclocked legs only. Their clamps and rungs track each bay independently.
- `decks` counts **additional** platforms. The upper platform is always built. `low` and `high` snap to distinct structural rings, not arbitrary mid-air heights. `dishLevel` and `dishSpread` are fractions of the bay count. Zero spread creates a horizontal bank; use `dishStep=360/dishes` for equal spacing. Brackets on a shared platform project from its outer edge. Deliberately coincident user bearings can still overlap: choose spacing appropriate to the drum diameter.
- `core` adds an actual cast pier; `concrete` changes the lower leg material. Both are zero on the four photo presets. `pod` adds framed glazing around closed equipment floors. A skirt with no floors forms a sealed collar instead. **Panoramic lantern** demonstrates that combination with two floors. **Rusting relay** uses a triangular plan with oxidised enamel. **Diamond web** adds half-bay trusses; **Clocked cage** combines paired generators with a turning plan.

| Ring and leg junctions                                           | Taper and balcony supports                      |
| ---------------------------------------------------------------- | ----------------------------------------------- |
| ![Open truss detail](truss.jpg)                                  | ![Flared support detail](taper.jpg)             |
| **Drum bank**                                                    | **Mast and sector panels**                      |
| ![Anchored relay heads](gallery.jpg)                             | ![Antenna head](radomes.jpg)                    |
| **Glazed lantern**                                               | **Weathered steel**                             |
| ![Sealed observation lantern with individual panes](lantern.jpg) | ![Aged enamel and truss joints](weathering.jpg) |

**Service access.** Where a straight ladder meets a platform, its lower run ends on the underside and the next run starts on the upper face. At Near, a dark inspection cover with a separate raised frame and pull sits beside the rails. Very narrow ledges omit the cover rather than intersect the guardrail. The cover is closed visual stock: it does not open the slab or add navigation.

![Separate ladder runs and the fixed access cover](access.jpg)

## Runtime and rendering

- The [SDK builder](index.ts) uses the same [survey](survey.ts) and the Russia shell provider. It exports a sealed structure with semantic parts and conservative physical proxies, not a walkable room, climb controller, operating transmitter, structural calculation or automatic placement rule. Round load surfaces use crossed, inscribed support strips. Fine rails and braces are not full triangle collision meshes.
- In Models, pick a fitted aviation light to edit **Warning lights**. The installed circuit changes emission after generation. `output` is the rated intensity, not an illumination texture. Set both `beacons` and `tipLight` to zero to omit the circuit. Standard PBR stock separates paint, metal, concrete, glazing and emitters. Material Eco / Standard / HD / Ultra HD is independent of mesh quality; lighting is never baked. Paint loss, fading, grime, concrete age, local repairs and equipment loss are independent. A stable seed varies individual finishes and missing fittings.
- **Destructible** is off by default. Models can opt into the common damage runtime. Only real footing contacts anchor the structure. Metal members, concrete and brittle panes carry separate responses. The closed pier and occupied lantern stock can expose solid sections. No hull spans an empty truss bay, even after a cut. The support graph can retain the crown while alternative paths exist and release it after the remaining paths are lost. This is gameplay separation, not an engineering failure analysis.
- Near geometry samples circular sections at 16 / 24 / 36 / 48 sides through Eco / Standard / High / Ultra. Eco drops most ladder rungs. High and Ultra add clamps, splice hardware, rounded tube sections and radome lips. Mid and Far prioritise the silhouette over inspection hardware, at 12 and 8 sides on the same circular sections. The SDK does not need the Models-only near refinements.

| Footings and fasteners                               | Rusting relay · triangular plan                    |
| ---------------------------------------------------- | -------------------------------------------------- |
| ![Foundation, seat plate and fasteners](footing.jpg) | ![Triangular example after weathering](patina.jpg) |

### Cost and checks

Triangle counts from the Models mesh buffers; not frame rates. Material batches are shared across repeated parts. With damage disabled, no additional fracture recipe is returned.

| Preset        | Near Eco | Near Standard | Near High | Near Ultra |   Mid |   Far |
| ------------- | -------: | ------------: | --------: | ---------: | ----: | ----: |
| Flared base   |    8,268 |        14,732 |    19,700 |     22,180 | 5,340 | 3,092 |
| White network |    8,532 |         8,948 |    14,268 |     19,308 | 4,724 | 4,036 |
| Polar relay   |    8,132 |        16,952 |    23,120 |     26,336 | 5,828 | 4,156 |
| Open country  |    3,488 |         3,768 |     5,532 |      6,636 | 2,388 | 1,572 |

From the repository root:

```sh
npx vitest run tests/integration/assets/russia-tv-tower.test.ts
SCENURGY_REVIEW_SCOPED=1 SCENURGY_REVIEW_WIDTH=1536 node tools/provider-fixtures/asset-review.mjs ./test-results/tower asset-packs/russia/tv-tower/views.json
```

[Checks](../../../tests/integration/assets/russia-tv-tower.test.ts) cover the provider, changed combinations, quality and bounds, semantic ownership, lighting and representative fracture cases. [Review cameras](views.json) are fixed to the listed example dimensions, in metres. Review the new frames before replacing the checked-in images.
