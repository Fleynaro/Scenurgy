# Nature pack

[First-party packs](../README.md) · [Stage 1 terrain requirements](../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md#relief-watersheds-and-surface-composition)

The [terrain kernel](terrain/README.md) implements reusable seeded base relief in a named surface frame. It has no World writer, renderer or network access. The terrain kernel does not edit a shared World or register a complete nature provider.

[Coarse hydrology](hydrology/README.md) reads a finite window of the pinned relief and routes to declared edge outlets. It neither edits the terrain nor proves physical water flow.


The [vegetation distribution kernel](vegetation/README.md) proposes bounded, owned sites from explicit final ground and density reads, independently of mesh LOD. It does not instantiate trees.

The [coarse evergreen](tree/README.md) supplies bounded trunk and crown geometry for accepted decorative sites.
