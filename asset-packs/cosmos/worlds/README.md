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
  by index range. Display tint is white. Close surfaces use the maps below;
  lower levels and secondary bodies use linear vertex RGBA.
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

## Close inspection

Source texture quality is separate from sphere tessellation. The standard
1024 × 512 sRGB8 map resolves the primary surface. If enabled, weather gets its
own standard 512 × 256 RGBA8 layer with advected fronts and an independent optical mask.
No vertex colour is emitted on a mapped draw: multiplying the same sample twice
would darken the ground and square the alpha of cloud fringes. Both maps are
generated from the same seeded fields that drive the mesh. They are not image
files, assets downloaded at runtime, or post-processing filters.

The UV chart starts **after** geometry, normals and triangle ranges are final.
Copy one position/normal pair at each row's longitude seam, use one copy of
each pole per fan sector, and remap existing triangle indices without reordering
them. North is V=0, U repeats, V clamps. Texels sample interval centres, including
either side of the meridian. Sampling the field in body-local coordinates makes
the texture rotate with the object. Mid/far allocate neither texels nor UVs.

`field.ts` specializes the scalar relief kernel for a scanline, remembering only
one lattice cell per octave. It shares exactly the same corner hash and sample
coordinates as the scalar implementation. Latitude buckets prune crater sites
using the largest possible chord reach, not a visual threshold. These caches
are private to each build and require no mutable state between frames.

## Local verification

Run from the workspace with its installed dependencies:

```sh
node_modules/.bin/vitest run --minWorkers=1 --maxWorkers=1 tests/unit/assets/cosmos-worlds.test.ts
node_modules/.bin/eslint asset-packs/cosmos/worlds tests/unit/assets/cosmos-worlds.test.ts
```

The geometry suite covers all 20 recipes at all three LODs, repeated buffer hashes,
actual per-triangle winding, normalized normals, semantic partitions, invalid input,
slider extremes, independent scale, sea coverage, a tilted ring gap, moon identity,
closed contact topology, independent tail curvature, transparent cloud coverage,
UV bounds and seam continuity. A pure-ocean analytical probe checks atlas texel
centres against the scalar kernel at both poles and both sides of the seam.
The [inspection integration suite](../../../tests/integration/assets/cosmos-inspection.test.ts)
also exercises the installed cards, all four atlas tiers at near LOD and the
unmapped lower LODs. It checks real texel buffers, unchanged geometry and
validating, lossless migration of the other values in old settings files.
The combined run with the 12 space system tests passed in a private worktree
using local aliases for the SDK and package exports under integration.

Measured high-water marks across the presets plus the all-numeric-max recipe.
Bytes include XYZ, normals, indices and vertex RGBA or the UV + RGBA8 map;
they exclude temporary worker allocations and GPU mipmaps.
Each LOD directly samples its own tessellation and allocates only that level.

| Family | LOD | Triangles | Vertices | Bytes |
| --- | --- | ---: | ---: | ---: |
| Planet | near | 93,488 | 47,945 | 4,898,904 |
| Planet | mid | 10,608 | 5,450 | 281,648 |
| Planet | far | 3,736 | 1,961 | 100,856 |
| Small body | near | 67,944 | 35,155 | 3,785,008 |
| Small body | mid | 12,192 | 6,490 | 332,752 |
| Small body | far | 4,128 | 2,372 | 119,648 |

A same-camera 960 px CPU perspective comparison (azimuth 0.73 rad from +X,
elevation 0.31 rad) used the default Earth, Mars, Jupiter, Saturn, lunar and rocky
asteroid recipes, without screen-space sharpening. Earth dropped from 118,944
to 53,840 triangles while its complete transfer increased from 3,092,784 to
3,850,416 bytes. Mid and far stayed at 7,696 and 2,680 triangles respectively.
There is a CPU cost: on an AMD EPYC 9V74 Linux worker, Node 22.16, the median
of three warm, bundled, single-threaded Earth builds was 551 ms instead of
133 ms. These are build times, not frame times. High resolution is intended for
the inspected body. Neither this desktop comparison nor the byte limits prove
mobile performance or GPU parity.

## Limb and weather coverage

The existing atmosphere mesh opts into the SDK's view-dependent optical shell.
`airTint` remains its linear pigment, `atmosphere` controls tangent density and
`airHeight` controls clearance above the weather layer. Relative thickness
includes the terrain and cloud clearance, so a change of display scale does
not change the optical profile. The spherical approximation uses local normals
on oblate bodies. It deliberately does not simulate gas composition or projected
eclipse shadows. If the density is zero, no atmosphere draw is built. Clouds
remain independently controlled. Their front-side-only raster coverage stops
far-side normals from catching the sun through the night limb. Neither setting
changes weather alpha texels or body topology.

The default Earth still uses 53,840 / 7,696 / 2,680 triangles at near / mid /
far. Only scalar presentation metadata changed. The CPU card check at azimuth
0.73 rad gives a bright sun-facing arc, low central coverage and no reverse-face
glow. The tests separately inspect a cloudless model, an airless model and a
thicker column. Inspection images are visual evidence only, not ground-truth
astronomical photographs.

## Gallery reference

![Earth-like planet: actual Models capture](gallery-reference.jpg)

Default editable preview rendered in Chromium/SwiftShader (`/models.html?model=cosmos%2Fplanet`): 53,840 display triangles. This is reference imagery, not a mobile measurement.

## Near inspection maps

Use the **Eco**, **Standard**, **HD** or **Ultra HD** quality control above
the Models viewport. There is no separate source-resolution checkbox.
[The standalone preview adapter](inspection.ts) evaluates the seeded field
at each new texel, not an enlarged or sharpened copy of the previous image.
This changes near textures only, without changing the sphere, semantic
regions, material bindings or any recipe values. The geometry LOD control
stays independent: Mid and Far use vertex colour and allocate neither charts
nor maps. The space-system composer never inherits the preview selection.
Settings from the earlier **Close-up maps** version preserve every authored
field and retire the checkbox; the active toolbar sets the inspection quality.

| Quality | Primary | Weather, when present | Source RGBA8 bytes with weather |
| --- | --- | --- | ---: |
| Eco | 512 × 256 | 256 × 128 | 655,360 |
| Standard | 1024 × 512 | 512 × 256 | 2,621,440 |
| HD | 2048 × 1024 | 1024 × 512 | 10,485,760 |
| Ultra HD | 4096 × 2048 | 1024 × 512 | 35,651,584 |

Ultra HD requires a renderer that supports 4096-pixel textures. Weather keeps
the HD chart even at Ultra: diffuse clouds do not need a ground-quality grid.
The byte counts are exact source arrays, not geometry, GPU mips, temporary
allocations or a mobile performance measurement. On solid worlds the higher
tiers reveal finer drainage, basins, mineral deposits, snow and shoals;
asteroids gain fine mineral grains on their exposed faces. The albedo contains
intrinsic pigment only, not highlights, directional lighting or shadow masks.

**Earlier fixed-camera inspection** · 1280 × 720 Chromium / SwiftShader.
This compares the same cloudless Earth, seed 156, with 1K and 2K source maps
while holding the old viewer's HD renderer constant. It does not show a 4K
map. Open the images at their original size.

| Standard source (1K) | HD source (2K) |
| --- | --- |
| [![Default source, cloudless](../previews/hd/planet-surface-false.png)](../previews/hd/planet-surface-false.png) | [![Resampled source, cloudless](../previews/hd/planet-surface-true.png)](../previews/hd/planet-surface-true.png) |

Use [close.json](../previews/hd/close.json) instead of the main plan in the
[reproduction command](../previews/hd/README.md#repeat) to repeat the camera
with the current shared quality control. With defaults, the earlier measured
payload changed from 3,850,416 to 11,714,736 B and still used 53,840
triangles and four calls including the sky.

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Planets and moons · Earth · 2K source**

![Planets and moons, Earth · 2K source, rendered in the asset inspector](../previews/hd/planet.jpg)

**Asteroids and comets · Rocky asteroid · earlier 2K source**

![Asteroids and comets, Rocky asteroid · 2K source, rendered in the asset inspector](../previews/hd/small-body.jpg)
