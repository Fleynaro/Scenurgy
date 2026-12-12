# Optical canopy

[Atmosphere pack](../README.md) · [Daylight field](../sky/README.md) · [Renderer](../../../apps/client/rendering/atmosphere/README.md) · [SDK](../../../packages/asset-sdk/README.md) · [Visual direction](../../../docs/images/README.md)

[CanopyBuilder](index.ts) implements the SDK environment projection. No Babylon imports, timers or callbacks cross the boundary. The application supplies a canonical seed and a level. The result is one bounded transferable screen mesh, one 64 × 64 RGBA8 periodic noise lattice (16,384 bytes, 21,844 with all GPU mips), and the trusted [optical program](radiance.ts). No image, texture or external code is downloaded. The wind field uses two different correlation lengths and horizontal velocities. Noise, sun, moon and stars survive a camera or chunk change; input ranges, units and defaults live in the [shared table](../sky/parameters.ts).

## What the draw represents

The camera-local XY plane covers −1 to 1 metre in both directions, normal +Z. It is not a dome at an arbitrarily large World coordinate. Opposite corners of each grid cell form two CCW triangles with shared edge vertices. Rays are reconstructed using the actual perspective or parallel projection. Y is up. Vertex work computes a curved air column and rotates the star frame. The fragment program evaluates wavelength-dependent Rayleigh and forward-peaked aerosol scattering, the solar disk, a sphere-normal lunar terminator, a rotating 3D star lattice and advected water/ice decks. Noise uses a lattice-preserving integer octave rotation and cubic remapping before filtered sampling. The high layer stretches along the wind. The low layer samples a second rising cap above its base at higher quality. Self-shadow and silver lining are local density estimates, **not** full volume integration.

The sole carrier part `sky` owns slot `radiance` with air substance, the sky-radiance appearance, explicitly ignored optical response and no contact or damage response. No required attachment or support exists. A screen triangle represents a continuously varying mixture of field components, not a reachable moon, a permanent solid cloud or a pickable physical shell. Disk directions come from the field, not from an NPC hit result. Distinct shader features do not imply World entities.

| LOD | Grid    | Vertices | Triangles | Geometry bytes | Noise bands |
| --- | ------- | -------: | --------: | -------------: | ----------: |
| 0   | 32 × 18 |      627 |     1,152 |         21,960 |           6 |
| 1   | 16 × 9  |      170 |       288 |          5,808 |           4 |
| 2   | 8 × 4   |       45 |        64 |          1,464 |           3 |

The grid contracts bound unique CPU position, normal and index backing stores. It owns no texture per cloud, star or tile. The client uploads only positions and indices; visibility of solids is independent of LOD. The plane has zero geometric deviation at every level; the optical interpolation and cloud detail differ. A bad level fails before allocation. Work is bounded by the chosen grid and fixed lattice, not by the extent of the world.

## Evidence and limits

Run `npx vitest run tests/unit/atmosphere*.test.ts` and `npm run test:browser -- atmosphere.spec.ts`. The [SDK checks](../../../tests/unit/atmosphere-projection.test.ts) measure every triangle and byte and probe winding, summed area, slot, ports, negative controls, independent backing stores and a change in the least significant digit of a 128-bit seed. The [Playwright matrix](../../../tests/browser/atmosphere.spec.ts) saves each native image and frame observations. The [camera fixture](../../../tests/browser/atmosphere-review-scene.ts) uses a matte ground ruler rather than a scene-specific sky renderer.

Local Linux Node 22.16.0 diagnostic review, 2026-12-12: 10 fixed 700 × 440 views at each of three levels, in both Vite dev and bundled profiles using Chromium 134 SwiftShader. The host crashes during native Gamepad enumeration; the diagnostic browser suppressed Gamepad access outside the committed tests. Actual WebGL calls contained one sky draw (3,456 / 864 / 192 indices) plus the independent ground, no GL errors, and no pickable sky geometry. The initial study showed cyan clipping and excessively axial cirrus. After compressing molecular highlights, reducing the streak ratio and adding cloud-cap depth, the repeated inspection showed distinct warm horizons, blue daylight, stars, a lunar disk and less detail at low cost. Inputs include an equatorial sunrise, polar-independent moon phase, arbitrary signed camera rebasing, thick mist and all cloud morphologies. The test also refuses an invalid edit without replacing the prior field. These are diagnostics, not a new approved visual baseline or physical smartphone evidence.

**What if?** A high-altitude observer can see decks from above; the same field follows a rotated, signed moving camera with no special map name or generated role. Setting cover to zero leaves the celestial field and lighting active. The SDK accepts replacement projections without changing the World solver. The current projection assumes a tangent plane and horizontal cloud sheets; no precipitation, volumetric weather simulation, precise astronomical ephemeris or local cloud-shadow map is asserted.
