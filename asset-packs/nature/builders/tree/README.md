# Tree construction and inspection

[Nature pack](../../README.md) · [Placement](../../vegetation/README.md) · [SDK geometry](../../../../packages/asset-sdk/geometry.ts)

## Woody stock

The [canopy contract](canopy.ts) and [geometry](canopy-form.ts) build compact wooded-landscape stock. Call `prepareCanopy(species,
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

[Branching growth grammar](growth/README.md) is the detailed, blendable tree exposed in the asset browser. See the [HD capture plan](../../previews/hd/README.md) for its actual renderer frame.

## Local damage in the Models flight inspector

The [pack card](../../gallery.ts) provides an optional `destructible` switch
(default **off**) on the branching tree. This is a session projection, **not** a
new World recipe. When enabled, [the projection](fracture.ts) partitions only
the original index ranges. CPU shape, texture, UVs and index order are unchanged.

The buried collar is immovable. Above it, boughs can separate at real seams.
Twig and leaf fans follow their named branch; overlapping leaves are not
load paths. The stem and its cavity use opposing bark faces for exposed wood.
Sparse branch ribbons have wooden edges, not an invented solid. The common
worker budgets bound cuts and the shared procedural section material.

Run `npm exec vitest run tests/integration/nature/tree-fracture.test.ts`
for measured crown separation across LODs and a hollow bare trunk. These are
mesh checks, not a simulation of timber mechanics. In Models enter **Flight
mode**, then choose **Enable damage**. The [oak browser check](../../../../tests/browser/gallery-surface-damage.spec.ts)
cuts the stem, observes departing sections and zero root drift, then compares
the reset frame with the original.
