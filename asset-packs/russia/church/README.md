# Orthodox church · Православный храм

**Models → Russia → Sacred architecture → Orthodox church**. Start with one of the eight [editable examples](gallery.ts). The [control reference](controls.md) lists the 90 architectural and finish settings, their units, defaults and ranges, plus seed, LOD and the optional inspection damage switch. There is one provider, `russia:church`. The survey never receives a style, a photograph ID or a preset number.

![White stone nave with a ribbed main cupola, four bell stages and a blind arcade](gilded.jpg)

## Changing the plan

- In [survey.ts](survey.ts), the origin is grade at the centre of the nave. Dimensions are in metres. +Y is up, +Z points to the west portal and −Z to the apses. The eaves, raised porch, stair run, side chapel and tower add to the footprint. The displayed floor area sums the rectangular masses, not the external stairs, curves or upper drums.
- Set `towerWidth` above zero to add a west bell tower. A zero `towerGap` abuts the nave; a positive gap with `gallery = 1` installs the lower narthex and moves the entrance out to the tower. With `gallery = 0` a positive gap leaves the tower detached and both entrances visible. The detached gap cannot shrink through the entrance steps.
- Set `wingScale` above zero to install a smaller side chapel. `wingSide` and `wingShift` move its axis. `linkWidth`, `linkLength` and `linkRise` define the connecting wing. Its footprint is clipped to the adjoining walls and excludes occupied window bays. The chapel reuses the primary facade, roof and cap construction without a second ring of satellites.
- In [site.ts](site.ts), `apseSpan = 0` leaves a plain rear elevation. Otherwise zero, one or two pairs flank the axial apse. Very narrow bays (under 0.81 m pitch) revert to an ordinary wall. The wall behind the apses retains its visible belt and curved gables, but not covered glass. Positive `terrace` adds arcades, enabling paired side flights with `lateralStairs`. The deck must accommodate both the portico and the landing. Stair count follows threshold height and the maximum riser.
- [Crowns](crowns.ts) share a radius profile controlled by `point`, `bulge` and `crownHeight`. `tiers` inserts diminishing octagons below the central drum. `lantern` adds an upper neck and smaller gilded cap. A nonzero `corners` requests up to four corner drums; they shrink to fit and are omitted if the remaining radius is below 0.32 m. `cornerBells` replaces those shafts with real open bell stages. Raised ribs start at three. `stars` makes two staggered courses on the companion caps, not on the primary one.
- [Facades](facades.ts) fit arched lights, oculi, blind arcature and curved gables (zakomaras) to unoccupied spans. A triangular entrance pediment replaces the curved gables on that elevation. The centre bay retains a portal; narrow bays reduce the requested light count. `mural` installs ornamental ceramic lunettes with radial inlays, not figurative icon paintings.

### Different scales, one kit

| Stepped octagons, arcaded terrace and lateral stairs        | Ochre chapel, pediment, portico and upper lantern    |
| ----------------------------------------------------------- | ---------------------------------------------------- |
| ![Coral church with two diminishing octagons](octagons.jpg) | ![Single chapel with deep porch](chapel.jpg)         |
| **Stars on lapis** · glazed drums, gilt stars, curved apses | **Rose lights** · radial glazing and dark plinth     |
| ![Five domes above three apses](lapis.jpg)                  | ![White cathedral with oculi](rose.jpg)              |
| **High west tower** · pointed door, connecting hall         | **Weathered parish** · detached belfry, aged masonry |
| ![Connected west belfry](belfry.jpg)                        | ![Detached bell tower](weathered.jpg)                |

**Turquoise court** uses a smaller lateral church, a low glazed connector and an offset axis. Swap the side or change the offset without moving the principal nave.

![Asymmetric church and chapel connected by a glazed wing](court.jpg)

### Inspection, physical response and limits

The [materials](finishes.ts) separate an object's substrate from its pigment. Ashlar, brick, plaster, timber, ceramic, metal and glazing use shared procedural stock. Change fading, grime, local wear, cracks, metal oxidation, glass haze and missing panes independently. Seeded damage to the finish is not simulation damage. The daylight stage and reflections belong to the renderer; there is no lighting in the pigment.

| The same Gilded five from the apse side               | Formed caps and staggered eight-ray stars             |
| ----------------------------------------------------- | ----------------------------------------------------- |
| ![Continuous metal caps and nave stonework](apse.jpg) | ![Blue metal with applied gold ornaments](detail.jpg) |

The [door kit](openings.ts) pairs two leaves under each installed entrance's own `open` control; the panels, handles and strap hinges move with them. Each open bell stage owns a separate `swing` control for the clapper (centre 0.5). These are runtime Models controls, not geometry edits. The bell is fixed; there is no sound simulation. Opening the doors exposes a sealed recess. **This is an exterior builder, not a walkable interior.**

![Detail of timber entrance leaves, handles, nested stone orders and balustrade](gate.jpg)

**Destructible** is off by default. In Models Flight the optional [projection](projection.ts) supplies grounded foundations, closed stock for occupied nave, chapel, connecting masses, closed drum shafts and apses, and separate responses for glazing, timber and metal. A dome sheet is not a solid ball; an open belfry or arcade is not a filled box. Faux room charts are disabled during damage. [Regression tests](../../../tests/integration/assets/russia-church.test.ts) probe the actual empty arcade, separate glass and masonry, and two successive impacts revealing deeper section stock. This is not validation of every unsupported-collapse combination. The [provider](index.ts) exports a signed shell with supports and no implied access port. No saved World interaction, automatic city placement or interior navigation is installed.

## Quality and reproduction

Change **Geometry** at Near to scale curved surface tessellation, ornament, moulding depth, grille fans and hinge detail. Standard and higher smooth exposed sheet normals in Models without changing the pick partition. Mid and Far use bounded drawings irrespective of the selected Near budget. The renderer's material tier is independent of both. The table reports triangles with damage off, plus asset geometry bytes and batches at Near / Ultra. It excludes the scene, material memory, extra runtime interaction draws and damage state.

| Recipe           | Near Eco | Near Standard | Near High | Near Ultra |    Mid |   Far | Ultra bytes | Batches |
| ---------------- | -------: | ------------: | --------: | ---------: | -----: | ----: | ----------: | ------: |
| Gilded five      |   14,622 |        32,970 |    50,638 |     65,354 | 10,286 | 4,696 |   4,845,036 |      15 |
| Octagons         |   13,218 |        25,626 |    32,850 |     43,750 |  9,186 | 2,972 |   3,086,004 |      15 |
| Ochre portico    |    3,051 |         5,011 |     6,615 |      8,339 |  2,301 |   845 |     602,730 |      14 |
| Stars on lapis   |   12,818 |        31,138 |    41,982 |     54,546 |  9,190 | 2,772 |   3,889,116 |      16 |
| Rose lights      |   15,410 |        30,166 |    41,790 |     55,230 |  9,706 | 4,864 |   4,011,524 |      15 |
| High west tower  |   11,428 |        22,800 |    30,936 |     41,196 |  8,312 | 2,678 |   2,947,416 |      15 |
| Turquoise court  |   21,278 |        39,400 |    52,758 |     65,236 | 13,700 | 5,036 |   4,890,872 |      15 |
| Weathered parish |   10,846 |        20,364 |    25,482 |     30,876 |  7,320 | 2,648 |   2,279,432 |      14 |

The 11 pictures above use the [saved cameras](views.json), Near geometry on Ultra, Ultra material tier, the shared landscape stage and real Babylon / Chromium at 1248 × 702. These are original procedural interpretations of seven architectural references, not scans or claims of exact reconstruction. No mobile frame-rate claim. To reproduce from the repository root:

```sh
npx vitest run tests/integration/assets/russia-church.test.ts
SCENURGY_REVIEW_WIDTH=1248 SCENURGY_REVIEW_SCOPED=1 node tools/provider-fixtures/asset-review.mjs ./test-results/church asset-packs/russia/church/views.json
```
