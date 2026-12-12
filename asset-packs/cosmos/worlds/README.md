# Planetary and small-body gallery sources

`worldsGallery` exposes the SDK builders `planet` (58 controls, 13 recipes) and
`small-body` (42 controls, 7 recipes). Both are static, synchronous geometry sources.
They neither own a scene nor require terrain, a renderer or an ephemeris. A scene
composer selects a recipe, spreads its complete values, overrides director choices
and passes the resulting snapshot to `build`. Callers must not mutate presets.
An invalid type, extra key, missing value, off-grid number or excessive count fails
before mesh allocation. All recipes include all controls, including controls that
only have an effect in one mode.

## Coordinates, scale and data ownership

- Right-handed, +Y north. Longitude turns +X toward +Z, then the entire local
  frame tilts about Z. Only the moon plane gets a further relative inclination.
  Comet tails are drawn along local +X. There is no implicit orbital motion.
- One local display metre is the primary reference radius, reported in
  `facts.primaryRadius`. It is **not** the bounding sphere: relief, irregularity,
  rings, moons, boulders, detached fragments and tails can extend beyond it.
  Radii labeled R refer to this unit. SI `radiusM` and bulk density drive spherical
  mass, gravity and escape-speed estimates only. The compositor owns any scale
  compression and placement. Approximate Solar radii, colours and visible features
  distinguish the templates; they are not actual maps, observations or orbital positions.
- A build returns fresh transferable buffers. One welded CCW shell has a single
  vertex per pole and modular longitude; normals are area-weighted from actual
  displaced faces with a radial fallback at creases. Subregions are indexed
  partitions, not separate draws. A pick identifies a material slot and role
  by index range. Display tint is white, pigment is linear vertex RGBA.
- Mesh owners persist across LODs. Sub-resolution features can merge into a
  neighbouring face class; indices are not durable IDs. Stable examples include
  `planet.shelf`, `planet.vortex`, `rings.inner`, `moon.0`, `weather.fronts`,
  `nucleus.neck.matrix`, `fragments.2`, `tail.ion` and `tail.dust`.
  Weather, air and coma are transparent approximations, not solid obstacles.
  These are GalleryBuilder outputs only. No independent World collision provider,
  gameplay physics, sensor opacity integration or required attachment ports are
  claimed here. Physical interfaces belong to a separately installed adapter.

## Model

The shared address-based relief kernel samples unit directions without a UV seam.
Solid planets use 512 equal-area pilot samples to estimate a fixed sea quantile
independent of output LOD. The two sea-level endpoints force all dry or all wet.
Coastal shelves, substrate moisture, ridges, polar extent, snow line and veins
drive distinct regional classes. Sea pixels stay level. Craters use chord distance
to fixed impact sites, independent of the number of sampled vertices. Intersecting
bowls and lips use envelope maxima to bound displacement.

Giant planets use latitude harmonics warped by a direction field and an optional
elliptical vortex in a local tangent frame. Air and cloud shells have independent
pigments and density. The annular kernel emits two equatorial ribbons; the physical
gap is empty geometry and can be seen through even when the star background changes.
The six optional satellites have progressively larger orbital clearances, per-ID
seeds, and independent scar fields. The first eight templates are Earth, Mercury,
Venus, Mars, Jupiter, Saturn, Uranus and Neptune; no geometry branches on a name.

Small bodies use a superellipsoid, a polar taper producing a ridge, or a union
of two offset lobes sampled as one star-shaped radial envelope. Surface strata,
metal content, impacts, boulders and detached fragments are independent. Each
population has one batched draw, one address per fragment. Dust and plasma use
separate crossed translucent sheets: dust bends quadratically while the ion
component stays straight. These are static artistic effects, not volumetric
scattering, particle integration or a collision-free dynamical swarm.

## Local verification

Run from the workspace with its installed dependencies:

```sh
node_modules/.bin/vitest run --minWorkers=1 --maxWorkers=1 tests/unit/assets/cosmos-worlds.test.ts
node_modules/.bin/eslint asset-packs/cosmos/worlds tests/unit/assets/cosmos-worlds.test.ts
```

29 focused tests cover all 20 recipes at all three LODs, repeated buffer hashes,
actual per-triangle winding, normalized normals, semantic partitions, invalid input,
slider extremes, independent scale, sea coverage, a tilted ring gap, moon identity,
closed contact topology and independent tail curvature. The private worktree used
local aliases for the parent package export and SDK under integration.

Measured high-water marks across the presets plus the all-numeric-max recipe.
Bytes count XYZ, normals, linear RGBA and indices, not temporary CPU allocations.
Each LOD directly samples its own tessellation and allocates only that level.

| Family | LOD | Triangles | Vertices | Bytes |
| --- | --- | ---: | ---: | ---: |
| Planet | near | 158,592 | 79,743 | 4,141,272 |
| Planet | mid | 10,608 | 5,450 | 281,648 |
| Planet | far | 3,736 | 1,961 | 100,856 |
| Small body | near | 67,944 | 34,718 | 1,796,384 |
| Small body | mid | 12,192 | 6,490 | 332,752 |
| Small body | far | 4,128 | 2,372 | 119,648 |

An independent CPU perspective rasterization of the returned triangles, vertex
normals, pigments and alpha was inspected for every preset at near/mid/far plus
a second near angle. Front review: azimuth 0.73 rad from +X, elevation 0.31 rad.
The inspection caught overly stretched Earth fronts and an edge-on ring view;
the default shear, storm placement and ring orientation were adjusted. At far
LOD, coastlines and narrow bands visibly soften: this is for distant bodies, not
a close-up substitute. This does not establish Babylon/GPU parity, browser frame
rates, or smartphone performance.
