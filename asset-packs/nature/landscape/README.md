# Signed watershed and biome reads

[Nature pack](../README.md) · [T07 requirements](../../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md#relief-watersheds-and-surface-composition) · [Integration tests](../../../tests/integration/nature/landscape.test.ts)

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

**What if?** The same height port accepts a retained World region or a virgin signed tile;
changed climate does not move old banks. Wrong footprints, overstated height envelopes and
undersized work budgets must fail, not silently flatten a hill. The geometry and climate
tests exercise both signed address extremes, unlike LOD neighbors and a recovered
`World.Generate` request. Reproduce with
`npm exec -- vitest run tests/integration/nature/landscape.test.ts tests/integration/nature/terrain-seams.test.ts`.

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

An optional fourth argument to `landscapeLayers` requests the continuous
climate in a separate tightly packed byte stream. The channels are temperature,
moisture, saturation and optical blend to the retained swatch, each in
normalized unsigned bytes. They use the same stations already sampled for the
RGBA, before quantization. No height, water test, normal or material opacity
changes. The [signed client](../../../apps/client/terrain/generation/README.md)
further protects the lip after its entrance survey; this step is not a new
permission to excavate a bank.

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

**Checks.** [Layer probes](../../../tests/integration/nature/landscape-layers.test.ts)
read actual faces, active buffers and normals; ray-check water and accepted trees;
and reject altered pins, hidden wet terrain and mismatched owners.
Run `npm exec -- vitest run tests/integration/nature/landscape-layers.test.ts`.
For the visual audit, reconstruct seed 41017 with the inherited domain, in a
5 × 5 cell window centred on each target's owner. Use a right-handed Babylon
arc camera, target Y at local stage, white PBR ground (roughness .92), water
(.027,.2,.28; roughness .27), hemisphere .72 and sun (0.75,-0.8,0.35) at 2.15.
Inspected 640 × 360 Chromium/SwiftShader cuts for the shelf (-185,-190;
alpha .28, beta .58, radius 152 m), both sides of the drop (-100,-80; 2.2,
1.0,94 m and -1.2,1.13,80 m) and coast (-345,-465;1.85,.81,153 m).
The isolated bank/water pass at 8/16/32 subdivisions emitted 12,219 / 24,543 /
71,780 triangles in the shelf window and 14,732 / 29,497 / 86,185 at the coast.
Maximum coastal water bytes per tile were 10,560 / 17,952 / 46,824. No open
seam was apparent. The reverse flank exposes a coarse cascade, and the upstream
angle is largely occluded by the ridge. Strong reflections, plain materials and
lack of fine bank foliage remain visible limitations. These are geometric and
desktop checks, not mobile acceptance, full visual realism or navigability.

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

[Station finishing](finish.ts) reuses the signed climate field, not the
normalised location in a diagram. Thermal erosion of the green cover, grit,
wet-bed wavelength and patchiness remain scalar inputs to the site's
[installed material and planting contract](../../settlement/builders/site/README.md#woodland-cover).
The station key is a separate lattice draw, including the high signed words.
Only the solver owns water membership and grading.

The [receiving site contract](../../settlement/site/README.md#watershed-provider)
owns grading and all hard requirements. The same scalar proposal is used on
the signed continuation. This is a terrain candidate, not an assertion that
a generated station is reachable or that a particular tree exists.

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

[The optional response](hillside.ts) takes a measured open-grown height and
uphill rise in metres, plus the species' existing branch start, droop and
lift fractions. Raising the first limb, turning shoots upward, narrowing
the reservation and extending the leader are continuous responses, not a
second species catalogue. Zero pressure returns the historical dimensions.
[Habitat 1.10](../../settlement/builders/site/README.md#measured-uphill-crowns)
weights this rise by the installed `crownFit` in [0, 1] and checks extreme
retained dry pockets separately. No emergency tree thinning, pin movement,
new camera-dependent growth or field modification is authorised here.

[Directional growth](shoulder.ts) also accepts a metric dry fan: the
horizontal root offset and clearance, plus the 3×3 half-cell endpoint
gradients. Within a sector, the two incident heights give a plane, not a
bilinear average of unrelated slopes. The local lift vanishes at the root
and at the leader tip; the vertical derivative stays positive. Both
resident tiers read the same fan. [Habitat 1.11](../../settlement/builders/site/README.md#directional-growth-on-dry-slopes)
uses the same pressure to change branching and lift each exposed uphill
tip, including its physical limb. It preserves previous growth where the
dry stencil does not describe the whole cut.
