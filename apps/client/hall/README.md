# Two-storey hall composition

[Browser client](../README.md) · [Stage 1 settlement and house gate](../../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md#9-implementation-order)

The default [installed dispatcher](../composition/installed.ts) returns `Unsupported` for the historical hall lock. The [compatibility regression](../../../tests/integration/crossing/crossing-generation.test.ts) installs the exact published catalog and coordinator explicitly and verifies its original witness.

This directory owns only the assembly of the fixed 16 × 14 m, two-storey T08 hall. Its
[request gateway](generation.ts) admits `World.Generate` through the shared protocol and
coordinator. The [design and scope](design.ts) install an independent catalog; existing upland
and river-cottage saves keep their original content addresses. Construction-neutral frame and
part contracts are in the SDK. Concrete stair and structural shell recipes live in the
[settlement asset pack](../../../asset-packs/settlement/README.md), not here.

The [authoring helper](design.ts) emits an ordinary draft for the hall, its staircase and a
small exterior apron. Run `installedHall()` to get the catalog for a virgin root,
`hallGeneration(journal)` to open the coordinator, then `handle(hallDraft(journal.head()),
signal)`. The public gateway accepts an equivalent JSON draft, same normalized SI values,
scope and command receipt. The [requirement reader](requirements.ts) refuses topology,
additional clauses, non-virgin occupancy and reuse it cannot verify. This edition does not
perform urban occupancy enumeration or choose among arbitrary styles.

The [specialist](specialist.ts) attaches the [actual exterior slab](apron.ts) at the west
threshold, asks both providers for bounded indexed render and independent contact buffers,
then [checks the joint route](route.ts) ([proof and limits](route-proof.md)). The request has hard constraints on measured route
width and headroom and required entry/stair topology. These route dimensions are certified
lower bounds; asking for more yields unresolved coverage, not proof that a different route
or shape cannot fit. Each successful F11 batch records
three entities, two typed relation edges and one witnessed planar reservation. A worker's
finite evidence may guide search, never publish. Authoritative verification and cold
reconstruction regenerate exact buffers from the pinned recipe; no meshes, actors or native
handles enter the journal. Abort/retry follows the shared coordinator; OpenTelemetry spans
record bounded phase results without changing feasibility or publication decisions.

The fixture proves an exterior-to-upper-floor path on real indexed supports and does not
invent a ramp under the steps. No normal player controller, stream ownership, multi-house
street graph, furniture generation or complex room planning is implemented here.
