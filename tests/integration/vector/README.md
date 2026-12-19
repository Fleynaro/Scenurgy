# Vector world generation integration

Run `npm run test:vector` from the checkout root. The tests call the shipping
authoring and generation modules and require emitted provider geometry, not
test-created outlines or designer names.

- [Dependency boundary](isolation.test.ts): verifies the deployed world
  entry, the installed workspaces and Vite's independently resolved client
  and module-worker graphs.
- [Metropolis geometry](metropolis.test.ts): actual slab area, varied
  oriented native buildings, stable placement across three geometry tiers.
- [Distant survey](horizon.test.ts): signed 2 × 2 sectors, reverse-order
  projection hashes, native-overhang masks and matching 4 m perimeter
  samples at both the detail and coarse landscape boundaries.
- [Distant discovery](remote-discovery.test.ts): native streets and
  buildings from local signed requests without generating the origin.
- [Authored footprints](footprint.test.ts) and [context](context.test.ts):
  exact requirements, quota ownership, diagnostics and local overrides.
- [Exterior](../vector-terrain.test.ts) and [interior](../vector-interiors.test.ts):
  measurable natural passages, seams, openings, stairs and furnished rooms.
- [Browser workflow](../../browser/vector-editor.spec.ts): the real Home
  action, map editor and Babylon preview with automatic chunk demand.
- [Freeway dependencies](freeway-owners.test.ts): requests the complete
  cropped owner ring at page (1, −1), including the district that would
  be missed by checking the centre or the vector schema alone.
- [Modern page pairs](urban-packets.test.ts) compare transfer hashes in
  reverse request order, protected land and actual winter pigment. See
  [the opt-in editor matrix](../../../docs/URBAN_WORLDS_EDITOR_QA.md).

[Era scope](era.test.ts) contrasts a mixed inspection catalog with a protected
exterior, exact pin and street provenance, narrow intersections and legitimate
modern neighbours. Run it with `npx vitest run tests/integration/vector/era.test.ts`.

- [Timber Merchant Town](timber-town.test.ts): verify two seeds, signed
  neighbour order, cropped ownership, actual door and yard lanes, overhead
  ridge heights, incompatible stock and the 16 MiB prepared packet limit.
  Run the separate browser check with
  `SCENURGY_URBAN_QA=1 npx playwright test tests/browser/timber-town.spec.ts --workers=1`.

[Interior walking](building-walk.test.ts) drives the production pedestrian solver through rotated native apartment stock, checking floor heights, wall rejection and cancelled staging.

The same [walking probe](building-walk.test.ts) checks a second route through a newly breached partition, comparing native triangles and actual movement after replacing the contact grid.

[District admission](city-district.test.ts) resolves the [sandbox map](../../../apps/client/games/city/district.ts)
at Near, Mid and Far and walks the ordinary pedestrian solver from both street
approaches to their native raised landings. It also checks room for a parked
group. Run with `npx vitest run tests/integration/vector/city-district.test.ts`.

Building walk also exercises actual detached stock in the [falling member ring](../../../apps/client/games/city/collapse.ts),
including signed rebasing, energy loss, a second admission and finite lifetime.
