# Parcel and frontage evidence

[Parent module and public entry](../README.md)

Checks a surveyed closed ground footprint, setback and actual access interface while preserving explicit obstacles. Publication and ownership belong to World composition.

**Start here:** [parcel.md](parcel.md). The parent guide links the public contracts and the relevant tests; external callers should use the package’s existing exports.

[Frontage placement](frontage-placement.ts) consumes a frame, actual level approach sweeps,
the admitted parcel/entrance and a finite inset domain. It solves an oriented building pose,
pad, eaves and full-width flush connector. The same provider works for unrelated cardinal
frontages. It returns a scoped refusal, unknown support, cancellation or a work limit instead
of inventing an answer. Readback checks the chosen transform, not the cheapest _new_ transform.
This does not attest to a shell opening, structural load, authorized occupancy, movement or
persistence. [Independent placement checks](../../../tests/integration/settlement/frontage-placement.test.ts)
cover the dry yard, rotated platform, damaged bearing and bounded unknowns.
