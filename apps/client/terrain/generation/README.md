# Terrain generation and jobs

[Parent overview](../README.md)

Pins the reference terrain edition and binds semantic requirements to worker-produced height and ecology data. Local planning evidence cannot commit a result on its own.

**Entry point:** [terrain-generation.ts](../../../../asset-packs/nature/specialists/elevation/terrain-generation.ts). Semantic terrain tests check generation and atomic publication; worker survey tests exercise the transported bounds.

The player inspector receives the low and high elevations from the accepted reference triangulation after commitment. It links each checked minimum, in metres, to its admitted constraint ID. On cold readback the [region reader](../terrain-region.ts) can remeasure the geometry from the published design and seed. Historical thresholds require the original request. The role and World owner come from the publication receipt.

[The terraced-reach survey](../../../../asset-packs/settlement/reference-surveys/terraced-reach.ts) owns the shared deterministic terrain and a
verified water read for this reference edition. Legacy river-site consumers and the
demand-led access composition use the same instrument. It does not know semantic owner roles,
choose a passage provider or authorize World writes.

[Directional flight demand](flight-window.ts) predicts one 64 m cell in the direction
of motion, including reverse and strafe. It shares a five-by-five window through
[DetailResidency](../../../../packages/generation/spatial/detail/README.md) with a hard
limit of 25 visible units, 25 staging units and one retiring provider. A one-cell
move replaces five units, or nine on a diagonal. Travel direction changes demand,
never the recipe. The displayed footprint stays in place until all replacement
resources are ready. The guard keeps a spectator inside that footprint; it does not
authorize physical traversal or grant creation rights in a neighbouring region.
[Signed-window tests](../../../../tests/unit/flight-window.test.ts) exercise overlap,
order, byte ceilings, held inputs and publication fences with a detached host.

The [landscape transport](landscape-wire.ts) is distinct from the three-cell
`terrain.tile` survey and contact resource. The [worker](landscape-work.ts)
reconstructs both the inherited sampler and the signed catchment locally. Its
one retained preparation contains the seed, catalog, core and extension pins,
plus the tree and dry-ground bindings. No scene, per-cell history, neighbour mesh
or authority object crosses the worker boundary. The worker returns one finite
bank with vertex reflectance, clipped water and stable vegetation proposals.
A preserved bank must match the original geometry before using the original pond.
The host checks tight allocations, winding, area, pins, normals, signed owner
and colour domains before upload; tree attribution is checked separately against
independent expectations. An unrecognised continuation does not widen the
original relief proof or authorize new collisions.

[Transport tests](../../../../tests/integration/nature/landscape-worker.test.ts)
start at real World admission and inspect transferred buffers, including an
original wet cell, the shared 65-sample edge and remote signed cells revisited
after a different seed. The test deliberately crosses a structured-clone transfer
boundary; an actual browser worker is a separate check.

## Subtractive gallery handoff

The signed spectator continuation is now pinned to `client:flight-range/v2` plus
[the cave edition](../../../../asset-packs/nature/landscape/caves/README.md). The
[adapter](landscape-cave.ts) proposes a gallery only outside the preserved three
owners. The empty protection list applies **only** to the finite list of features
in this independent visual recipe, not to a populated SitePlan, a committed
World or the legacy Three Hollows survey. New occupant types must supply their
reservations before entering this recipe.

The worker transfers the uncut bank for original topology checks, plus five
tight arrays only on success. It removes canopy candidates over the incision
without moving or renumbering neighbours. The receiver checks the exact dry
replacement: refuse hidden cuts on retained terrain, altered excluded faces,
unmatched rim halfedges, overlapping water and imported vegetation without
support. Do not bind a signed spectator cell to the older physical permission.
In [the worker probes](../../../../tests/integration/nature/landscape-worker.test.ts),
a real admitted projection reaches Havok in an **independent test**. Restoring the
original bank closes the approach to a downward sweep. This is not a new runtime
contact grant or a proof of general navigation.
