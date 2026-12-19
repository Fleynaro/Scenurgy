# Theatre · Театр

[Russia](../README.md) · [All 90 construction controls, units and defaults](controls.md) · [Editable examples](gallery.ts) · [Review cameras](views.json)

One parametric builder, `russia:theatre`. Columns, attic, scene tower,
wings, window grids, stairs and ornaments are separate decisions. Presets
supply measurements, not style tokens. The five supplied photographs informed
the proportions and rhythms; no photo is used as a surface or background.

![Grand opera with paired gables and eight fluted columns](opera.jpg)

## Starting points

- **Grand opera · double pediment** (3149) places a second roof behind the first and leaves room for a clerestory. Turn off the front rake with `pediment: 0`; the attic and its `upperRise` remain independently editable.
- **Amber loggia · fanlight** (4878) raises the order to the piano nobile, bows its front, and adds two half-round side loggias. The large glazed fanlight is a separate arch with radial bars.
- **White drama · raised order** (8913) keeps a straight six-shaft upper order and one gable. Edit `spring` without changing the hall width.
- **Concrete arcade · glass foyer** (1831) uses square piers, deeply recessed glazing and shallow scalloped soffits, without classical trim. The radius of the window head and the camber of the arcade are independent.
- **Metropolitan hall · paired order** (6213) places two shafts on each of four axes. The flat stepped piers carry their own tablets and faceted stars. `crowns` changes these; `crest` changes the pediment roundels.
- **Shuttered district hall** (711) is a brick example with broken glass, crossboards and damaged playbills. Set `abandonment` to zero for intact signs and unobstructed windows without making the brickwork new.

![Amber bow-front loggia, fanlight and side balconies](loggia.jpg)

![Raised white order and shallow three-door lobby face](white.jpg)

![Glass foyer under a white concrete arcade](arcade.jpg)

![Stepped crest piers and paired stone columns](hall.jpg)

![District hall with weathered brick and broken glazing](shuttered.jpg)

## Fitting the assembly

`surveyTheatre` measures in metres: street at Z=0, audience approach along
+Z, fly tower behind the hall towards −Z, Y up from grade. The survey
retains the front origin as wings are added. Each mass has a semantic
parent and its own physical section. The roof includes a rear fly tower
with side vents when `flyRise` is positive. Heights are **rises**, not
absolute site coordinates. Zero removes the corresponding optional volume.
A blank attic can still carry a pediment. The reported combined floor
plates sum the five possible blocks in plan, not every internal storey or
the area of the external apron.

![Auditorium, stage tower, upper roof, returns and forward portico](roof.jpg)

```ts
import { decodeTheatre, surveyTheatre } from "@scenurgy/russia-pack";

const pins = decodeTheatre({
  width: 34, wing: 5, plinth: 1, stairSpan: 0.68,
  axes: 5, pair: 2, porch: 4, pediment: 0, crowns: 0.45,
  penthouse: 2.5, upperRise: 0, flyRise: 8,
  finish: "brick", cracks: 0.3, broken: 0.08, abandonment: 0,
});
const { bearings, d } = surveyTheatre(pins, 2451, 0);
```

- Nonzero side blocks have at least 2.5 m width. Return rows and bays fit their wall length. An attic under 1.45 m cannot carry dormer glazing. `loggia` requires sufficient wing width and headroom.
- Axes fit the available span (roughly 2.35 m per interval). The order narrows shafts before placing pairs, caps the door count at one pair per clear bay, and limits the width of each door. The deck of a raised order clears the lintels. The parapet and portico rakes can both be flat. For a prominent fanlight, leave the projecting front gable off and some rise above the columns.
- Riser count rounds up to meet the plinth exactly. `stairSpan` sets the top width independently; the staircase flares by 0.31 m per descending tread. `tread` sets its horizontal run.
- Finish family and pigments are independent. Glass contamination is separate from lost panes. `age`, `wear`, `rust`, `grime`, `cracks`, `broken` and `abandonment` do not imply one another. A seeded pane address determines its condition, not the order of mesh draws.

## Runtime

**Models** exposes a hinged, double-leaf control per installed entrance.
Each leaf carries its own panels, edge mouldings and handle around a jamb
pivot. The closed recipe keeps a fixed recess behind each leaf. Enabling
the interior removes that backing, opens both leaves and publishes the
actual entry. The foyer illusion appears only on intact exterior
panes, never on fan tracery, door glazing, shards or an exposed section.
Sconce and canopy banks independently control actual emitted surfaces
when present. They are not an offline light bake or a room-lighting rig.

Damage is opt-in. The ordinary projection has no fracture component list.
The damage projection switches off the optical room chart, resolves real
substrates for the cut and treats each implied occupied block as closed
masonry. The hall, wing and portico foundations alone are anchored. Air
under a canopy, open space between paired columns and the side loggias are
not filled. A pane hit removes brittle glass; a subsequent hit can reach
masonry. Weathering during construction is not runtime damage history.

The signed provider uses the common regional shell installer, three measured
schedules and a support requirement. It does not install Models controls in
a World, rewrite an existing plan or add an automatic city-placement rule.
A scope must contain the whole projecting footprint. As elsewhere, the SDK
can reject oversized physical inventories; the builder does not discard
individual certified windows to satisfy a budget.

## Occupied theatre

Enable `interior` on a `commercial` pin with `providerId: "russia.theatre"`
or in Models. Omission retains the original sealed recipe. The survey
collects sill centres, leaf axes and clear dimensions before the
[interior](interior.ts) projects them onto the [wall charts](../elevation.ts).
A 70 mm tolerance accepts podium glass mounted 65 mm forward. The arch
ornament above each rectangular light retains its masonry backing.
The front and two side balconies surround an open auditorium. The
first landing follows the entrance storey, capped at 44% of hall height.
Additional circles follow `storeys` while keeping 2.85 m of headroom under
the roof. A [stair](../../buildings/houses/interior/flight.ts) fits the common shaft. Each
occupied side room has its own opening onto the adjacent gallery. The
stage rises 720 mm via four 180 mm risers and has a passage behind the
acoustic wall. Attics, fly machinery and projecting ornaments are closed.
The stock grows with apertures per course, rooms, risers and gallery count.

![Grand opera auditorium](auditorium.png)
![Amber loggia from the circle](circle.png)

With Vite on port 5186 run
`node --experimental-strip-types tools/provider-fixtures/interior-views.mjs russia theatre 0`
and repeat with index 1. Standard geometry and HD studio captures of
Grand opera use 39,863 / 14,674 / 8,513 triangles at Near / Mid / Far
and 2,943,842 / 1,159,868 / 688,558 mesh bytes. Amber loggia uses
18,861 / 7,067 / 5,486 triangles and 1,334,070 / 539,898 / 441,732 bytes.
The [walk replay](../../../tests/integration/vector/building-walk.test.ts)
crosses the stage steps, returns to the foyer, ascends and enters an
upper dressing room. [SDK tests](../../../tests/integration/assets/russia-theatre.test.ts)
include a small theatre with no wings and more requested doors than bays.

## Cost and inspection

Material quality (Eco, Standard, HD, Ultra HD) selects shared stock, relief
and window rendering. Geometry quality independently selects Near joinery,
return depths, cast details and shaft profiles. Mid and Far ignore the
close-up setting. They retain primary masses, the real door locations and
the layout while reducing trim. Only closed recipes use distant glazing sheets.
Highlights and shadows come from the common landscape stage and active light.

![Near detail in Ultra geometry and Ultra HD materials](close.jpg)

![Same entrance in Eco geometry and Eco materials](eco.jpg)

![Same grand opera placement on the Mid schedule](mid.jpg)

![Same grand opera placement on the Far schedule](far.jpg)

The isolated Models mesh projections below count triangles; the last two columns describe Near / Ultra geometry before textures, lighting and UI. The SDK uses the Standard survey.

| Example | Eco | Standard | High | Ultra | Mid | Far | Ultra KiB | Ultra batches |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Grand opera · double pediment | 27,675 | 35,387 | 49,246 | 55,954 | 8,456 | 3,399 | 4,255 | 18 |
| Amber loggia · fanlight | 13,178 | 16,713 | 19,701 | 21,636 | 3,437 | 2,624 | 1,538 | 18 |
| White drama · raised order | 16,589 | 21,353 | 30,128 | 34,484 | 5,584 | 2,483 | 2,621 | 17 |
| Concrete arcade · glass foyer | 12,792 | 14,532 | 15,540 | 16,692 | 3,428 | 2,596 | 1,094 | 16 |
| Metropolitan hall · paired order | 18,668 | 22,748 | 24,404 | 26,324 | 3,834 | 2,714 | 1,778 | 18 |
| Shuttered district hall | 15,968 | 19,136 | 25,088 | 27,680 | 4,270 | 2,084 | 2,019 | 17 |

These are measured geometry buffers, not total memory or an FPS estimate.
The focused checks exercise real slot coverage and stock, per-door controls,
profile costs, opt-in fracture, a repeated pane-to-masonry hit, mixed
settings outside the presets, cancellation, bounds and signed preparation.

```sh
npx vitest run tests/integration/assets/russia-theatre.test.ts
SCENURGY_NO_GAMEPADS=1 SCENURGY_REVIEW_SCOPED=1 node tools/provider-fixtures/asset-review.mjs .theatre-review asset-packs/russia/theatre/views.json
```
