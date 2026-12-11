# Placement on one surveyed floor

[Interior pack](../README.md) · [Composition ownership](../../../docs/adr/0003-demand-led-composition.md) · [Furnishing contract](../../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md#houses-rooms-stairs-and-furnishing)

[FloorPlacement](placement.ts) is a stateless spatial specialist exported by the interior pack. It proposes one pose per bound item. It never produces another mesh, chooses a material, assumes all objects in a room are assigned, or writes a World. Each physical provider retains its own construction, support, optical, fracture and LOD contracts. Call it in a worker with ProviderControl and a quarter turn derived from the World seed.

Provide an observed flat floor rectangle (XZ in metres, positive Y up), its elevation, a complete list of protected rectangles, and at most 32 distinct local items with conservative construction bounds. An optional directed use requires an exact station, parallel edge gap (0–10 m), local +Z toward or away from the station, and an outward approach (0–10 m). Absent protection data is unknown. At most 64 exclusions are accepted. Signed coordinates stay within 16,384 m of the local origin.

The stateless search orders anchors before their dependents. A retained item has a single immutable pose. Its complete body and outward approach remain occupied. A fresh member can use a fixed surface, and a fixed member can constrain a fresh station by the inverse edge-gap equation. A requested subvolume constrains new bodies and their approaches while existing neighbors still occupy the full survey. Free poses occupy a 17 by 17 centre-first lattice with four yaws. Dependent poses align a whole edge to one station side using evenly spaced or central slots. The algorithm accounts for the offset between an asymmetric stock envelope and its local origin. Empty approach strips may share space, solids may not use it. Backtracking retracts both the stock and its strip. Work is bounded by 12,000 candidate visits by default, each linear in items and exclusions, with linear stack space after bounded ordering. The OpenTelemetry span records cumulative trials and rollbacks. Unsupported cycles, unknown observations, exhausted budgets and heuristic misses never refute all arrangements.

[Readback](verification.ts) projects stock corners from the returned poses, measures separation against independently observed reference geometry and checks every solid and approach again. The supported rounded stock permits up to 5 mm of difference between the reference edges and the nominal envelope gap. Float32 extent comparisons use 10 micrometres within the small room. The host must independently establish contacts, frame, exact recipe, measurement and authority. An empty strip alone does not certify a continuous route, a dynamic load or a character action.

Run `npm exec vitest run tests/integration/assets/floor-placement.test.ts` for the [geometric oracle](../../../tests/integration/assets/floor-placement.test.ts), including 120 signed, rotated and asymmetric domains, reversed registration order, reservations, corrupted measurements and interruption. No new visual provider is introduced by this operation.

The [layout vocabulary](../semantics/layout.ts) supplies discoverable assignment, service, finish and clearance symbols. Its ordinary rule AST binds a typed station, triggers a directional use obligation only for assigned members, and independently requires the usual facing. The [headless installation](../specialists/furnishing/README.md) gives these roles meaning in a public generation attempt. No type-to-position switch exists in the geometric specialist.

The verified 1.2 installation declares two constructive rules in [seated work](../semantics/rules/seated-work.rules.ts). A scoped `layout:seatedWork()` creates a requirement for a work surface with `layout:seatedUse`. That use requires seating through an ordered `layout:assigned` edge. Named hard uses and assignments can satisfy the corresponding existential slots. The ordinary service and spacing rules then apply to the resulting pairs. Idle surfaces and unrelated objects do not activate these goals. See [functional generation](../specialists/furnishing/README.md) for the supported catalog and budgets.

A directed seated use can supply asset-local functional ports to the existing placement search. [Seated use](seated-use.ts) obtains them from the v1 seated attachment and v1 load-bearing tabletop contracts through every owning-part transform. At each candidate pose the installed game profile accepts a seated-to-work rise of 0.15–0.45 m and horizontal reach up to 0.55 m to a point at least 0.01 m inside the declared work patch. An offset usable patch can therefore select a different side of the same station. The [reference verifier](../../../packages/generation/spatial/static-placement.ts) tests upward triangles of the nominated parts at the final points. A port alone gives no positive measurement. The general rectangular layout can also place items without a seated-use requirement.

The [layout registration](../semantics/layout.ts) exports `floorRuleGuide` with player-facing names and descriptions of the current constructive, access, spacing and orientation policies. The generation inspector reads executable predicates, protected effects and bindings from the selected catalog edition. Editing the guide leaves saved catalog digests stable.

## Shared spatial operations

[Placement traversal](../../../packages/spatial-solver/search/README.md) owns the visit
limit and retraction of successful trial reservations. This pack owns dependency ordering,
enumeration of edge slots, approach sharing and the required seated-work profile.
[Geometric relations](../../../packages/spatial-solver/geometry/README.md) test complete
envelopes and positive-area overlap in the floor frame. The seated-use check measures
vertical rise along +Y and Euclidean reach in XZ, both in metres. The [independent
readback](verification.ts) still recomputes transformed corners from the returned poses.
