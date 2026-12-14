# Coarse evergreen display prototype

[Nature pack](../../README.md) · [Placement](../../vegetation/README.md) · [SDK geometry](../../../../packages/asset-sdk/geometry.ts)

[buildCoarseTreePrototype](prototype.ts) supplies two normalized, right-handed, closed triangle batches with stable `trunk/bark` and `crown/needles` bindings. A rim of eight points tapers from one trunk radius at y=0 to 0.48 at 70% height. Three staggered whorls of needles have alternating lifted/drooping tips, pitched shoulders, solid undersides and a common top at height one. Horizontal crown radius and trunk radius can scale independently; both must retain the same vertical scale, yaw and base placement. The eight-sided trunk stays within the admitted vegetation footprint; that footprint **does not** bound the overhanging canopy.

32 trunk and 96 crown triangles are shared by every instance, independent of seed, count and density. Each call returns fresh typed buffers. There are no textures, network assets, World writes, trunk physics, alpha cards, branch semantics, fracture, wind rig or promise of full-detail trees. This is the coarse visualization of a separately accepted cosmetic site. Run `npm exec vitest run tests/unit/coarse-tree.test.ts` to check actual winding, closed surfaces, normalized bounds and slot partitions.

![Coarse evergreen reference grove, perspective and four sides](evergreen-review.png)

This review sheet is from the [real WebGL2 fixture](../../../../tests/browser/tree-review.spec.ts), seed 41017, six 720×480 camera captures from the production-compiled code. The grove sits on the known 2% X / 3% Z support slope; orthographic close-ups isolate a single accepted tree against a plain backdrop to avoid foreground occlusion. The fixture reads both actual instanced GL draw sizes, picks a triangle of the selected crown and checks the instance key; the two meshes/materials are explicitly retired. The headless cloud diagnostic disabled unsupported gamepad access in the temporary browser harness; neither the client nor the checked-in test overrides device APIs. This is a coarse visual reference, not an approved image-diff baseline, physical-phone measurement or full-detail woodland.

See the [parent module](../README.md) for the installation and responsibility boundaries.

## Optional woody stock, version 1

The additional [canopy contract](canopy.ts) and [geometry](canopy-form.ts)
are distinct from the pinned evergreen above. Call `prepareCanopy(species,
catalog)` for an SDK construction and `canopyGeometry(species, level)` for a
single opaque batch. Preparation does not admit a tree or authorize contact.
The root attachment is the accepted centre in right-handed metres, Y up,
with a 1 mm placement tolerance, **not** a load-bearing support. There are
no colliders, attachment claims on other assets or World writes.

Stock length units are metres. Scale X/Z by the accepted trunk radius
divided by 0.42 m. Each measured root fits that disc, and even the widest
shoot stays inside the 4.4-radius clearance used for cave openings. Do not
offset the centre when varying yaw or age. The buried bark closes below
zero. A golden-angle spiral separates neighbouring limbs: older fronds
droop, inner spears climb, spruce sprays taper with height, and oak forks
carry irregular overlapping pads. Dry and cool climate samples favour
conifers; heat plus available moisture shifts the mixture towards palms.

The [indexed shell emitter](canopy-mesh.ts) closes independent folds, caps
and leaf clusters. Every range addresses one stable semantic part. Follow
the slot to its part and substance, then its parent: individual peripheral
bundles belong to a spray or frond, the primary foliage to a branch or
the stem. Dropped parts have no hit triangles. Linear vertex colours retain
tip variation and darker undersides, without opacity cutouts. Each level
is generated directly: medium omits peripheral sprigs and reduces rings,
far keeps primary leaf masses and a minimal stem. The table gives measured
vertices, triangles and geometry bytes per stock draw, not instance costs:

| Species | Near                   | Medium             | Far               |
| ------- | ---------------------- | ------------------ | ----------------- |
| Spruce  | 1,613 / 2,502 / 79,532 | 206 / 336 / 10,256 | 118 / 160 / 5,680 |
| Oak     | 1,487 / 2,250 / 72,980 | 206 / 336 / 10,256 | 118 / 160 / 5,680 |
| Palm    | 1,577 / 2,334 / 77,084 | 194 / 336 / 9,776  | 82 / 112 / 3,952  |

Run `npm exec -- vitest run tests/integration/nature/tree-stock.test.ts`.
Besides SDK checks, this checks directed shell closure, per-shell signed
volume, actual overlap back to the stem, foreground vs occluded surfaces,
the cave envelope and repeatability. Each surface table stays below 14,000
canonical JSON characters. Local WebGL review compared all three levels
from four sides, above and at the oak forks with an opaque rough PBR finish.
The near palm has real gaps between its pinnae. Far oak and spruce still
show strongly faceted tips if viewed at inspection distance. These are
cosmetic stock meshes, not individual needle scans or mobile frame timings.

[Branching growth grammar](growth/README.md) adds a separate, blendable tree shape contract. It does not change either historical prototype above.

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../../previews/hd/README.md).

**Evergreen prototype · Ridge spruce**

![Evergreen prototype, Ridge spruce, rendered in the asset inspector](../../previews/hd/evergreen.jpg)

## Local damage in the Models flight inspector

The [pack card](../../gallery.ts) provides an optional `destructible` switch
(default **off**) on the branching tree, coarse evergreen and vegetation
survey. This is a session projection, **not** a new World recipe. On
ordinary inspection no damage geometry, graph or chart is constructed.
When enabled, [the projection](fracture.ts) partitions only the original
index ranges. CPU shape, atlas, UVs, draw order and triangles are unchanged.

The buried collar (or the coarse trunk’s bottom cap) and survey tile are
immovable. Above them, boughs can separate at real seams. Twig and leaf
fans follow their named branch; overlapping leaves are not load paths.
The stem and its cavity use opposing bark faces for exposed wood. Sparse
branch ribbons have wooden edges, not an invented solid. The active scale
depends on trunk radius and height, not on how many other trees the tile
contains. Cuts use the common worker budgets and the shared procedural
section material without baked lighting.

Run `npm exec vitest run tests/integration/nature/tree-fracture.test.ts`
to exercise a complete crown separation on five real LODs, a hollow bare
trunk, a coarse conifer and an isolated edit in a planted stand. These
are mesh checks, not a simulation of tree growth or timber mechanics.
In Models, enter **Flight mode** and select **Enable damage**. The
[oak browser check](../../../../tests/browser/gallery-surface-damage.spec.ts)
cuts the stem, observes departing sections and zero root drift, then
compares the reset frame with the original.
