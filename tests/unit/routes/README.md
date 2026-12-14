# Routes unit tests

[Unit tests](../README.md) · [Routes core](../../../asset-packs/routes/core/README.md)

The tests check shared metric frames and physically compatible endpoints independently of the gallery presentation. Run `npm exec vitest run tests/unit/routes`.

[Pre-seal comparison](roadway-projection.test.ts) checks packed render and
contact bytes, optical ranges, port transforms and pre-extraction recipe
signatures on independently rotated, graded and decked requests at all
three detail levels. Refusal and cancellation grant no geometry.
