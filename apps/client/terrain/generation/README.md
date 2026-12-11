# Terrain generation and jobs

[Parent overview](../README.md)

Pins the reference terrain edition and binds semantic requirements to worker-produced height and ecology data. Local planning evidence cannot commit a result on its own.

**Entry point:** [terrain-generation.ts](terrain-generation.ts). Semantic terrain tests check generation and atomic publication; worker survey tests exercise the transported bounds.

[The terraced-reach survey](../../../world-host/reference-surveys/terraced-reach.ts) owns the shared deterministic terrain and a
verified water read for this reference edition. Legacy river-site consumers and the
demand-led access composition use the same instrument. It does not know semantic owner roles,
choose a passage provider or authorize World writes.
