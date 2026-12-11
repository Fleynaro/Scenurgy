# Site computation

[Shared compute pool](../README.md) · [Site construction](../../../../asset-packs/settlement/builders/site/README.md) · [Viewport](../../rendering/site/README.md)

[planSite and materializeSite](index.ts) dispatch separate solving and residency requests over the player's existing persistent worker. The SHA-256 digest covers the full canonical operation, local constraints, LOD and row interval. The [worker](worker.ts) checks that digest and reconstructs a verified request/plan pair before building geometry. The main-realm decoder checks the correlation, trace, transferred array dimensions, byte charge and contiguous face attribution.

Each transfer fits the 8 MiB pool, including its encoded request and an allowance of 5 MiB for geometry. Large surveys start in strips. Dense geometry can subdivide a strip at exact row boundaries. The renderer retains these independently owned batches without copying the combined mesh. Splits preserve both requested detail and geometry by using global survey coordinates and stable owner seeds. Dense individual rows instead resume at exact polygon boundaries. Partial owner extents are merged when pages are joined.
