# Joinery table provider

[Interior pack](../../README.md) · [Asset SDK](../../../../packages/asset-sdk/README.md) · [Vector World design](../../../../docs/VECTOR_WORLD_GENERATION_PLAN.md) · [Visual references](../../../../docs/images/README.md#4-building-shells-rooms-furniture-and-vertical-circulation)

The table operation owns a local upright construction in metres, with width along X, depth along Z and floor at Y=0. [JoineryTableProvider](provider.ts) accepts validated assigned shape, a scoped feature seed and an exact package pin from the trusted worker registry. It owns no World or worker state between calls. The worker may compute checked geometry before commitment and rebuild the accepted recipe later.

The [parameter schema](parameters.ts) uses these dimension ranges and defaults. Omitted controls receive defaults. Malformed controls have an explicit parameter path.

| Parameter       | Meaning                         |     Min |     Max | Default |
| --------------- | ------------------------------- | ------: | ------: | ------: |
| `width`         | Top extent along X              |  0.85 m |  2.60 m |  1.48 m |
| `depth`         | Top extent along Z              |  0.62 m |  1.20 m |  0.82 m |
| `surfaceHeight` | Finished top above the floor    |  0.68 m |  0.93 m |  0.76 m |
| `topThickness`  | Thickness of the top stock      | 0.028 m | 0.085 m | 0.044 m |
| `stockWidth`    | Square base stock cross-section | 0.052 m | 0.124 m | 0.079 m |

The default structural family is apron and the default treatment is oak oil. The worker reports a resource stop if it cannot build every part at the requested level.

Two original woodworking families use the same tabletop and inspection contracts. The [construction algorithm](stock.ts) positions an apron table's four legs beneath an inset apron frame. Its rails end inside each leg's planar core by 8 mm. A trestle table uses two cross-feet, uprights, upper cleats and a longitudinal stretcher, with 7 mm join overlaps. Half-extents put the required ground contact patch at exactly Y=0. The stock families yield nine and eight pieces respectively. A keyed bevel multiplier in [0.85, 1.15] varies trim without changing hard dimensions, part keys or port poses. Wood treatment selects both the stable material and density family.

The [descriptor](descriptor.ts) attaches a centered `place` port to the actual top face. Its usable patch excludes the rounded edge. `topLoad` supplies a centered static load budget using the actual support spacing, a beam strip across the narrowest top bearing zone, simulated wood stiffness and strength, and the smallest timber joint section. The model checks bending and deflection and reserves an equivalent point force for the strip's self-weight. Floor ports each carry their share of nominal dead weight. The certified geometry probe measures point contact only. Dynamic contact distribution, eccentric load and structural failure belong to separate runtime verification.

Each stock part owns an opaque finish and cut cap slot. Individual conservative box colliders leave the open spaces of the frame intact. The piece graph and densities derive from the same stock and retain the accepted part and support keys. Level 0 uses sampled bevels. Level 1 removes the bevel curvature and preserves the part poses, collider recipe, finish/port bindings and exact outer envelope. The declared geometric error is bounded by the largest bevel radius. Reference counts are 5,292 triangles for apron and 4,704 for trestle. Far counts are 108 and 96 respectively. Geometry work, descriptors and byte estimates scale with the bounded member and segment counts.

Run `npm exec vitest run tests/integration/assets/table.test.ts` for independent tabletop triangle intersections, floor contacts, a finite knee clearance prism against the actual box colliders, seed/budget boundaries and historical chair pin checks. Run `npm run test:browser -- --grep "reviews distinct joinery table"` for fixed-seed four-side and perspective evidence, far representation and the real semantic tabletop pick. The corresponding [Vector World design](../../../../docs/VECTOR_WORLD_GENERATION_PLAN.md) records current review scope.

See the [parent module](../README.md) for the installation and responsibility boundaries.

## Gallery reference

![Joinery table: actual Models capture](gallery-reference.jpg)

Default editable preview rendered in Chromium/SwiftShader (`/models.html?model=interior%2Fjoinery-table`): 5,292 display triangles. This is reference imagery, not a mobile measurement.

## Native Models review

![Joinery table · Kitchen table · native Babylon HD](context.jpg)

**Joinery table · Kitchen table** · 5,292 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
