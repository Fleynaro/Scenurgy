# Asset packs and runtime integration tests

[Integration suite map](../README.md)

Independent mesh, registry, light-map and authored asset checks. This folder asserts both procedural measurements and the mapping from retained asset recipes to runtime handles.

**Representative test:** [asset-registry.test.ts](asset-registry.test.ts). Run the group from the repository root with `npm exec vitest run tests/integration/assets`.

[Floor placement](floor-placement.test.ts) checks directed relations and exclusion zones against transformed stock, including reversed registration order and partial evidence.

[Site geometry](site-geometry.test.ts) independently reads the union of both detail levels from transferred indexed vertices and compares it with the prepared local bounds for all 18 stock forms, all quarter turns, and one- or ten-metre surveys with off-centre placements.

The [Arclight cruiser tests](arclight.test.ts) open the installed pack through the public asset registry. Transverse slices count the actual engine outlets and bow prongs. A dorsal ray measures the surface revealed by the sliding flight bay covers. The 100-assignment matrix measures indexed hull lengths and bilateral beam extents for both parameter extremes and off-grid lengths. Separate cases cover repeatable geometry, bound liveries, light and detail controls, cancellation and resource limits. Run `npm run test:builder -- --provider arclight` or select one case in the [builder fixture catalog](../../../tools/provider-fixtures/README.md).

The [Venator probes](venator.test.ts) share [indexed geometry measurements](starship-probes.ts) with Arclight. They check the paired towers, eight engine faces, deck openings, support geometry and resource budget in the [second cruiser family](../../../asset-packs/star-wars/venator/README.md). Run `npm run test:builder -- --provider venator`.

The [Star Wars registry test](arclight-catalog.test.ts) loads both cruisers alongside a second setting and checks that the worker links its executable operation only under the reviewed manifest digest. A delayed registration must never run for a different digest or return a registry after its lease is cancelled.
