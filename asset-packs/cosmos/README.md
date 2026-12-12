# Cosmos — procedural astronomical geometry

This package establishes the parameter and deterministic geometry foundation for an astronomical asset family. The kernels are renderer-neutral so Babylon.js gallery adapters and worker-local Asset SDK providers can share the same algorithms.

## Builder families

- **Planets and moons:** terrestrial, ocean, desert, ice, lava, gas/ice giants, dwarf and rogue worlds. Independently control geology, hydrology, atmosphere, clouds, climate, rings and satellites.
- **Asteroids and small bodies:** monoliths, rubble piles, contact binaries, irregular moons, comets, centaurs, dwarf planets, rings and debris fields.
- **Stars:** O/B/A/F/G/K/M and substellar L/T/Y objects; mass, radius, luminosity, temperature, age, metallicity, rotation, spots, flares, prominences and corona.
- **Galaxies:** spiral, barred spiral, elliptical, lenticular, irregular, ring and dwarf morphologies; arms, bar, bulge, halo, dust lanes, nebulae, clusters and inclination.
- **Additional bodies:** nebulae, open/globular clusters, accretion and protoplanetary disks, black holes, pulsars, quasars and supernova remnants.

## Coordinate and physical conventions

The local frame is right-handed: +Y is the north pole, +X the prime meridian and +Z completes the frame. Sphere geometry is unit-radius until scaled by a physical radius in metres. Ring radii are multiples of the primary-body radius. Galaxy distribution coordinates use a caller-selected unit (normally light-years or parsecs) and are not silently converted. Temperatures are kelvin, periods seconds, and stellar mass/radius/luminosity solar units.

Normalized appearance controls never change physical quantities. Cloud coverage does not change atmospheric pressure; ring opacity does not change orbital dynamics. A future system composer must keep astronomical distances separate from render-space scale to avoid floating-point precision loss.

## Implemented kernels

- Direction-space multi-octave planetary relief with deterministic integer hashing.
- Indexed displaced sphere surfaces with bounded tessellation.
- Annular ring ribbons with independent radial bands and deterministic microstructure.
- Ellipsoidal asteroid surfaces with multi-scale roughness and crater modulation.
- Stellar photosphere temperature and magnetic activity maps with independently seeded spot fields.
- Seed-addressed galaxy populations supporting spiral, barred-spiral, elliptical, lenticular, irregular, ring and dwarf distributions.
- Bounded orbital and astrophysical relations: Kepler periods, vis-viva velocity, circular speed, Hill and Roche limits, equilibrium temperature, habitable-zone estimates, stellar mass/luminosity, Stefan–Boltzmann scaling and Schwarzschild radius.

The stellar surface map is scalar field data, not a complete radiative-transfer shader. Planetary climate/biome maps are normalized procedural fields, not a coupled climate simulation or geochemical model. Spectral emission, limb darkening, time-evolving spots, corona volumes, flare arcs and prominences still need dedicated material/volume builders. Galaxy point populations are not yet volumetric gas/dust rendering; their morphology-specific distributions are suitable as deterministic inputs for a later volumetric renderer. Nebula filament samples are volume data for a future renderer, not a finished emission/reflection shader or ray-marched volume.

## Explicit integration status

This is a geometry/parameter foundation, **not yet a registered production Asset SDK provider pack**. The runtime manifest, provider lifecycle, semantic surface-slot annotations, collision/optical contracts, true three-level LOD adapters, editor galleries, visual references and worker fixture matrix remain to be implemented. Do not treat these kernels as satisfying the full pack definition of done.

## Tests

The focused unit suites are [geometry](../../tests/unit/assets/cosmos.test.ts), [winding and normals](../../tests/unit/assets/cosmos-winding.test.ts) and [physical approximations](../../tests/unit/assets/cosmos-physics.test.ts). The workspace commands are `npm run typecheck` and `npx vitest run tests/unit/assets/cosmos`.

## Verification status

No local typecheck, lint, tests or rendered-image review were run: this execution environment could access GitHub's repository API but could not clone the repository. Run the workspace checks before integrating this package into generation.
