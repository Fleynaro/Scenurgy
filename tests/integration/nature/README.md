# Terrain, hydrology and vegetation integration tests

[Integration suite map](../README.md)

Actual terrain tile windows, elevation and water surfaces, deterministic distribution and scenery correctness. Nature-pack topology does not depend on a plot or authored building.

**Representative test:** [terrain-world.test.ts](terrain-world.test.ts). Run the group from the repository root with `npm exec vitest run tests/integration/nature`.

[Subtractive rock / portal probes](terrain-portal.test.ts) read one finite 3-D field with actual Havok contacts. The [shared granted fixture](volume-fixture.ts) varies gate axis/direction; a sealed alternative blocks the same continuous capsule path. A stacked void retains a measured slab and an alternate opening can remain usable without carving a protected wall.

[Room and passage tests](chamber-network.test.ts) verify the actual six-room topology and mandatory waypoint, sweep native Havok through every recovered link, and retain adversarial hidden-bypass, duplicate-portal and exact-width cases. No fixture tells the verifier which rooms are adjacent.

[Ground worker](ground-worker.test.ts) also measures three independent
wet forest cells at seed 733391. Every accepted reed, tuft and rock must
clear the actual wet footprint, surrounding trunks and adjacent stations.
This is separate from the [Site slope benchmark](../settlement/shoulder-cost.test.ts).

[Landscape reads](landscape.test.ts) cross signed cell extremes, changed climate, bounded extension of a real recovered World, retained halo normals, wet/dry coverage and adverse budgets.

[Landscape layer checks](landscape-layers.test.ts) independently ray-test wet triangles and trunk roots, retained water levels, mixed-detail edges, transport pins and negative budget cases.

[Subtractive gallery probes](landscape-cave.test.ts) measure real sculpted ground and an
underground void at the same coordinates. The [independent triangle ray](landscape-ray.ts)
is also used by the layer tests; it is deliberately separate from placement and rendering.

[Mixed flight pressure](flight-compute-pressure.test.ts) runs the ordinary
landscape renderer against actual shared Site, survey and canopy worker
receipts. It distinguishes progression after charged work, a reversed
waiting cell, and a malformed transferred pin that must remain blocked. It also
holds an actual 30,982-byte Site packet during the last loan's cancellation and
checks that the new loan cannot dispatch until the original 8 MiB reservation
settles. A fresh terrain World generation, the next 25-page flight, and the next
Standard Site geometry proceed without retry or reviving the old transfer.

[Wet flight rewind](flight-wet-rewind.test.ts) shares one real worker ledger
with Site, v3 canopy and evolving signed terrain. It compares exact visible
bank geometry and tree picks through three round trips, rejects altered
parked geometry, and observes reclaim before a new target and real cold replay.

[Grounded camera reversal](terrain-grounded-reversal.test.ts) holds actual
eastern visual or native receipts behind the real orbit controller. Returning
before publication preserves the same two meshes and same two Havok bodies;
returning after publication rebuilds independent coverage.
The same fixture opens a real cold wooded Player Restore under the retired
Site encoder's full 8 MiB reservation. An obsolete view is canceled before
dispatch; the next view starts unaided after release with identical decoded
packets, tree coverage and independent Havok rays.

[Tree grammar](tree-grammar.test.ts) checks round-trips, hybrids, explicit zeros and rejected pins for the new tree stock.

[Growth stock](tree-growth.test.ts) reads five geometry levels back through the SDK, including bare/flowering hybrids, omitted parts and texture coverage.

The [tree grammar](tree-grammar.test.ts) exercises the full parent matrix,
[growth builds](tree-growth.test.ts) inspect real tier and coverage changes,
and [woodland transfers](tree-woodland.test.ts) drive two 25-cell residency
allowances, atlas ownership, corruption rejection and cold version pins.
The CPU flight fixture explicitly models raw-texture upload completion on
NullEngine only for the woodland edition. It does not verify a GPU draw.

[Mixed mature grove](tree-grove.test.ts) replays three complete surveys
with forward and backward delivery, checks per-site ground vertices and
budgets, and uses the [same scatter](tree-grove-fixture.ts) as the browser
review. This is independent of the smaller signed flight stock.

[Understory constructions](understory.test.ts) compare Gallery output to actual
SDK geometry, exact budgets, occurrence IDs and optical coverage across all four
levels of independently editable [Nature stock](../../../asset-packs/nature/builders/understory/README.md).
