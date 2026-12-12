# Signed watershed and biome reads

[Nature pack](../README.md) · [T07 requirements](../../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md#relief-watersheds-and-surface-composition) · [Integration tests](../../../tests/integration/nature/landscape.test.ts)

This is a **nonvisual** height, stage and climate source, not a second generation path. Use
`@scenurgy/nature-pack/landscape` in a bounded worker with a solved, pinned input. The host
still owns authorisation, admission of new cells, exact revision checks and resource leases.
The sampler never writes World, starts workers, stores resident tiles or certifies traversal.

```ts
const field = await LandscapeSampler.prepare(recipe, retainedCells, { uplift: 0.8 });
const location = field.sample(-70, 261);
const tile = new TerrainTileBuilder(field).build({ x: -2, z: 4 }, 16);
```

[Preparation](sampler.ts) validates the existing [relief recipe](../terrain/README.md),
resolves optional heat/moisture biases (-1..1) and uplift scale (0..2), and pins the
source, controls and optional half-open **cell** rectangle together. The new digest is NOT
the legacy relief digest. A retained region keeps its exact original geometry, including
the square one-metre normal halo. Its existing water remains the owner's concern. A 96 m
transition collar fades from that surface to the new one. This is a compatibility boundary,
not proof of through-drainage across an already committed site or permission to edit it.

Frame positions are whole metres in signed XZ; elevation, hydraulic stage and water level
are integer millimetres. One 3:4:5 basis transform and bounded continuous warps define
transverse and longitudinal axes. The channel pitch is 448 m, tributary hillsides drain
toward estuarine lowlands from opposite sides of a divide, and the maximum inland station
is 960 m. The potential rises inland at 18 mm/m outside a 155 m level shelf and a 12 m
rock step. A widened channel occupies the shelf, a narrow cascade cuts the step. Irregular
banks join sediment fans or incised ridges according to local resistance. The
[inherited sampler](../terrain/relief.ts) and seven extra four-corner draws bound the
per-height cost, independent of camera position. Two extra draws compute [climate](climate.ts)
only on demand. Ground moisture, temperature and tree suitability vary continuously;
biome names classify the dominant mix for diagnostics, never hard-switch a material.

The wet set is **strictly** positive stage minus bed. A dry stage is only an interpolation
value. This analytic family supports large continuous, unconstrained background relief; it
does not solve director-pinned paths, flow rates, catchment discharge, confluences, arbitrary
shore obligations, tunnel cuts or road grading. Use the existing [surveyed solvers](../hydrology/README.md)
where applicable. Do not report a sampled background as satisfying a hard predicate.

**What if?** The same height port accepts a retained World region or a virgin signed tile;
changed climate does not move old banks. Wrong footprints, overstated height envelopes and
undersized work budgets must fail, not silently flatten a hill. The geometry and climate
tests exercise both signed address extremes, unlike LOD neighbors and a recovered
`World.Generate` request. Reproduce with
`npm exec -- vitest run tests/integration/nature/landscape.test.ts tests/integration/nature/terrain-seams.test.ts`.
