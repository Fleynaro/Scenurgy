# Asset packs and runtime integration tests

[Integration suite map](../README.md)

Independent mesh, registry, light-map and authored asset checks. This folder asserts both procedural measurements and the mapping from retained asset recipes to runtime handles.

**Representative test:** [asset-registry.test.ts](asset-registry.test.ts). Run the group from the repository root with `npm exec vitest run tests/integration/assets`.

[Floor placement](floor-placement.test.ts) checks directed relations and exclusion zones against transformed stock, including reversed registration order and partial evidence.
