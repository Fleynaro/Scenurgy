# Terrain generation and jobs

[Parent overview](../README.md)

Pins the reference terrain edition and binds semantic requirements to worker-produced height and ecology data. Local planning evidence cannot commit a result on its own.

**Entry point:** [terrain-generation.ts](../../../../asset-packs/nature/specialists/elevation/terrain-generation.ts). Semantic terrain tests check generation and atomic publication; worker survey tests exercise the transported bounds.

The player inspector receives the low and high elevations from the accepted reference triangulation after commitment. It links each checked minimum, in metres, to its admitted constraint ID. On cold readback the [region reader](../terrain-region.ts) can remeasure the geometry from the published design and seed. Historical thresholds require the original request. The role and World owner come from the publication receipt.

[The terraced-reach survey](../../../../asset-packs/settlement/reference-surveys/terraced-reach.ts) owns the shared deterministic terrain and a
verified water read for this reference edition. Legacy river-site consumers and the
demand-led access composition use the same instrument. It does not know semantic owner roles,
choose a passage provider or authorize World writes.
