# Terrain, hydrology and vegetation integration tests

[Integration suite map](../README.md)

Actual terrain tile windows, elevation and water surfaces, deterministic distribution and scenery correctness. Nature-pack topology does not depend on a plot or authored building.

[Subtractive rock / portal probes](terrain-portal.test.ts) read one finite 3-D field with actual Havok contacts. The [shared granted fixture](volume-fixture.ts) varies gate axis/direction; a sealed alternative blocks the same continuous capsule path. A stacked void retains a measured slab and an alternate opening can remain usable without carving a protected wall.

[Room and passage tests](chamber-network.test.ts) verify the actual six-room topology and mandatory waypoint, sweep native Havok through every recovered link, and retain adversarial hidden-bypass, duplicate-portal and exact-width cases. No fixture tells the verifier which rooms are adjacent.

[Subtractive gallery probes](landscape-cave.test.ts) measure real sculpted ground and an
underground void at the same coordinates. The [independent triangle ray](landscape-ray.ts)
is also used by the layer tests; it is deliberately separate from placement and rendering.

[Tree grammar](tree-grammar.test.ts) checks round-trips, hybrids, explicit zeros and rejected pins for the new tree stock.

[Growth stock](tree-growth.test.ts) reads five geometry levels back through the SDK, including bare/flowering hybrids, omitted parts and texture coverage.

[Mixed mature grove](tree-grove.test.ts) replays three complete surveys
with forward and backward delivery, checks per-site ground vertices and
budgets, and uses the [same scatter](tree-grove-fixture.ts) as the browser
review. This is independent of the smaller signed flight stock.

[Understory constructions](understory.test.ts) compare Gallery output to actual
SDK geometry, exact budgets, occurrence IDs and optical coverage across all four
levels of independently editable [Nature stock](../../../asset-packs/nature/builders/understory/README.md).
