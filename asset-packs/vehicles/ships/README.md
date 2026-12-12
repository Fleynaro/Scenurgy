# Procedural ships

[Vehicles](../README.md) · [Asset SDK](../../../packages/asset-sdk/README.md) · [Builder plan](../../../docs/BUILDER_ARCHITECTURE_PLAN.md)

This family owns vessel geometry, not buoyancy, propulsion simulation, docking or an entire port.
Start with [parameters](parameters.ts) for sparse, validated, unit-labelled fields and [layout](layout.ts) for the common station solver. The separate `@scenurgy/vehicles-pack/ships` export exposes these reusable calculations. The first checkpoint covers layout; render integration and measured visual acceptance are pending.

Local axes are +Z forward, +X starboard and +Y above the waterline, centred longitudinally. Stations run from zero aft to one forward. The two end tapers have independent fullness, rake and freeboard rise. Each hull uses separate bilge, keel, side flare and topside curves; several hulls may support one continuous deck. Interior access reserves two landings before a cargo bay can be admitted. A narrow hull which cannot accommodate its requested door or a roof with insufficient headroom is rejected, never squeezed to a false fit.

**What if?** A narrow sailing catamaran and a loaded timber single hull should obey the same threshold and deck constraints. A wing-assisted trimaran carrying freight is not a preset discriminator. A request for an open boat with an enclosed room is contradictory. The parameter codec and layout have no setting, preset or seed dispatch. New coexisting builders remain pack registrations, not changes to the world coordinator.

Run `npx vitest run tests/unit/ship-layout.test.ts` for the [station sweep](../../../tests/unit/ship-layout.test.ts), mixed assemblies and negative requests.
