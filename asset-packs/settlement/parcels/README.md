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

## All permitted frontage alternatives

Use `enumerateFrontagePlacements(grid, request, options?)` through `@scenurgy/settlement-pack` when a caller must compare physical choices. Instead of returning the first fit, it scans the same distinct positive inset values in ascending millimetres, measures the shared approach once and checks each candidate's pad and connector. It returns `{ placements, complete, outcome }`. Independent alternatives can satisfy different upstream requirements; only the logical solver evaluates semantic fields, hard requirements and preferences. The builder knows nothing about those policies, entity labels or preset names.

- `complete: true` means every permitted value was either physically witnessed here or excluded by an exact bound. Empty is meaningful only for this profile, frame, pins and finite domain. It is never a statement about every possible parcel.
- `complete: false` preserves any fully measured alternatives when terrain support is unknown or the single trial/cell budget expires. Never treat a missing value as a failed rule or a best-known candidate as a proved optimum. Invalid inputs or a missing pin cannot certify any alternative. Cancellation discards the entire list, including a prefix measured before cancellation.
- The hard limits remain 256 input rows, 256 stations and 1,048,576 cell visits; the configurable trial/cell caps can only reduce work. Deduplication and sorting cost O(D log D) for D authorized input values, local support work scales with visited cells, and at most D fixed-size poses are retained. One optional `settlement.placement.frontage.enumerate` observation reports total trials, cell visits and retained placements, never raw coordinates. No caching, approvals or publication occur here.

`planFrontagePlacement` still stops at the first physically witnessed inset, and `verifyFrontagePlacement` measures exactly the previously chosen inset. [Geometry and bounded-enumeration regressions](../../../tests/integration/settlement/frontage-placement.test.ts) pin historical output bytes and check an unrelated rotated frontage, late cancellation and incomplete sets using real terrain cell probes. Run `npm exec vitest run tests/integration/settlement/frontage-placement.test.ts`.
