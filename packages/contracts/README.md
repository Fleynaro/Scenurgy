# Shared contracts

[Packages](../README.md) · [Vector World input](../../asset-packs/generation/README.md)

The [public entry](index.ts) contains pure data contracts for assets, tools, workers
and the World journal. It has no renderer or generator dependency.

- [Values](values/README.md): bounded canonical JSON and stable hashes, exact IDs,
  decimal unit conversion and deterministic seed derivation.
- [Strict JSON](values/wire.ts): validates the input grammar and detects duplicate
  member names (including escaped equivalents) before native parsing.
- [Pinned asset catalog](catalogue/README.md): checks trusted manifest bytes and
  dependencies, exact provider identity, types and static read metadata. A catalog
  does not load executable modules or assert that geometry fits a placement.
- [Spatial values](spatial/README.md): frame-aware vector and topology types,
  planar bounds, independent exact polygon validation and signed surface addresses.

The core checks are in [contracts tests](../../tests/unit/contracts.test.ts),
[strict JSON tests](../../tests/unit/wire.test.ts) and
[manifest tests](../../tests/unit/manifest.test.ts). The world editor owns its
versioned map-specific schema separately in the
[Vector World pack](../../asset-packs/generation/README.md).
