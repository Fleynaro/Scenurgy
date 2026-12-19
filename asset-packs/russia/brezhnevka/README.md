# Brezhnevka · Брежневка

[Russia](../README.md) / Residential buildings / `russia:brezhnevka`.
Open **Models → Russia → Brezhnevka**, choose a preset and build it. These are
editable studies of apartment façades, not claims of exact historic series.
One provider builds the whole block. It does not call the Khrushchyovka
builder or dispatch on a style name.

![Nine-storey concrete sections, staggered loggia stacks, stair doors and blind end wall](slab.jpg)

[All controls, units, limits and defaults](controls.md) ·
[Eight editable presets](gallery.ts) · [Render recipes](views.json) ·
[Integration tests](../../../tests/integration/assets/russia-brezhnevka.test.ts)

## Varying the building

- A section has two apartment wings and one stair/lift bay. Its structural width
  is `coreWidth + 2 × bays × bayWidth`; reserve extra room for the ends,
  canopy, stairs, roof, ribs and balconies. Grade is Y=0; front is +Z.
  Try one section with 15 floors, two bays per wing and a recessed central stair;
  then turn up the pier depth. For a long slab, repeat sections, vary
  `stagger`, and push just the outermost bay forward with `shoulder`.
- `stride`, `run` and `phase` describe where stacks repeat **across** a wing.
  `backShift` offsets the courtyard pattern. Face densities gate entire stacks;
  `glazing`, guards, replacement sashes and air conditioners vary **within**
  a stack. A fixed seed keeps tenant choices in place as depths change.
  At `inset = 0` balconies project. At 1 the apartment window and backing
  move a full slab depth inside the wall line. Outer screens are real translucent
  glazing, distinct from the optical rooms behind the apartment sashes.
- Choose a distinct `endFinish` and `endColour` for a blind russet or gray
  gable. Give it its own narrow window stacks with `endLights`, or assemble
  the blue-tiled shop block with full `colourBands` and a nonzero `annexDepth`.
  Keep the flat parapet and lift rooms or switch to a pitched metal roof.
- The [stair landing](landing.ts), not the occupied apartment window, has two
  construction orders in the same facade bay. A tall factory opening has a
  shared concrete waterboard and an upper light. A split landing has two
  deeper jambed openings, a solid intervening pier, and independent metal
  flashings. Room hits retain the landing role. A close optical opening is
  not a playable passage. `auto` chooses once per building, weighting by
  facing and seed; `single` and `split` are independent of facing, and
  `legacy` reproduces the previous landing. The historic precedents are the
  [Perm city typology, p. 34](https://permgenplan.ru/wp-content/uploads/2023/03/%D0%93%D0%9F-2022-%D0%9A%D0%9E%D0%9D%D0%A6%D0%95%D0%9F%D0%A6%D0%98%D0%AF-%D0%9F%D0%A0%D0%9E%D0%A1%D0%A2%D0%A0%D0%90%D0%9D%D0%A1%D0%A2%D0%92%D0%95%D0%9D%D0%9D%D0%9E%D0%93%D0%9E-%D0%A0%D0%90%D0%97%D0%92%D0%98%D0%A2%D0%98%D0%AF-%D0%9F%D0%95%D0%A0%D0%9C%D0%A1%D0%9A%D0%9E%D0%93%D0%9E-%D0%93%D0%9E%D0%A0%D0%9E%D0%94%D0%A1%D0%9A%D0%9E%D0%93%D0%9E-%D0%9E%D0%9A%D0%A0%D0%A3%D0%93%D0%90-.pdf#page=34)
  and [photographs of the Samara panel streets](https://drugoigorod.ru/sun_street/).
  They ground the range of mass-housing stock; the builder does not replicate a
  catalog series or infer universal window details from a single building.
- Old paint (`age`), loss of finish (`wear`), dirt (`grime`), panel repair,
  metal oxidation, glazing haze and sash replacement are separate inputs.
  The seed picks variations by semantic address, not by draw order. Tint
  encodes pigment loss only, never baked lighting. Wall, brick, timber,
  weatherproof enamel and glass use the shared renderer's material stocks.

![Warm brick, loggia glazing, replacement frames and recessed optical rooms](brick-bays.jpg)

## What a hit means

[Survey](survey.ts) emits a metric assembly, then [the shared projection](../architecture.ts)
batches matching finishes. Each triangle range retains its own surface,
substance, owner and type. For example, `section1.front.left1.floor2.window.pane`
is a WindowPane, not the entire apartment or balcony. An entrance control
swings just that leaf and its hardware. With occupancy off the shell has a closed stair lobby behind the door
and no travel port. Lift machinery remains decorative. The SDK assembly requires ground support.

Opt into **Destructible** to generate a grounded damage profile, with separate brittle glazing and the actual
stock of the chosen layout. The closed edition keeps masonry cores.
Damage inspection disables optical rooms. The tests create a runtime session, not a proof of every
post-impact configuration.

## Rendering and cost

The [compact street survey](gallery.ts) retains the Far bounding envelope
and stock materials while recessing existing visible street glass within its
original wall aperture. One complete occupied low storey, or two on a
narrower slab, can receive the eight return/surround quads; cap the entire
building at twelve openings. That does not change stairs, doors, higher
storeys, enclosed loggias, or back/side geometry. Every cut has four real
returns and a closed backing. It shares the parent panel's original
procedural pigment, rather than painting depth into it.
The normal Gallery choices are unchanged. Vector World Near/Mid may select
the compact profile through the [local page lease](../../generation/core/street-fronts.ts)
after canonical placement; a Far or cropped owner always retains original
stock. The [surface checks](../../../tests/integration/vector/russian-brezhnevka-street-reveal.test.ts)
compare exact geometry and finish/UV data. The
[World checks](../../../tests/integration/vector/russian-brezhnevka-world-front.test.ts)
verify real signed pages, fallback and native collision. These tests are not
a rendered image or a GPU workload measurement.

Near keeps the joint grid, sills, sash bars, guard bars, clips and roof fittings.
Mid reduces the fine fittings and window subdivisions. Far uses proxy faces but
retains the apartment rhythm, actual loggia depth, entry leaves and roof profile.
None of these options selects a material tier. In the fixed close camera of
[views.json](views.json), Eco drops the brick relief, Standard supplies the
masonry, HD adds the view-dependent optical rooms, and Ultra HD refines the
response at the same **43,448 triangles** on the brick sample.

The historical images and counts below predate the new landing options.
These images use the shared Models landscape stage, 1536 × 864 Babylon /
Chromium, Near + Ultra HD. Panel seed 3051 and brick seed 51021 come from
presets 0 and 5. Panel overview + brick detail framed above; the review plan
also supplies common cameras for LOD and tier comparisons.

| Sample     | Triangles | Measured bytes | Geometry draws | View draws |
| ---------- | --------: | -------------: | -------------: | ---------: |
| Panel Near |    64,320 |      4,334,976 |             18 |         20 |
| Panel Mid  |    16,306 |      1,208,972 |             17 |         19 |
| Panel Far  |     9,758 |        795,412 |             14 |         16 |
| Brick Near |    43,448 |      2,934,864 |             17 |         18 |

Buffer and surface-range sizes are Gallery estimates, not peak GPU memory.
The Ultra pass reported no uploaded per-asset maps, a shared 32,760-byte
probe and a 2048 shadow target. Interactive partitioning may split the door
batches. No mobile FPS measurement. Dense custom combinations may exceed
host budgets; reduce sections or detail rather than discard semantic ranges.
The signed SDK counts the complete description, including Near features, even
when building a lower LOD. In a verified paired recipe the split landing adds
up to 60 Near, 34 Mid and 10 Far triangles per landing versus `legacy`, with
no added material draws. A single opening does not raise the Near or Far
triangle count; Mid retains one 12-triangle waterboard per landing. The
[window clearance suite](../../../tests/integration/assets/russia-landing-construction.test.ts)
casts through the emitted stock, checks all distance tiers, and guards the
unchanged apartment/entry schedule.

From the repository root, using the workspace's Chromium installation:

```sh
npx vitest run tests/integration/assets/russia-brezhnevka.test.ts tests/integration/assets/russia-landing-construction.test.ts
SCENURGY_REVIEW_SCOPED=1 SCENURGY_REVIEW_WIDTH=1536 node tools/provider-fixtures/asset-review.mjs .brezhnevka-review asset-packs/russia/brezhnevka/views.json
```

## Occupied sections

Set `interior: true` (default off, Russia 1.1) to replace each closed core and
back stop with a real entry and [flats](interior.ts). Omission preserves old
recipes. The section axis follows stagger, the threshold follows the shop or
stair projection. The common inside plane reserves the deepest permissible
loggia on that side and the split window reveal. Small plans use the
[compact stair](../interiors/README.md). Two apartment doors open off each
floor. With positive annex depth the first pair leads to shops continuing
out to the display glazing. Timber surfacing stops at the stairwell. Real
glass replaces optical room cards. The Models leaf starts open and remains
individually controllable. There is no operating lift.

![Entrance](stairs.png)
![Apartment](flat.png)

Run `node --experimental-strip-types tools/provider-fixtures/interior-views.mjs russia brezhnevka 0`
with Vite on port 5186. Repeat with index 1 for retail. HD studio preset 0
produced 94,892 / 62,288 / 37,898 triangles and 5,913,032 / 4,066,784 /
2,667,996 source bytes in 18 draws. Dense requests remain subject to SDK and
stream budgets. The [builder tests](../../../tests/integration/assets/russia-brezhnevka.test.ts)
check typed parts, sealed construction and deep recesses. The [walk replay](../../../tests/integration/vector/building-walk.test.ts)
enters both staggered shops and climbs to the upper flats on all three tiers.
