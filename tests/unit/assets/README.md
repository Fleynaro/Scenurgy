# Asset unit tests

These tests check procedural geometry and mathematical constraints without a renderer.

- [Cosmos geometry](cosmos.test.ts) checks the admitted presets, deterministic output and detail levels.
- [Cosmos physics](cosmos-physics.test.ts) checks quantitative model invariants.
- [Cosmos winding](cosmos-winding.test.ts) checks the orientation of generated triangles.
