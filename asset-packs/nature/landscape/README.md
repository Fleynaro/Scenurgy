# Signed watershed and biome reads

[Nature pack](../README.md) · [Vector World design](../../../docs/VECTOR_WORLD_GENERATION_PLAN.md) · [Cave mesh tests](../../../tests/integration/nature/landscape-cave.test.ts)

The sampler is a **nonvisual** height, stage and climate source, not a second generation path. Use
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
[inherited sampler](../terrain/relief.ts) and eight extra four-corner draws bound the
per-height cost, independent of camera position. Two extra draws compute [climate](climate.ts)
only on demand. Ground moisture, temperature and tree suitability vary continuously;
biome names classify the dominant mix for diagnostics, never hard-switch a material.

The wet set is **strictly** positive stage minus bed. A dry stage is only an interpolation
value. This analytic family supports large continuous, unconstrained background relief; it
does not solve director-pinned paths, flow rates, catchment discharge, confluences, arbitrary
shore obligations, tunnel cuts or road grading. Use the existing [surveyed solvers](../hydrology/README.md)
where applicable. Do not report a sampled background as satisfying a hard predicate.

## Indexed banks, water and dry placement

In the v2 extension recipe, the first 60 m of the protected collar join **dry**
elevations. Only then does the last 36 m lower beds through the water level. This
prevents a previous low corner from tilting a level lake. An extra fine-scale
meander and varied widths keep narrow reaches from reading as straight channels.
The pre-existing reference relief and single-pond recipe do not change.

[Layer projection](layers.ts) takes the actual tile, validates its frame and pin,
and emits tight transferable RGBA multipliers and, only when wet, one indexed surface.
The inherited terrain slot is ground. A water hit belongs to the distinct water
mesh, not the entire rectangular tile and not a collision shape. Use one white PBR
ground multiplier. Heat, moisture, saturation and unit-normal slope mix the sand,
straw, leaf, exposed bedrock and snow reflectances. This is a continuous optical
cover, not an authoritative substrate or fine Semantic Vision classification.
The retained edge uses the original linear swatch exactly.

Depth is the difference between two affine surfaces on **each rendered triangle**.
Clip by its positive half-space, interpolate XYZ and gradient at the same fraction,
weld crossings by wet/dry endpoint keys and derive unit normals from the two-metre
gradient stencil. The same wet-first order works with unrelated index allocation
on the neighbouring LOD. Cost is linear in faces and vertices, up to two wet faces
per source triangle. This is not permission to extend the old closed-lake renderer.

[Scatter](scatter.ts) uses the existing 3 × 3 competition halo and four climate
samples per cell. A maximum of 48 attempts per owner, 432 per halo, is thinned by
competition, trunk clearance and slope. Support is measured on the flight edition's
16-subdivision triangles, not noisy point heights. Reject any potentially wet root
rectangle, including at a retained border. This deliberately sacrifices a few
otherwise valid sites. A final scan costs at most 48 × 824 face visits before
publishing; pass the already built bank to avoid an extra terrain allocation.
The result is a decorative tree distribution, not a biome-specific species model.

## Subtractive terrain

[Dry gallery patches](caves/README.md) use the emitted bank itself, not a portal shell.
The caller must own the survey, apply the actual face cut and clear coincident vegetation.
The sampler stays immutable; existing height queries do not see through an installed patch.

## Author-constrained basins

[habitatStation](habitat.ts) is the nonvisual field for a surveyed basin.
It receives the **actual** distance to admitted water in cells, including
painted water, rather than replacing a solved channel with a second river.
Nine constant-cost four-corner bands combine a regional mass, warped ridges,
spurs, outcrops, climate and local woodland propensity. Frequencies use
physical pitch and original survey extent, never the size of a mesh page
or streamed block. The upper range rolls off smoothly before the requested
maximum instead of clipping crests into a high horizontal plane.

## Signed understory survey

[Ground stations](ground-stations.ts) propose two of the four micro-quads
in each eight-metre square. The jitter is binary-exact even at the signed
limit. A 0.75 m inset exceeds the largest scaled tip radius (0.731 m), so
candidate footprints cannot collide across owner boundaries. The climate
and two overlapping noise wavelengths vary density separately from species
choice; neither the camera nor resident neighbours participate.

[The survey](ground-cover.ts) works against actual final triangles. It
rejects water-footprint overlap, entrance aprons, tree clearances and
unsupported grades, then stores each root on its measured face to the
nearest millimetre. A barren owner is valid. These are visual planting
reservations, not a collision grant or a guarantee that every moving leaf
would clear every slope.

## Resident hillside growth
