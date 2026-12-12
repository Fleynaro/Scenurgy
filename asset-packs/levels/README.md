# Levels · joined architectural shells

[Asset packs](../README.md) · [Director freedom](../../docs/GOAL_DRIVEN_GENERATION_PLAN.md) · [Spatial contracts](../../docs/SPATIAL_LAYOUT_PLAN.md) · [Pack rules](AGENTS.md)

A level is a single architectural assembly, not a set of rooms positioned by a browser preset. The [public entry](index.ts) accepts an aggregate room/deck demand, an exact directed graph, or a mixture. Its [planner](plan/README.md) chooses missing coordinates and returns a provisional witness. Its API knows nothing about individual example names, camera poses, player permissions or saved worlds. The solver does not publish events or infer permission to replace existing assets.

Example: request two floors and a circular hall, leaving destinations unspecified. A room or passage finish overrides only the supplied scalar keys.

```json
{"count":[6,9],"decks":2,"storey":5,"branching":0.55,"curvature":0.6,
 "finish":{"pipes":3,"abandonment":0.25},
 "rooms":[{"id":"hub","shape":"round","width":16,"finish":{"pipes":0}}]}
```

Explicit geometry: `{"rooms":[{"id":"a"},{"id":"b"}],"links":[{"id":"elbow","from":"a","to":"b","bearing":27,"turn":-65,"profile":"square","endProfile":"round","rise":3.8,"stairs":true}]}`. Director JSON must be admitted with [decodeLevel](plan/spec.ts). No arbitrary expression or external resource names are resolved. The [unit checks](../../tests/unit/assets/levels.test.ts) exercise both population expansion and constrained cuts. Follow the [test plan](../../docs/TESTING_PLAN.md); passing these analytic checks does not certify an emitted visual surface, a live actor or a device performance gate.
