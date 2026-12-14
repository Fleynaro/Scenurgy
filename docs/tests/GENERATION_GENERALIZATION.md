# Generalization checks for vector generation

[Design](../VECTOR_WORLD_GENERATION_PLAN.md) · [Verification](../TESTING_PLAN.md) · [Actual browser path](../../apps/client/generation/README.md)

Examples are development inputs, not a preset recognition vocabulary. A
special case on source ID, name, shape, coordinate, seed, exact counts or
request data fingerprint can pass all examples yet fail new valid worlds.
State the invariant and tolerances first, reserve independent examples,
and then vary the data without changing the production path.

| Independent challenge | Observable |
| --- | --- |
| Seed-only, distant area first | Actual roads and buildings appear on two signed pages without ever generating the origin; reverse the demand and compare meshes. |
| Concave district, one rotated object pin, area quota split over page boundaries | Geometry/identity of the exact pin, unique owner and actual total quota; absence of building support in the notch. |
| Narrow crooked river, short crossing and two settlements in distinct eras | True route on both banks linked by a supported bridge, consistent headings and widths at joins; a tangent stroke never invents a crossing. |
| Lopsided metropolis | Ground-footprint union in a fixed dense core, varied skyline, lower predominately residential fringe, real kerb and entrance continuity, no duplicate native ownership. |
| Deep signed cliff and natural cave | Actual uncovered entrance, descending passage and intact roof; neighbors share real surface positions/normals. |
| Sparse multi-floor interior with hard endpoint and one required item | Clear route through actual doors and stairs, item contact on suitable support, floor identity; incompatible floor/position is refused. |
| Two overlapping equal-priority hard context polygons | Disjoint fields combine; contradictory same-field values produce a source-attributed conflict; containment or explicit priority, and exact child zero, resolve where supported. |
| Provider replacement and context mix | Alternate compatible builder without changed planning; actual controls/finish, veto exact pins; job failure is not compatibility evidence. |
| Rotate, reorder and reload | Same logical owner and stable output for equivalent inputs; no partial publication after timeout or stale result. |
| Malformed or expensive map | Crossed rings, unavailable class and exhausted budget fail distinctly; last valid frame is retained. |

Executable evidence includes the [fixed distant city](../../tests/integration/vector/remote-discovery.test.ts),
[metropolis footprint and representation gate](../../tests/integration/vector/metropolis.test.ts),
[context](../../tests/integration/vector/context.test.ts),
[native urban joins](../../tests/unit/vector-urban.test.ts),
[terrain witness](../../tests/integration/vector-terrain.test.ts), and
[interior checks](../../tests/integration/vector-interiors.test.ts). Check test
assertions for actual scope. Reuse a discovered failure as a regression and
add a fresh holdout after correcting it, rather than counting prior development
inputs as independent proof.
