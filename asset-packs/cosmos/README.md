# Cosmos — procedural astronomical geometry

Cosmos provides procedural celestial bodies and an editable system composition in the Asset Browser. The same bounded, renderer-neutral geometry is built in the gallery worker for isolated body cards and combined layouts.

## Builder families

- **Planets and moons:** terrestrial, ocean, desert, ice, lava, gas/ice giants, dwarf and rogue worlds. Independently control geology, hydrology, atmosphere, clouds, climate, rings and satellites.
- **Asteroids and small bodies:** monoliths, rubble piles, contact binaries, irregular moons, comets, centaurs, dwarf planets, rings and debris fields.
- **Stars:** O/B/A/F/G/K/M and substellar L/T/Y objects; mass, radius, luminosity, temperature, age, metallicity, rotation, spots, flares, prominences and corona.
- **Galaxies:** spiral, barred spiral, elliptical, lenticular, irregular, ring and dwarf morphologies; arms, bar, bulge, halo, dust lanes, nebulae, clusters and inclination.
- **Additional bodies:** nebulae, open/globular clusters, accretion and protoplanetary disks, black holes, pulsars, quasars and supernova remnants.

## Coordinate and physical conventions

The local frame is right-handed: +Y is the north pole, +X the prime meridian and +Z completes the frame. Sphere geometry is unit-radius until scaled by a physical radius in metres. Ring radii are multiples of the primary-body radius. Galaxy distribution coordinates use a caller-selected unit (normally light-years or parsecs) and are not silently converted. Temperatures are kelvin, periods seconds, and stellar mass/radius/luminosity solar units.

Normalized appearance controls never change physical quantities. Cloud coverage does not change atmospheric pressure; ring opacity does not change orbital dynamics. The system composer rebases exact positions in metres before display projection to avoid floating-point precision loss.

## Implemented kernels

- Direction-space multi-octave planetary relief with deterministic integer hashing.
- Indexed displaced sphere surfaces with bounded tessellation.
- Annular ring ribbons with independent radial bands and deterministic microstructure.
- Ellipsoidal asteroid surfaces with multi-scale roughness and crater modulation.
- Stellar photosphere temperature and magnetic activity maps with independently seeded spot fields.
- Seed-addressed galaxy populations supporting spiral, barred-spiral, elliptical, lenticular, irregular, ring and dwarf distributions.
- Bounded orbital and astrophysical relations: Kepler periods, vis-viva velocity, circular speed, Hill and Roche limits, equilibrium temperature, habitable-zone estimates, stellar mass/luminosity, Stefan–Boltzmann scaling and Schwarzschild radius.

The stellar surface map is scalar field data, not a complete radiative-transfer shader. Planetary climate/biome maps are normalized procedural fields, not a coupled climate simulation or geochemical model. Spectral emission, limb darkening, time-evolving spots, corona volumes, flare arcs and prominences still need dedicated material/volume builders. Galaxy point populations are not yet volumetric gas/dust rendering; their morphology-specific distributions are suitable as deterministic inputs for a later volumetric renderer. Nebula filament samples are volume data for a future renderer, not a finished emission/reflection shader or ray-marched volume.

## Open a scene

From **World → Ready-made examples → Cosmos**, choose **Solar System**, **Binary dawn**, **Exoplanet moons**, **Rubble stream**, **Galactic encounter** or **Stellar nursery**. The scene opens in a new Asset Browser tab so an unsaved World draft is not replaced. Each scene has an editable JSON layout and ordinary settings export/import. See the [system settings and typed API](system/README.md) for metre coordinates, body and orbit records, reusable builder controls, and render detail limits. Atlas projection exaggerates scale for legibility; physical projection keeps relative position and radius to a common scale. Neither is a date-specific ephemeris.

For individual bodies, open the [Cosmos gallery](gallery.ts) and inspect:
- [Planets, moons, rings and small bodies](worlds/README.md)
- [Photospheres and star sky](starlight/README.md)
- [Galaxies and nebulae](deep-sky/README.md)

The view is dark and has no terrain. The stellar backdrop does not set the camera's framing or take object picks. It shares no armature, floor, smoke or land collision with other installations.

## Scope and verification

The seven cards are loaded through the existing public Gallery SDK and worker. Their geometric part and material labels describe actual emitted meshes. Camera backgrounds and translucent astronomical visualizations are not solid colliders. These are standalone editable previews, **not** durable World journal instances, planet-surface gameplay, an N-body simulation or a physically measured phone performance claim. No terrain generator was added as a dependency.

The [installed-family test](../../tests/integration/assets/cosmos-gallery.test.ts) builds real defaults. Focused tests cover [worlds](../../tests/unit/assets/cosmos-worlds.test.ts), [starlight](../../tests/unit/assets/cosmos-starlight.test.ts), [deep sky](../../tests/unit/assets/cosmos-deep-sky.test.ts), [system placement](../../tests/unit/assets/cosmos-system.test.ts) and [ready-made links](../../tests/browser/gallery-previews.spec.ts). The underlying [geometry](../../tests/unit/assets/cosmos.test.ts), [winding and normals](../../tests/unit/assets/cosmos-winding.test.ts) and [physical approximations](../../tests/unit/assets/cosmos-physics.test.ts) remain independently tested.
