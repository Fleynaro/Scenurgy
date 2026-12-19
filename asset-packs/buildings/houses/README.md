# Houses

[Buildings](../README.md) · [Provider contract](../../../packages/asset-sdk/README.md) · [Style composition](../../../docs/BUILDER_ARCHITECTURE_PLAN.md#31-style-blending)

[Parameters](parameters.ts) is the authoritative domain table. Each slider declares its label, default, inclusive limits, editor step and unit. The provider accepts intermediate continuous values between editor steps. Counts and packed sRGB colours are integers. The decoder fills absent fields, rejects unknown keys and freezes the resulting flat data. For example, `decodeHouse({ floors: 4, scifi: 0.65, gothic: 0.72, roof: "flat" })` keeps both independent influences and the explicit roof form. A request for half a storey fails. These weights are local artistic controls, with no global era selection or normalization.

[Draft](draft.ts) represents one right-handed, Y-up pass. The street faces +Z. The XZ origin sits between the exterior walls at grade, and finished storey i begins at plinth + i × storeyHeight. Full box extents are local to a piece, rotations act about its centre, and groups use absolute locations until conversion to the SDK parent frame. Each ID identifies one semantic feature, potentially built from multiple pieces. Keyed randomness prevents a removed shutter from changing wear on the opposite elevation.

**What if the input changes?** Width, depth, circulation, extension and material choices are independent of examples. An unseen narrow eight-storey hybrid must share the routing and aperture invariants of a one-storey cottage. Variations must not rely on gallery preset names. This family accepts an already selected local asset request, independently of scene placement. The [unit tests](../../../tests/unit/house-parameters.test.ts) cover the wire boundary, fragment ordering and malformed domains.

## Apertures and circulation

The [interior layout](interior/README.md) reserves circulation, landing and partition contacts before the [facade pass](facade/README.md) places openings. The exterior can query only contact intervals even when the current level does not materialize the rooms. Disabled rooms contribute no intervals. The default threshold is centred on the front.

Run `npx vitest run tests/unit/house-interior.test.ts tests/unit/house-facade.test.ts` to exercise the [traversal sweeps](../../../tests/unit/house-interior.test.ts) and [facade probes](../../../tests/unit/house-facade.test.ts), including the maximum floor count and a deliberately blocked entrance.

## Roof and mesh

The [roof geometry](roof/README.md) supplies pitched planes, gable infill, parapets and dormer openings. The [mesh writer](mesh.ts) measures a single draft, groups stock by finish and fills owned buffers. Oriented boxes use the same rotation as contact. A mirrored sheet reverses its triangle winding when its geometric normal points into the structure. Each finish retains a partition of its indices by part and slot. Validation covers the [profile matrix](../../../tests/unit/house-roof.test.ts), including ridge collapse at equal spans.

### Dense street projection

A compact lane can explicitly request [streetHouse](../gallery.ts). It uses the
same metre dimensions, storeys, aperture cuts, porch, balcony, silhouette,
roof deck and dormer cuts as the ordinary exterior. Each joint in a run of
bricks or folded metal no longer needs a separate box. A procedural brick
bond takes its colour from the exterior wall, not the backing mortar. The
existing panel material carries the joints of a metal roof. No light map is
used. Distance tiers still control structural and window detail as usual.

This is **not** a new design selector. Keep using `cladding`, `wallColour`,
`roof`, `pitch`, `overhang`, `roofColour`, `dormer`, `chimney`, `porch` and
`balcony`. The resolver cache keys the representation separately from these
pins; Models, an authored house and an ordinary rural setting do not request
this projection. See the [settlement checks](../../../tests/integration/vector/russian-private-entrances.test.ts).

## Runtime and envelope

[HousesBuilder](builder.ts) is a stateless worker-local SDK provider. It uses [construction](construction.ts) to survey the selected structure, pin all part datums and surface slots, reserve physical contacts and measure the budgets for three render levels. A build runs only the requested level. The permanent record includes the physical interior if enabled, so a distant view cannot remove a floor under a resident. No room mesh, trim, stair geometry or floor lining is emitted outside Near. Setting `interior: false` omits room data and contact from the recipe too, closes the entrance and removes the entry port. No furniture is generated.

[Terraces](terraces.ts) sizes the approach, risers, porch and balcony from the threshold. The final step is the landing. A balcony needs at least two storeys. A [side wing](annex.ts) occupies 45–100% of the depth on the negative or positive X flank. The outer edge of the lean-to must leave 2.23 m below its soffit. A garage has a closed segmented door, a carport has open sides, and an unfurnished studio has a separate grade entrance when access is enabled. No interior door connects the wing to the main shell. The XZ datum is grade, with slab footings extending down as far as 104 mm. Include those footings, eaves and stairs in the supplied job bounds.

Each [finish](materials.ts) maps to a physical substance and an inspection appearance. Window slots transmit light independently of display opacity. Style weights tint five coordinated roles, and the custom paint switch overrides them before surface ageing. Abandonment reduces gloss, saturation and light output, selects worn siding, removes panes and applies protective boards. Wear samples are feature-local and stay fixed at distance. It does not trigger a runtime collapse. Fracture is explicitly unsupported for this static edition. Thin roof skins and decorative details have no independent contact. The solid floor cap under the attic, split walls, stairs, entrance leaves, glazed panes and principal supports use oriented box contacts. The support port specifies a nominal level-site capacity allowance, not a measured building load.

The builder sizes the transfer before allocation, checks its scope and reports a rejected assignment for a site that is too small. Incomplete recipes and invalid pins fail admission. Exhausted work, memory or triangle budgets return `Unknown`. Runtime tracing uses the shared registry's fenced operation spans and SDK validation observations. The work is linear in the emitted stock, plus the bounded interval sorts described in the facade plan. At most one batch per finish is emitted. Physical phone performance, moving doors, structural simulation and a live character controller are outside these provider tests.

## Exploring variations

The [family entry](index.ts) exports the builder and its parameter codec. The [gallery](gallery.ts) supplies editable presets, paints and section controls. The [pack](../README.md) handles catalog selection. No photograph or remote model is required at runtime.

The [16 recipes](examples.ts) are editable data. The [inspection projection](preview.ts) consumes the same physical survey as a runtime demand. A nonzero cutaway lifts the roof, upper storeys, selected ceiling and interior lintels, revealing the actual door gaps in plan. Stair flights remain on their departure floor. Cutaway applies to the main house in Near with rooms enabled, clamps to the highest storey and has no effect on persistent recipes. The gallery displays the number of rooms in the retained storeys. The stair lobby, balcony, studio annex and corridor are outside that count.

The [gallery tests](../../../tests/unit/house-gallery.test.ts) check transfer sizes, appearance-only overrides, every example at all three levels and the independent interior switch. Run `npm exec vitest run tests/unit/house-gallery.test.ts` or `npm run test:browser -- house.spec.ts`. The [model viewer](../../../apps/client/gallery/README.md) owns Babylon PBR rendering, shadows, lighting, controls and GPU disposal.

## Frontage and visual checks

The original Houses 1.1 edition introduced [frontage relief](frontage.ts). A modern balcony acquires a timber apron. A flat deck accepts a projecting sunshade, with diagonal outriggers and two banks of louvres under a strong science-fiction influence. Buttresses and pointed pinnacles can coexist with either roof family. Their shafts carry the shade when present. Each feature uses the actual slab, eave, height and opening constraints. A style weight above 0.45 enables the corresponding structural detail, then continuous weights size it. Far preserves the structural silhouettes and drops individual boards, strips, louvres and projecting caps. Inspection cutaways lift the full-height buttresses and entire canopy with the roof. Buildings 1.0 uses the same frontage. The worker keeps both earlier Houses editions for replay.

The following are actual Chromium WebGL2 captures. In the top row of the [section views](section.jpg), Alpine lodge at seed 41017 is open at the first storey, followed by the first and second plans. The bottom row shows the default corridor, lower flight and return landing with diagnostic flat colours, using the camera stations in the [interior notes](interior/README.md).

![First storey perspective, both storey plans and close-up circulation views](section.jpg)

In the [LOD comparison](levels.jpg), each row uses Near, Mid and Far from left to right. The perspective faces the positive Z street elevation from positive X. The eye is 0.17 radians above horizontal for Chapel conversion and 0.28 for Orbital residence. Four orthographic elevations were also inspected. Rebuild using the unedited [preset assignments](examples.ts), daylight at unit intensity, a hidden grid and the respective detail selection. The buffer measurements count positions, normals and indices. They exclude the serialized recipe and GPU resources.

| Preset and seed         | Near triangles / bytes | Mid triangles / bytes | Far triangles / bytes |
| ----------------------- | ---------------------: | --------------------: | --------------------: |
| Chapel conversion, 1182 |     19,514 / 1,054,140 |       9,552 / 516,192 |       6,320 / 341,664 |
| Orbital residence, 2786 |        9,362 / 505,548 |       5,100 / 275,400 |       4,296 / 231,984 |

![Gothic and science-fiction dwellings at three inspection distances](levels.jpg)

The [registry test](../../../tests/integration/assets/house.test.ts) combines Gothic, modern and technical relief on a narrow flat-roof dwelling outside the examples. It opens all three catalog versions in fresh workers, compares geometry hashes and ray-tests a pinnacle and the apron. Run `npx vitest run tests/integration/assets/house.test.ts`. The additional work is linear in the number of storey bands and vent blades. At the supported maximum frontage each bank has at most 16 blades.

## Inspect a house

Run `npm run dev` and open `/models.html?model=buildings%2Fhouses`. Select a preset, change any values and press **Regenerate**. **Representation → Cutaway storey** lifts the ceiling of the selected floor in Near. Use **Top** for a plan. **Interior → Build empty rooms (Near)** switches off the entire internal structure. **Style mix** sliders may all be nonzero. To compare condition alone, select **Izba** and then **Last winter**. Both use the same seed.

The [gallery entry](gallery.ts) supplies [editable examples](examples.ts) and a [single-level projection](preview.ts). Isolated previews have no persistent contacts and do not run the permanent construction inventory. The worker uses the identical seed derivation, survey, mesh writer and surface owners. [Unit tests](../../../tests/unit/house-gallery.test.ts) exercise every preset on all levels and the existing model prompt serializer. The [browser fixture](../../../tests/browser/house.spec.ts) checks the workbench and exports actual camera views.

## Preset previews

**Browse 16 presets** opens the picker. The thumbnails below come from the real Near geometry under daylight, with the ground grid hidden. The four-column [sheet](thumbnails.jpg) uses 350 × 280 pixel tiles in the same row-major order as [the preset definitions](examples.ts). Each selection restores its own editable values, seed and full exterior. Press **Regenerate** after selecting a preset when live updates are off.

![Sixteen residential presets with near-detail geometry](thumbnails.jpg)

| Row | Left to right                                                   |
| --- | --------------------------------------------------------------- |
| 1   | Alpine lodge, Glass and cedar, White gables, Izba               |
| 2   | Old market house, Cypress court, Chapel conversion, Rain garden |
| 3   | Orbital residence, Neon Gothic, Mill apartments, Garden villa   |
| 4   | Last winter, Condemned works, Nordic split, Vertical living     |

### A custom house

For an SDK request, pass sparse values to the operation. The following hybrid deliberately uses an explicit roof, asymmetric room depths, six independent style weights and partial wear. The gallery additionally exposes seed, LOD and section controls.

```json
{
  "width": 11.6,
  "depth": 14,
  "floors": 3,
  "gothic": 0.72,
  "scifi": 0.83,
  "russian": 0.33,
  "modern": 0.47,
  "industrial": 0.24,
  "alpine": 0.18,
  "roof": "gable",
  "pitch": 0.62,
  "annex": "studio",
  "annexSide": "right",
  "abandonment": 0.38,
  "interior": true,
  "roomsPerFloor": 5,
  "stairSide": "left",
  "roomBias": -0.35
}
```

The ten influences are modern, science fiction, medieval, Gothic, Russian vernacular, Alpine, Mediterranean, classical, Japanese and industrial. Each ranges independently from 0 to 1. The scores vary construction, openings, decorative details and palette. A single roof still has one topology. Explicit material and roof choices take precedence over automatic selection. The current family has a rectangular main volume, one optional wing, up to eight storeys and a repeating floor plan. See [section views](section.jpg) and [LOD comparisons](levels.jpg).

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Houses · Alpine lodge**

![Houses, Alpine lodge, rendered in the asset inspector](../previews/hd/houses.jpg)

## Construction progress

**Unfinished structure** (`unfinished`, 0–1, step 0.01 in Models; default 0) is independent of weathering and of the camera. At 0 the normal design, entrances and optional interior remain available. At 1 the surveyed foundation is present. Reduce the value to raise columns and floor decks, then add masonry from the bottom up. A value of 0.60 puts the frame halfway up; at 0.20 all decks have been poured. An open shell does not publish a finished entrance, cutaway, furnished rooms, side annex or roof decoration. The exterior working deck and the house under construction remain different objects from the site's fences and crane. This is a design parameter, not an animated construction crew.

See the [sequence and contact tests](../../../tests/integration/assets/unfinished-structure.test.ts) and [shared frame survey](../houses/frame.ts).

## Occupied vector projection

With explicit `interior: true`, the [registered worker projection](../README.md#occupied-neighbourhoods)
keeps the surveyed openings, decks and damage owners at all three distances.
The approach follows the porch and centre passage to the room doors. The corner stair uses a half landing.
The ordinary Models cutaway and interactive door settings are independent.
A resident entry is open. It does not require a live door action.

![Occupied ground entrance](resident.png)

Run `node --experimental-strip-types tools/provider-fixtures/interior-views.mjs buildings houses 0 --resident`
from the repository root with Vite on port 5186. Preset 0 at Near, Mid and
Far produced 13,404 / 6,388 / 4,996 triangles in the HD studio. Repeat with index 1
for a second design. See the [walk replay](../../../tests/integration/vector/occupied-stock.test.ts)
for measured admission and collision checks.
