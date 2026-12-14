# Editable understory stock

[Nature geometry](../README.md) · [Public API](index.ts) · [Integration checks](../../../../tests/integration/nature/understory.test.ts)

These are opt-in, independent authored assets in `@scenurgy/nature-pack/understory`, not an edit to the
[pinned v1 ground covers](../ground/README.md) or to any solver, terrain, placement or World rule.
They accept compact numeric growth/erosion recipes. A name selects editable numbers in the inspector;
it never reaches the geometry code.

- [Grasses, rushes and seed heads](grass/README.md)
- [Flowering rosettes, compound ferns and succulents](rosette/README.md)
- [Woody shrubs and bare thickets](shrub/README.md)
- [Boulders, outcrops and stone fragments](rock/README.md)

## Public contract

```ts
import { grass, instanceUnderstory } from "@scenurgy/nature-pack/understory";

// catalog is the caller's 64-digit lowercase hex edition digest.
// The input pins override only the axes named here.
const a = grass.shape({ blades: 73, fan: 0.32 });
const b = grass.shape({ culms: 0, dry: 0.82, width: 30 });
const pins = grass.blend(a, b, 0.3, { seed: 913, drift: -0.53 });
const stock = await grass.prepare(pins, catalog);
const { g, report } = grass.build(stock, 2);
const group = instanceUnderstory(g, [
  { id: "edge", at: [2, 0, 3], yaw: 1.2, scale: 0.85 },
  { id: "bank", at: [-1, 0, 4], yaw: 0, scale: 1 },
], 160);
```

Use a [checked editor](controls.ts) for defaults, integer domains, finite ranges and interpolation.
Blend operates channel-wise on sRGB swatches, chooses the nearer parent's seed and rounds only the
interpolated coordinates. Final pins are exact and checked. Unknown fields and malformed pins fail.
Save the full validated vector, catalog and digest. For a detached save, prepare it again through the
same family and edition and compare its digest; never pass untrusted deserialized records to build.

The [SDK adapter](stock.ts) counts exact feature IDs and vertex/index budgets for four levels,
without generating the other meshes. A demand runs the [same walk](mesh.ts) into one set of
appropriately sized arrays. (Position, normal, linear RGBA) use 40 bytes per vertex, plus 6
bytes per triangle for 16-bit indices or 12 for 32-bit. Limits are checked before allocation.
The independent SDK readback charges actual backing stores, inspects area, winding, normal lengths,
references and bounds. Rounded vertices determine winding. No GPU objects, scene nodes or assets
are allocated per leaf. One draw with a rough dielectric finish uses actual pigment-bearing
triangles, not invisible cards. A blade or petal is a two-sided sheet; it is not a closed solid.
The [common geometry](forms.ts) reuses seed addressing, curve interpolation and linear sRGB conversion
from [tree growth](../tree/growth/README.md). Blooms share a [terminal module](blossom.ts).

All positions are asset-local metres, +Y up, XZ ground. Part poses share the unanimated asset frame.
The required base attachment survives all tiers. Bounds and deviations are conservative envelopes,
not permission to place a model. Cosmetic geometry does not authorize support, collision, fracture,
habitat selection, traversal, World registration or spawning. Every surviving slot names one actual
surface occurrence and distinguishes its semantic class, substance and finish. Removed detail has
no ray target. The [instance adapter](instances.ts) retains the original geometry once, with 80 extra
bytes per placement (uniform positive scale, Y yaw, translation, linear tint; identifiers and JS heap
separate). `group.hit(instanceIndex, faceIndex)` resolves the **actual** zero-based triangle to an
occurrence and slot by binary search. It does not cast a ray, bypass occlusion or grant recognition.

## Verification

Run `npm exec -- vitest run tests/integration/nature/understory.test.ts` locally. The matrix covers
every preset at all four levels, both schema corners, seeded edits, omitted features, per-face
partition endpoints, transformed occurrences, quota failures, invalid data and oblique ray readback.
The Gallery and SDK use the same geometry walk: the tests compare actual buffers, not a screenshot
count. A button name, habitat, season or appearance is never a geometry discriminator. For example,
a short damaged rush can have no flowering stem, while a compound frond can retain every leaflet
but lose its flower heads. Both are changes to ordinary pins. An earlier 2→3 petal decimation stride
could resurrect omitted petals; the regression explicitly checks tier subsets.

Run `npm run dev`, select **Nature** in `/models.html`, then choose one of the cards listed above. Each contact sheet
is made from Chromium/SwiftShader **Save PNG**, Day, no grid, perspective, Fit model, LOD 0, in
preset order. Independently framed centre crops from a 1250 × 905 window (550² for grasses and
rosettes, 602² for shrubs and rocks) were resampled to 360² and packed four across. These are the same local sheets the Gallery loads for visual
preset choices; no reference images or external textures. First specimens were also checked
from the front, back, left and right and at all four levels. The figures in the individual READMEs are CPU transfer
sizes, not browser memory totals, culling costs, shadows, phone timings or frame-rate claims.

## Geometry quality in Models

At distance **0** these four builders also accept a [presentation budget](../inspection.ts)
independently of the texture selector. Standard is the unchanged geometry of the sealed specimen.
Eco, High and Ultra sample the same seed, occurrence IDs, growth curves and mineral field at
approximately ⅔, 4/3 and 5/3 of the botanical station counts. A closed shoot retains at least
three sides; twig attachments stay on the same chords. Compound leaflets attach to the actual
retained midrib. On Ultra, ribbed, folded leaves and petals get curved cross sections with
two real intermediate rails and derivative normals. Flat ribbons skip these rails. The rock
uses 40/64/96/128 meridians, a matching latitude pitch and a corresponding normal footprint.
Its Ultra shell includes every Standard sample between the same two poles; the base is still
clipped to the soil. All four budgets use one geometry draw and the same real surface owners.

Distance 1–3 uses the native sampling at **every** quality. This is not a new recipe axis:
SDK preparation, build and the landscape resident path have no inspection override. Geometry
budgets remain checked before vertex allocation. Counts for the first recipe of each card
at distance 0 are measured as **triangles / geometry bytes** (not textures or GPU overhead).

| Card | Eco | Standard | High | Ultra |
| --- | ---: | ---: | ---: | ---: |
| Meadow fescue | 2,348 / 101,848 | 3,816 / 152,656 | 5,352 / 205,232 | 11,498 / 382,308 |
| Field daisies | 2,198 / 82,188 | 3,496 / 124,736 | 4,878 / 169,468 | 10,826 / 336,116 |
| Dog rose | 13,974 / 566,804 | 20,844 / 790,184 | 28,202 / 1,026,252 | 67,892 / 2,170,272 |
| Lichen granite | 2,416 / 63,536 | 6,208 / 162,128 | 13,568 / 353,488 | 23,392 / 608,912 |

Run `npm exec -- vitest run tests/integration/nature/understory-quality.test.ts` for the
[quality matrix](../../../../tests/integration/nature/understory-quality.test.ts). A single dense
held-out shrub with 16 fully occupied canes, five forks per cane, twelve leaves and twenty
petals per tip reaches 235,562 triangles and 9,012,624 bytes at Ultra. This is an inspection
asset, not a sensible geometry budget for every plant in a wide view.

### Same camera, different mesh

Both pairs use the Models landscape stage, HD materials, LOD 0 and a fixed 896 × 504
viewport in Babylon.js. The seed, lighting, camera and growth controls stay fixed.
Each specimen still needs one geometry draw. On the bilberry, compare berry outlines
and the curved margins of the nearest leaves. On sandstone, compare the thin lips
of the strata, especially along the left silhouette.

| Preset | Standard | Ultra |
| --- | --- | --- |
| Bilberry hummock | ![23,876 triangles](shrub-standard.jpg) | ![75,302 triangles](shrub-ultra.jpg) |
| Red canyon | ![6,208 triangles](rock-standard.jpg) | ![23,392 triangles](rock-ultra.jpg) |

[Review cameras and controls](inspection-plan.json). From the repository root, use a new output directory:

```sh
SCENURGY_REVIEW_WIDTH=896 SCENURGY_REVIEW_SCOPED=1 node tools/provider-fixtures/asset-review.mjs review-nature-geometry asset-packs/nature/builders/understory/inspection-plan.json
```
