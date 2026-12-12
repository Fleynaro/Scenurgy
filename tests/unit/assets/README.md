# Asset unit tests

These tests check procedural geometry and mathematical constraints without a renderer.

- [Cosmos geometry](cosmos.test.ts) checks the admitted presets, deterministic output and detail levels.
- [Cosmos physics](cosmos-physics.test.ts) checks quantitative model invariants.
- [Cosmos winding](cosmos-winding.test.ts) checks the orientation of generated triangles.

[Level ports](levels.test.ts) checks independent arc endpoint integration, floor cardinality, cycles, conflicts and strict sparse constraints.
