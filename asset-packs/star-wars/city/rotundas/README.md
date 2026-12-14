# Coruscant · civic rotundas

[City kit](../README.md) · [Workshop](index.ts) · [Recipes](recipes.ts) · [Shared geometry](../buildings/assembly.ts)

Open `/models.html?model=star-wars%2Fcity-rotunda` under **City / Civic landmarks**.
Both examples start from a round or elliptical load-bearing drum with a projecting
gallery. The raised Senate chamber and the low forum are editable profiles, not
two implementations. For towers and their spires use [the other workshop](../buildings/README.md).

| Elevated Senate rotunda                                              | Terraced forum                                                     |
| -------------------------------------------------------------------- | ------------------------------------------------------------------ |
| [![Overhanging gallery with tuned supports](senate.jpg)](senate.jpg) | [![Low stepped vault and recessed hardware](forum.jpg)](forum.jpg) |

[![Mixed eight-pylon canopy at dusk](lanterns.jpg)](lanterns.jpg)

## Edit a chamber

```ts
import { buildCityRotunda, civicProfile, rotundas } from "@scenurgy/star-wars-pack/city/rotundas";

const chamber = { ...civicProfile(rotundas.forum), depth: 510, courses: 4, posts: 8, knuckle: 72 };
const meshes = buildCityRotunda(chamber);
```

- **Width, depth, height** are bounding dimensions in metres. Each horizontal
  axis has its own scale. **Radius** controls sectional roundness (65–100%).
  **Lip** sets positive gallery projection (1–100% of available overhang);
  a plain tower has no such projecting gallery.
- **Podium, apron, baseTop, waist, taper, setback, tiers, jog** give the plinth
  rise, lower/upper bearing radii, drum width, continuous and stepped narrowing,
  storey groups and lateral displacement. **Pilasters, rails, stairs** count
  structural piers, service ledges and approach treads. Zero removes that set.
- **Belt, band, parapet** set the recessed belt depth and height and opaque
  fraction of each facade. **Lock, crown, curve, truncation** shape the soffit,
  height and curvature of the canopy and central roof radius.
- **Posts, postHeight, knuckle** set rim support count, pylon height and brace
  reach. No posts means no braces. **ApronBay** adjusts the fairing span.
  **Courses, setbackRoof, fascia, clips, lanternRise** set the concentric seams,
  terrace return, recess height, radial hardware count and upper lid rise.
- **Pitch, module** are storey/window spacing in centimetres. **Stripe, phaseOffset,
  face** choose sash emphasis, stagger and mineral-gray stock. Shared glazing
  width/height, occupancy, circuits, trim and network adjust the optical surface
  and its independent emitter mask. Sky phase, visibility and geometry LOD 0–2
  are independent from renderer HD. No baked lighting.

The [shared numeric schema](../buildings/controls.ts) and [family allow-list](index.ts)
define bounds. Unrelated satellite towers, fin motifs and antenna clusters are
not hidden settings. The civic builder rejects them. `buildSkyline` continues
to batch the original full section recipes directly, including the **same two**
authored addresses in [the district](../coruscant/README.md).

### Links and review

Old `city-building` links naming exactly `Civic · elevated rotunda` or
`Civic · terraced forum` open the new card and the matching preset. Model-only
links and the ten remaining preset names still open the tower card. This is
not a settings-file migration. Full historical sections are still accepted by
the lower-level [projection API](../buildings/projection.ts). No World,
collision or gameplay installation is implied.

The photos above are native Babylon Models captures at 1280 × 720, HD,
geometry LOD 0 and context on. The two defaults contain 8,812 and 11,944
triangles in 10 and 9 geometry batches. The third view changes supports,
gallery, stair, lighting and occupancy controls; see [exact camera positions](hd-review.json).

```sh
SCENURGY_NO_GAMEPADS=1 SCENURGY_REVIEW_SCOPED=1 SCENURGY_REVIEW_WIDTH=1280 node tools/provider-fixtures/asset-review.mjs NEW_DIR asset-packs/star-wars/city/rotundas/hd-review.json
npx vitest run tests/integration/assets/coruscant.test.ts tests/unit/gallery-preview-links.test.ts
```
