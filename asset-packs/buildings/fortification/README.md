# Town enclosure stock

Curtain, gatehouse, tower and stair are native composition pieces, not a
hardcoded castle or a reconstruction. UNESCO describes Carcassonne's
[double enclosure](https://whc.unesco.org/en/list/345/); the managing
monument's [silhouette study](https://www.remparts-carcassonne.fr/en/discover/an-iconic-silhouette)
shows an irregular higher inner belt, different tower rhythms and an
entrance between substantial flanking drums. These are spatial references.
This pack does not infer the origin or dates of every roof seen today.

| Piece | Independent low-level controls |
| --- | --- |
| Curtain | 5–80 m chord, 2.45–6 m width, 3.3–15 m crown height, independent deck and terrain end levels, up to 31° cut at each end, embed depth, crenel and parapet sizing, bay pitch |
| Gatehouse | 10–24 m span, 6–15 m street depth, 2.5–7 m clear width, 2.65–6.4 m arch centre height, independent arch profile / street grade / cross-wall walk / cheek turret body and roof dimensions |
| Tower | 3–8 m circular or square platform, level wall sockets with 65–180° included angle, independent upper drum and roof height; compact steep roofs have an open pavilion if supported |
| Stair | Clear rampart walk width, elevation change and plan length; rejects pitch, tread and rise combinations that cannot make usable stairs |
| All | Editable stone, dressed trim and roof swatches; wear and seed. The outer flag biases independent defaults, not a fixed preset. |

Preflight with `fortificationProfile` / `fortificationAccess`. The latter
returns metres, aperture heights, outward socket normals and a conservative
site claim. Wall A is at −Z, wall B at +Z. The gate connects its street in Z
and its wall in X. Its crossed upper walkway is independent of the open
vault below. Both street portals carry the actual threshold heights and
the clear height shared across the full width, not the taller keystone.
Miter socket widths are measured along their plane, not along a projection.
A tower adapts plan angle, never height: use a graded curtain or a stair
between incompatible datum levels. Profile rejection never silently widens
a road or cuts an aperture in an overlapping building.

`FortificationStock.build(lod)` returns static Gallery geometry plus
precise per-piece contact triangles. These are identical at all three
levels. Cosmetic joints, voussoirs, nosings and stone surface variation
do not author colliders. The site bbox does **not** represent collision:
a gate must not be proxied as a solid box. `fortificationProviders` is an
opt-in adapter for an era-checked planner, with no global registration.
Dynamic leaves, destruction, town routing, renderer integration of the
contact triangles and medieval person/vehicle simulation are not installed
by this stock. No effect, emissive paint or baked shadows are built.

The focused integration witnesses measure both accessible holes, the
actual arch crown block, its crossing wall-walk, turned approach, graded
shoulder, stair, LOD-stable contacts and every measured mesh envelope.

## The linked street, not duplicate paving

The optional `throughWidth` applies only to a gate over a real centred
transport surface. Omit it for a freestanding model: the complete
`gate.threshold` continues to slope between both local Z portals.
Use 2 m up to `passWidth - 0.10` m when installed; the two side courses
are then at least 5 cm wide. The editor uses the narrower 2.5–6.35 m
road range. Its opening adds 35 cm of clearance, leaving 17.5 cm of
stone each side. East and west courses keep distinct surface parts and
native collision ranges. The street owns the middle strip in every LOD.
This replaces one six-face prism with two (+12 triangles; same trim
batch), not a second support layer or a material depth bias.

![The existing street between the two gate thresholds](road-sill.jpg)

Native Babylon HD view from the approach, using the [seed 1024 fixture](../../../tests/integration/vector/enclosure-map.ts).
Run the [stock contacts](../../../tests/unit/buildings/fortification.test.ts)
and [signed route](../../../tests/integration/vector/enclosure.test.ts)
tests with Vitest, then the [browser test](../../../tests/browser/enclosure.spec.ts)
with `SCENURGY_URBAN_QA=1`. The close diagnostic eye is 6.9 m before the
outer gate pivot, 0.48 m to its right, 1.54 m above its datum; look at
local (0, 2.82, 10), vertical FOV 1.04 radians. This camera is not an
editor control. The measurements verify contacts and surface coverage,
not runtime player collisions, device frame rate or autonomous navigation.

## Babylon HD stock review

![Two contrasting wall belts and the stair below the outer corner tower](belts.jpg)

![The camera sees through both open vaults](vault.jpg)

![The round turn is not required: a square corner can also meet unequal approaches](landing.jpg)

This reusable 1080p study instantiates a lower crenellated belt and higher
inner one, six existing merchant frontages and a painted review ground.
It is not a generated city preset. Render totals were 94 draws and 62,734
triangles including the ground and houses. The courtyard and slope are
intentionally bare. A larger urban layout needs separately fitted paved
approaches, shaded looser courts, and stronger material variation.
