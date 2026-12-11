# Coarse evergreen display prototype

[Nature pack](../README.md) · [Placement](../vegetation/README.md) · [SDK geometry](../../../packages/asset-sdk/geometry.ts)

[buildCoarseTreePrototype](prototype.ts) supplies two normalized, right-handed, closed triangle batches with stable `trunk/bark` and `crown/needles` bindings. A rim of eight points tapers from one trunk radius at y=0 to 0.48 at 70% height. Three staggered whorls of needles have alternating lifted/drooping tips, pitched shoulders, solid undersides and a common top at height one. Horizontal crown radius and trunk radius can scale independently; both must retain the same vertical scale, yaw and base placement. The eight-sided trunk stays within the admitted vegetation footprint; that footprint **does not** bound the overhanging canopy.

32 trunk and 96 crown triangles are shared by every instance, independent of seed, count and density. Each call returns fresh typed buffers. There are no textures, network assets, World writes, trunk physics, alpha cards, branch semantics, fracture, wind rig or promise of full-detail trees. This is the coarse visualization of a separately accepted cosmetic site. Run `npm exec vitest run tests/unit/coarse-tree.test.ts` to check actual winding, closed surfaces, normalized bounds and slot partitions.
