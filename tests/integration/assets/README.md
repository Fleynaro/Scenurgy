# Asset packs and runtime integration tests

[Integration suite map](../README.md)

Independent mesh, registry, light-map and authored asset checks. This folder asserts both procedural measurements and the mapping from retained asset recipes to runtime handles.

**Representative test:** [asset-registry.test.ts](asset-registry.test.ts). Run the group from the repository root with `npm exec vitest run tests/integration/assets`.

[Floor placement](floor-placement.test.ts) checks directed relations and exclusion zones against transformed stock, including reversed registration order and partial evidence.

[Site geometry](site-geometry.test.ts) independently reads the union of both detail levels from transferred indexed vertices and compares it with the prepared local bounds for all 18 stock forms, all quarter turns, and one- or ten-metre surveys with off-centre placements.
