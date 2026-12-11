# Spatial measurements and placement search

[Engine packages](../README.md) · [Public exports](index.ts) · [Spatial layout contract](../../docs/SPATIAL_LAYOUT_PLAN.md) · [Goal-driven resolution](../../docs/GOAL_DRIVEN_GENERATION_PLAN.md)

This CPU workspace takes admitted, bounded geometry in one coordinate frame. Its only dependency is [contracts](../contracts/spatial/README.md). It owns two jobs.

- [Geometry](geometry/README.md) measures geometric relations on points, paths, regions, envelopes, volumes, graphs and surveyed cells. Distances state the metric and unit. A change of representation selects a measurement algorithm.
- [Search](search/README.md) propagates difference constraints, finds minimum-cost cardinal routes and tries a bounded sequence of reversible placement candidates. Specialists supply ordering, observations and physical checks.

The [semantic evaluator](../solver/evaluation/spatial-field.ts) binds field constraints to actual typed operands. The [site specialist](../../asset-packs/settlement/site/README.md) supplies support media, orientation, grade and valid route edges. The [floor specialist](../../asset-packs/interior/layout/README.md) supplies usable station slots and functional ports. No entity names, content catalogs, director grammar, World state or renderer handles enter this package. A compatible provider contributes new measurements and candidates through its existing installation. It needs no branch here.

## Using the same predicate

```ts
import {
  cellCoverage,
  cellDistances,
  distance,
  near,
  SpatialBudget,
} from "@scenurgy/spatial-solver";

const work = new SpatialBudget(1000);
const gap = distance(
  { kind: "point", position: [-1, 2], frame: "pad" },
  {
    kind: "path",
    vertices: [
      [0, 0],
      [0, 3],
    ],
    frame: "pad",
  },
  { metric: "euclidean", unit: "m" },
  work,
);
const alongEdge = near(gap, 1);

const field = cellDistances({ width: 4, height: 3 }, [0, 4, 8], work);
const reach = cellCoverage(field, [5, 6], work);
const onBoundary = near(reach, 1);
const whollyContained = reach.max === 0;
```

Both proximity checks succeed inclusively at one unit. The second footprint is one and two cells from the source, so containment fails. Zero minimum clearance imposes no distance restriction. Check positive overlap separately when solids cannot interpenetrate. Canonical lengths are metres. A surveyed station distance uses the declared cell pitch and remains in cell units until explicitly converted. Conversion of an L1 norm to metres never turns it into Euclidean distance.

Inputs inherit their specialist job's frame. Continuous queries also accept explicit frame identities and reject different or one-sided tags. Perform any authorized rigid transform or projection before comparing coordinates. The public gateway owns wire validation, polygon simplicity, vocabulary, authority and normalization. Do not pass an arbitrary JSON object as a trusted shape.

## Work, evidence and limitations

Run these synchronous helpers on the existing worker side. Each call owns temporary arrays. Callers own the lifetime of returned distance maps and proposals. There is no global cache, worker pool or background task. Share a `SpatialBudget` with expensive callbacks. Search reports attempts and backtracks for the caller's existing telemetry. Unsupported geometry and allocation limits throw classified contract faults. Malformed trusted arguments throw range errors. Missing field coverage, failed samples and interrupted work cannot establish an impossibility.

Placement proposes one geometric witness for the current bindings. A rejected leaf can trigger further sampling. The [site checker](../../asset-packs/settlement/site/verify.ts) and [floor checker](../../asset-packs/interior/layout/verification.ts) still reconstruct dimensions, contacts, transforms, clearances and route evidence independently. Publication and cold readback retain the original recipe and identity contracts.

### What if?

A renamed member using an asymmetric station and a projected stock footprint near a named patch exercise the same depth-first traversal and distance comparisons. A concave lot with all four stock corners inside can still reject a wall crossing its notch. A single closed grid strip can separate two close points. Neither obstacle is waived after search exhaustion. The [reference tests](../../tests/property/spatial-solver.test.ts) also cover signed coordinates, reversed winding, a one-ULP notch, 128 continuous variants, 144 dense windows, 120 obstacle patterns, cancellation and rollback. The production suites test independent providers, physical evidence, pins and recovery.

Run from the repository root.

```sh
npm exec vitest run tests/property/spatial-solver.test.ts tests/integration/generation/spatial-field.test.ts
npm exec vitest run tests/integration/settlement/site-spatial.test.ts tests/integration/assets/floor-placement.test.ts
npm exec vitest run tests/integration/generation/site-variants.test.ts tests/integration/generation/furnishing-extension.test.ts
```
