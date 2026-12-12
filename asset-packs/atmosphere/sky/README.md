# Daylight field

[Atmosphere pack](../README.md) · [SDK environment contract](../../../packages/asset-sdk/environment.ts) · [Material projection policy](../../../docs/MATERIALS_PLAN.md)

[SkyBuilder](index.ts) implements the nonphysical capability `atmosphere:Daylight` v1. It is stateless and requires no constructor resources. Its [parameter table](parameters.ts) specifies each control, inclusive minimum, maximum and default; unknown keys, out-of-range or nonfinite values throw before projection. Zero day duration pauses time. The clock has no wall-time, scene name, terrain tile, worker, or random draw dependency.

[Orbit](orbit.ts) uses +X east, +Y up and −Z north at zero bearing. An hour angle in the equatorial plane rotates into the observer's latitude and horizontal frame. The moon follows an independently selected synodic angle along a great circle, preserving the dot product even at a pole. One cycle repeats the same declination and phase: this is a selectable season, not a calendar ephemeris. The star axis follows the same geographic orientation.

[Transport](transport.ts) computes slant column length in a spherical shell, then attenuates the solar beam by wavelength using Beer–Lambert transmission. The hemispheric fill, warm twilight and blue night floor are display approximations; cloud coverage attenuates **mean**, not local, direct illumination. Fog extinction is defined by the two-percent contrast range in metres. Outputs are linear RGB. There is no radiative feedback from committed surfaces, precipitation or simulation of weather events.

This field is constant work and space per sample, with no resources to dispose or physical surfaces, geometry, LOD, ports, contact, occlusion or fracture declarations. Solar and lunar direction are potential light directions, never NPC recognition facts. A renderer owns the visual projection and its resources independently.

**What if?** A polar midnight sun and a hazy equatorial dawn both follow the same projection, without day/night branches keyed by local hour. A negative visibility is invalid rather than a request to switch fog off. The [500-configuration numerical matrix](../../../tests/unit/atmosphere.test.ts) also changes bearing, phase, season and geography; run `npx vitest run tests/unit/atmosphere.test.ts`. This projection does not expand semantic goals or close GD01–GD06 for physical generation.

Storm cover dims the shared fog and sky horizon using the same area loading as the direct-light estimate. This is an irradiance change, not a change to the authored contrast distance. [Transport tests](../../../tests/unit/atmosphere.test.ts) sweep six solar times, three aerosol settings and five cover values. The [canopy sight lines](../canopy/README.md) test direct astronomical occlusion separately.
