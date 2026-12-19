# Skyscrapers / Небоскрёбы

[Russia](../README.md) · [Controls, defaults and units](controls.md) · [Preset values](gallery.ts) · [Cameras](views.json) · [Provider](index.ts)

**Models → Russia → Public and commercial buildings → Skyscrapers**. Choose one of the examples below, then change any of its dimensions. Every example goes through the same `russia:skyscrapers` provider; there is no tower-name, district or style switch in the loft. The examples are original, editable exterior studies of the supplied skyline references, not measured replicas or an automatic city layout.

| Example | Construction |
| --- | --- |
| [Эволюция](https://citymoscow.ru/towers/evolution/) | Alternate white spandrels, four continuous helicoidal corner wraps, rotating floor plates and an open bowed crown. |
| [Меркурий Тауэр](https://citymoscow.ru/towers/merkuriy/) | Copper glazing, unevenly spaced asymmetric shoulders with inclined leading edges, dark mechanical floors and projecting diagonal trim. |
| [Империя](https://citymoscow.ru/towers/imperiya/) | Green curtain, elliptical indentation, raised frame and cross ties. The ellipse is not a tunnel. |
| [Город Столиц](https://citymoscow.ru/towers/gorod-stolic/) | Москва and Санкт-Петербург: different heights, counter-turned rectangular blocks, displaced centre lines and a common plinth. |
| [Башня Федерация](https://citymoscow.ru/towers/bashnya-federaciya/) | Восток and Запад: rounded narrowing sections, mirrored roof cuts, dark transfer floors. |
| [Башня на Набережной](https://citymoscow.ru/towers/na-naberezhnoy/) | Three graduated curved blocks C, B and A on one base. |
| Три цилиндра | Three tall round shafts: an unlabelled silhouette study, not an attribution to another named landmark. |

Names and nominal elevations were cross-checked against the [Moscow City tower directory](https://citymoscow.ru/about/towers). The setbacks, footprints and visible floor bands are adjustable interpretations, not surveys of the owners’ plans.

![Evolution](helix.jpg)
![Mercury Tower](mercury.jpg)
![Imperia](imperia.jpg)
![City of Capitals](capitals.jpg)
![Federation](federation.jpg)
![Tower on the Embankment](embankment.jpg)
![Cylindrical study](cluster.jpg)

## From one plate to a group

- **Plan.** Right-handed metres, +Y up, +Z toward the lobby, grade at Y=0. [Site planning](plates.ts) includes lateral swing, stagger, mirrored companion rotation, the shared base and a minimum plaza margin. `height` is a nominal datum including podium and crown. Roof cuts lower the high span; trim, plant and optional mast may project above it. Relative companion heights refer to the main datum. The podium takes at most 32% of that height; a short companion retains at least 8 m above it. The crown is capped at 22% of the available rise. Companion floor counts of zero derive their value from the main count. The count is constrained by available rise (2.4 m nominal pitch, at least three bands); the podium fits complete 3 m bands. With the default exterior these are façade modules, not navigable floors.
- **Loft.** [Block boundaries](plates.ts) reserve at least two storeys for each block before redistributing the remainder with `deckBias`. Increase `tiers` to see the stepped contraction, bias, displacement and counterrotation. In contrast, `taper`, `twist` and `waist` apply continuously across the total height. `repeatSlope` transfers the top cut onto intermediate shoulders. Upper blocks continue down into those inclined transfer decks, rather than hanging over a gap. The circular corners blend into short flats. `pinch` independently narrows the back.
- **Curtain.** [Sheet geometry](loft.ts) and [details](details.ts) share a floor chart. The edge ribbon wraps each corner; the alternate stripe competes with the minimum spandrel width. Zero values suppress the corresponding ribbon, stripe, mechanical belt, diagonal, oval, crown, service plant or antenna. `ovalHeight` and `ribs` apply to a nonzero oval, `rake` to a nonzero diagonal, `bow` to an installed crown. A heavily rounded plate has little flat width left for an oval. `clearShare` controls the fraction of clear vision units versus reflective coated glass. The twisted example uses a continuous reflective upper curtain to avoid spurious vertical room projections on its inclined panes. `use` changes the tower's sealed-glass occupancy, while the podium remains retail.
- **Appearance.** [PBR stock](finishes.ts) keeps the masonry, enamel, metal, spandrel and vision glass separate. Per-panel variation is a stable seed-based lot difference, never a painted light source. Intact upright quads can use the shared renderer's room projection; steep faces and destruction inspections do not invent rooms. Material quality is independent of tessellation and distance.
- **Exterior limits.** With `interior` omitted or false the original shell remains. No operable door, interiors, elevator travel or through-port are advertised. SDK contact proxies are block boxes, not navigation meshes of the curved walls. Detailed pane addresses are for Models; the static provider and opted-in damage path group thin surfaces by floor. Flight damage keeps foundation stock fixed, treats enclosed masonry as solid and lets glass break separately from the metal edges. The open crown and spaces between shafts are outside the solid stock. There is no persistent simulation or automatic World placement.

## Fitting a vertical stair

The [plate solver](fit.ts) fits a straight core through *all* the shifted blocks
of a shaft. Its input is a range-checked survey in metres. Work is bounded by
the number of floor bands times four sides, corner stations and 49 candidate
depths. The solver has no mesh or renderer dependencies beyond the common
[stair dimension rule](../../buildings/houses/interior/flight.ts). Each outward
unit normal imposes a linear bound on the stair centre after subtracting the
required landing rectangle, 380 mm of service clearance and the possible
atrium indentation. Empty intersections explicitly reject the request.
The resulting rectangular inner envelopes can vary on either side of the
stair, leaving a ventilated cavity between the glazing layers. Only the
lower eave is usable for the ceiling. Inclined shoulders transfer at the same
height in adjoining blocks. Exceptionally high bays gain intermediate levels
and short roof bands combine to retain at least 2.39 m of structural pitch.
The solver alone provides no playable geometry.

Run `npx vitest run tests/unit/tower-fit.test.ts` for the
[seven authored shapes and adverse controls](../../../tests/unit/tower-fit.test.ts).
The test independently checks every fitted corner against finer curtain chords,
as well as shaft clearance, transfer continuity, steepness and cancellation.

## Occupied high-rise

Enable **Build walkable interiors** or pass `interior: true` to the native builder.
Existing exterior recipes omit the disabled flag. The [occupied survey](interior.ts)
replaces the podium core and loft backing. Three 180 mm steps reach the single
street opening at local +Z. One cross aisle connects all independent stairs to the
retail screens. The four strips of a deck wrap a measured 2.52 m return stair.
At a shoulder, separate 80 mm half-slabs close the lower and upper outlines
without closing the stair. The final landing guards the unused upward flight.
There is no lift, rooftop access or furniture.

`use` selects office, hotel or civic corridor spacing, private residential
rooms with a second doorway where the width permits, or open service and
retail floors. Door positions depend on the floor, side, bay and seed.
Narrow sides without room for a suite stay open. The occupied rectangle sits
inside a separate twisting weather screen. The space between skins is a service
void. The inner panes, partitions, treads, beams and spandrels are surveyed
separately. Direct RPG sweeps can also strike individual outer panes, mullions and
opaque curtain bands. The exterior screen has no pedestrian volume of its own.
[Stone, wood and plaster](finishes.ts) use the existing procedural stock renderer.

![Shared retail stairs and colonnade](concourse.png)
![Office floor](office.png)
![Residential landing](residential.png)

With Vite on port 5186 run
`node --experimental-strip-types tools/provider-fixtures/interior-views.mjs russia skyscrapers 0`
and repeat with index 3. These HD studio captures are review candidates.
Measured Near/Mid/Far mesh costs exclude metadata, staging and GPU allocations.

| Occupied example | Triangles | Source bytes | Batches |
| --- | --- | --- | --- |
| Twisting offices | 138440 / 94436 / 88364 | 8255856 / 5879640 / 5551752 | 14 / 13 / 13 |
| Twin residential towers | 412456 / 293660 / 280012 | 26730584 / 19562792 / 18806072 | 15 / 14 / 14 |

The [explicit commercial pin](../../generation/resolver/landmarks.ts) is
`russia.skyscrapers`. A 45 m hotel with eight levels above a single lobby,
22 m width and depth, 45 degrees of twist, two blocks, a 5 m podium,
2 m projection, 4 m crown and zero roof slope is exercised in the
[walking replay](../../../tests/integration/vector/building-walk.test.ts).
Its top guest door is reached across the transfer at every LOD. Large groups
can exceed the 16 MiB page, collision grid or signed SDK record caps. The
twin example above is a Models example only. Costs grow with total floor
count times stair, suite and curtain modules. The [provider suite](../../../tests/integration/assets/russia-skyscrapers.test.ts)
also measures the exterior, the shared podium and native semantic bindings.

## Drawing budgets

Eco uses fewer glazing modules and curve stations. Standard adds mullions and roof detailing. High adds projecting sills, finer rims and guards. Ultra adds folded returns, gaskets and crown bracing. Mid and Far ignore the selected Near budget. Counts below are geometry triangles from the actual Models projection, without optional damage. Bytes are the measured Ultra mesh payload; they exclude scene, texture and GPU overhead.

| Example | Near Eco | Near Standard | Near High | Near Ultra | Mid | Far | Ultra bytes | Batches |
| --- |---:|---:|---:|---:|---:|---:|---:|---:|
| Evolution | 14,368 | 31,180 | 37,948 | 51,052 | 5,128 | 1,504 | 2,965,832 | 12 |
| Mercury | 16,548 | 36,572 | 46,356 | 69,140 | 7,616 | 2,408 | 4,038,712 | 11 |
| Imperia | 13,956 | 31,692 | 40,620 | 57,180 | 5,808 | 1,728 | 3,352,552 | 11 |
| Capitals | 27,476 | 60,104 | 76,404 | 107,372 | 10,164 | 3,988 | 6,649,216 | 11 |
| Federation | 33,704 | 57,004 | 90,088 | 149,680 | 22,712 | 3,560 | 9,150,968 | 11 |
| Embankment | 25,012 | 40,484 | 62,256 | 105,760 | 16,864 | 3,424 | 6,421,616 | 11 |
| Cylinder study | 37,476 | 62,916 | 101,496 | 181,800 | 27,792 | 4,032 | 11,070,144 | 11 |

## Detail views and reproduction

![Crown detail](crown.jpg)
![Retail podium detail](lobby.jpg)
![Transfer detail](transfer.jpg)

Recreate these views from the repository root with Near geometry, Ultra detail and Ultra materials on the shared landscape stage (Babylon in Chromium, 1248 × 702). No photograph is used as a texture. These are rendering checks, not a mobile frame-rate benchmark.

```sh
npx vitest run tests/integration/assets/russia-skyscrapers.test.ts
SCENURGY_REVIEW_WIDTH=1248 SCENURGY_REVIEW_SCOPED=1 node tools/provider-fixtures/asset-review.mjs ./test-results/skyscrapers asset-packs/russia/skyscrapers/views.json
```
