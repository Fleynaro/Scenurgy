# HAVw A6 Juggernaut

[Ground vehicles](../README.md) · [Artwork attribution and CC BY-NC 4.0 terms](LICENSE.mesh.md) · [Survey pipeline](../../../../../tools/juggernaut/README.md)

**Models → Star Wars → HAVw A6 Juggernaut** shows the transport, its cockpit, passenger deck and side opening. The posed exterior in the first preset is based on the user's original USDZ by Anthony Schmidt (@risto296); see the [original artwork](https://sketchfab.com/3d-models/star-wars-havw-a6-juggernaut-68f3c98af22f49e5bf3ba2555e0faf38). Noncommercial artwork; keep the credit with copies and renders. The five supplied stills informed paint and interior choices, not image sampling. All maps are generated.

**AutoSim**: choose Test drive or select the same model in Games. Use **Field**: the vehicle needs an open launch site almost 50 m long by 26 m wide. The garage prefers Field unless launched from an editor map. Ordinary streets are not suitable and a safe launch point is not guaranteed on every authored map.

- W/S to drive/reverse, A/D to steer, Space for handbrake, C for cameras, R to reset.
- Stop, then use **F** or **Side platform**. The door swings out over the wheels. Once fully deployed, W/S move along the traversable platform, through the saloon and bellows into the forward cab. Mouse look follows the body. F returns to drive; the ten-wheel chassis stays parked during inspection and starts accepting drive input again only when closed.
- This is a constrained, reversible first-person inspection path starting at the elevated threshold, **not** a free pedestrian on the terrain or a climbing animation. Three forward chairs are real AutoSim contact positions (driver plus two passengers). Inward-facing saloon benches are visual fittings, not additional animated avatars.

## Authoring

All coordinates are in the same right-handed metre frame: +Y up, +Z toward the cab, +X toward the opening. Length is normalized to 49.4 m. The supplied mesh has a wider stance than the nominal 19.6 m specification: keeping its actual proportions produces a 25.42 m wheel envelope and a 30.17 m mast. The width slider changes transverse stock and station placement together, not the rolling radius. Five axle lines use mirrored hubs; front and aft pairs counter-steer, the middle pair is fixed. Each wheel has separate suspension travel. Speed governor, acceleration, brake response and suspension stroke are editable independently. These are fictional gameplay values, not real vehicle engineering data.

The shell is partitioned at the threshold, the two internal bulkheads and the windshield. The same floor at Y=12.8 runs from the platform through the joint into the cockpit. The hinged leaf becomes the platform itself. The door and steel frame have separate construction proxies. The external vehicle collision envelope is deliberately conservative; traversal uses the bounded internal route rather than treating that outer hull as walkable terrain. The mast, side trim and top fittings are static. No combat systems.

The fitted interior has a three-seat bridge, independently turning handwheel, crew consoles, practical fixtures, inward-facing seats, overhead lockers and an illuminated gangway. Adjust row pairs, rack depth, upholstery, instrument face and glow, work lights, hull, trim, stripe, rubber and hub colours. Seed, dust, wear and gloss are independently adjustable. A periodic procedural chart with staggered seams and chipped enamel is evaluated at 128 / 256 / 512 / 1024 px for Eco through Ultra; it contains no baked lighting. AutoSim uses the normal lightweight drive-material path rather than uploading the inspection charts.

## Geometry and identity

The public entry point is `@scenurgy/star-wars-pack/vehicles/juggernaut`. Calling `describeJuggernaut(patch)` returns the construction with semantic slots, optical transmission, ten load contacts, three occupant ports, boarding threshold and LOD budgets. `buildJuggernaut(0|1|2, patch, quality)` seals the corresponding recipe, validates indexed buffers and installs controls. Merged colour batches preserve individual hit ownership. Owners under `a6.axleN.left/right` track roll, suspension, steering and camber independently; `a6.port.leaf` is the actual moving plate. Assets use the shared road-installation contract, not a second physics engine.

Near keeps the measured shell and tyres, including tread channels and individually clocked hubs. Mid uses the surveyed tyre section at 28 angular samples, reduced interior trim and simpler gauges. Far retains the outer plates, mast, portal, central passage, ten 12-sided drums and the three cab seat anchors while omitting saloon furniture and secondary springs. Eco caps the near request at Mid. Geometry buffers exclude optional maps and renderer-owned control partitions. Gameplay chassis dimensions are LOD-independent.

## Reproduce

```sh
npx vitest run tests/integration/assets/juggernaut.test.ts tests/unit/drive-fleet.test.ts
npx playwright test tests/browser/games-model-launch.spec.ts tests/browser/drive-fleet-picker.spec.ts -g juggernaut --workers=1
```

The integration tests use actual triangle intersections along the approach, closed versus deployed, in addition to controls, station motion, oversized validation and Havok travel on level ground. Browser tests cover the independent Models handoff and generated terrain.
