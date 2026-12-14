# Integration tests

[Tests](../README.md)

- [Vector world generation](vector/README.md): actual providers, admitted requirements, signed pages, native meshes and public entry dependency isolation.
- [Asset packs and runtime](assets/README.md): independent geometry, materials, registry, stock and asset-view checks.
- [Terrain, hydrology and vegetation](nature/README.md): native terrain and water surfaces, tree grammar and stock.
- [Optical reference](perception/README.md): bounded, ordered static surface queries, aperture and unknown coverage.
- [Native physics queries](physics/README.md): shared Havok construction and query fixtures.
- [Telemetry and deterministic replay](telemetry/README.md): OTLP trace boundaries and independent echo-evidence oracles.
- [World state and checkpoints](world/README.md): generic transaction authority, read queries and retained checkpoints.

The builder and rendering cases compare transferred geometry and measured
contacts rather than treating declarations as a physical result. Desktop
software rendering is not real-device performance evidence.
