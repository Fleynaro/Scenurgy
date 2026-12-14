# Native class resolution

[Generation](../README.md) calls the worker-local resolver. [Registry](registry.ts) indexes independent producers by class once per job, then uses seed-stable rendezvous ranking across compatible producers. An explicit provider is a hard pin. Only a rejected assignment or unsupported candidate permits fallback. The resolver does not know city or room layouts, and cannot issue World writes. [Measured asset results](assets.ts) validate native indexed draws, report the effective controls and measure extents in local metres. A failed attempt returns a typed issue with its occurrence ID, not placeholder geometry.

The separate [sky entry](sky.ts) samples Atmosphere at the requested solar hour (0–24), returns the observer-to-sun direction, daylight factor and sRGB horizon, and imports a native Cosmos observer-relative stellar catalogue only at night. Draw this once per outside view, centered on the camera; never use it as a collision, picking or placement target. Tier 0/1/2 uses 2,200/1,250/640 primary systems before native stellar thinning. No illumination is baked into the scene.

Run the focused [resolver tests](../../../tests/unit/vector-resolver.test.ts) for substitution, exact pins, failed geometry and separate day/night behavior. These are asset and admission checks, not evidence for gameplay, physical placement or mobile cost.
