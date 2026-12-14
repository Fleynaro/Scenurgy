# Nature geometry

[Nature pack](../README.md) · [Specialists](../specialists/README.md)

[Tile construction](tile.ts) reads a bounded, frame-local height source and emits indexed terrain and a shared edge profile. [Water construction](water-mesh.ts) consumes a lake witness and surveyed banks, clips the wet faces and provides a measurable surface. [The tree prototype](tree/README.md) supplies reusable geometry for separately selected sites.

[Ground-cover stock](ground/README.md) provides distinct directly buildable blades, sedges, heath and weathered stone at three detail levels. Model preparation alone is not authority to place them.

Relief and drainage decisions belong to [terrain](../terrain/README.md) and [hydrology](../hydrology/README.md). Mesh generation cannot change water levels, authorize a missing neighbor or publish a World. Preserve edge coordinates across changes to sampling and LOD. Exercise the terrain and lake suites with `npm exec vitest run -- terrain lake`.

[Editable understory](understory/README.md) supplies parameterized, versioned,
instancable visual stock. It does not reinterpret v1 sites or mutate terrain.
