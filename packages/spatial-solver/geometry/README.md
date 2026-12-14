# Coordinate and coverage queries

[Spatial solver](../README.md) · [Public entry](../index.ts) · [Canonical operands](../../contracts/spatial/shape.ts) · [Independent oracles](../../../tests/property/spatial-solver.test.ts)

[Relations](relations.ts) dispatches by dimension and declared geometry. The caller binds the frame, meaning and coordinate unit. Use XZ pairs on a horizontal plane and XYZ triples with positive Y up. A projected envelope describes exactly the admitted footprint or the conservative space being reserved. It cannot certify the actual silhouette of an arbitrary mesh.

| Query                           | Operand and boundary semantics                                                                                                                                                                                                                               |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `distance`, `near`, `clearance` | Minimum closed-set separation in Euclidean or Manhattan distance, expressed in metres or cells. Compare the returned measurement with an inclusive maximum or minimum in that unit. Numerical roundoff defaults to zero and must be justified by the caller. |
| `inside`                        | Every point lies inside or on the container. Supported containers are simple filled XZ regions, planar rectangles and positive XYZ boxes.                                                                                                                    |
| `overlaps`                      | Positive common area or volume. A point or path has no interior area. Check zero distance for contact.                                                                                                                                                       |
| `above`, `below`                | Directed gap between the lowest point of the upper object and the highest point of the lower object in metres. There is no implied horizontal contact.                                                                                                       |
| `faces`                         | Angle between two nonzero XZ directions within an explicit inclusive tolerance in radians, from zero to π.                                                                                                                                                   |
| `connected`                     | Reachability over the supplied graph, respecting directed edges. Physical movement needs compatible ports and an independent traversal witness.                                                                                                              |
| `coverage`                      | Complete minimum, maximum, cell count, channel and sample unit over a point or rectangular field footprint.                                                                                                                                                  |

## Continuous shapes

[Planar predicates](planar.ts) reuse the admission layer's [exact binary coordinates](../../contracts/spatial/polygon.ts). A path is a sequence of straight segments. A region is a simple filled ring with implicit closure in either winding. The gateway must already have checked simplicity. Closed edge intersections become rational cut parameters. Classifying each intervening open interval resolves concave notches and tangencies. For coincident edges, orientation and winding say which side contains area. The same test distinguishes an adjacent rectangle from an identical one. This argument requires a hole-free container.

For separated curves, check segment endpoints and their projections. In the Manhattan metric a minimizing projection matches the coordinate on the segment's dominant axis, or an endpoint when that coordinate lies outside. An interior Euclidean projection uses the perpendicular determinant divided by the segment length. Topological predicates use exact binary inputs. Numeric distances and angles are binary64 measurements. Unsupported numerical range fails explicitly.

Axis-aligned box comparisons take constant work. For boundaries with M and N vertices, distance takes O(MN) pair work. Containment requires up to O(MN²) edge tests when many intervals cross the boundary. Area comparison tests both directions. Each continuous boundary query caps charged vertex, pair and classification probes at 65,536 before allocating or descending into another pass. Scratch holds both boundaries and at most one edge's cuts. A smaller attempt-wide [budget](../search/budget.ts) may stop work sooner. No polygon holes, general 3-D meshes, ordered path matching or implicit cross-frame projection are supported.

[Triangle/clearance incidence](clearance-box.ts) tests one actual mesh triangle
against a positive, axis-aligned, same-frame box. After three broad-axis tests,
the face normal and edge/axis cross products distinguish oblique misses from
actual crossings or tangencies. No render, solver search or indexed asset is
required. Caller owns dimensional bounds, numerical skin and evidence coverage.
The [independent clipping oracle](../../../tests/property/clearance-box.test.ts)
checks translated/winding-flipped, signed and degenerate cases.

## Discrete observations

[Grid measurements](grid.ts) use row-major addresses in a local rectangle of up to 65,535 cells. This keeps the largest distance below the reserved 16-bit sentinel. A nonempty source set seeds opposite sweeps. Each target cell measures its exact minimum Manhattan distance to that set without obstacles. `cellCoverage` returns the nearest distance as `value` and farthest as `max`. A zero maximum means complete coverage, including every overhang. Four-neighbour components use a separate flood fill on the actual known openness mask. Neither computation proves a graded walkable route. Both take linear time and space in the local window. Directed graph reachability takes linear work and space in the admitted nodes and edges.

[Field projection](field.ts) accepts XZ points and actual rectangular support. For admitted XYZ points and volumes, `fieldFootprint` explicitly projects onto XZ. A slanted or concave region cannot be replaced with its bounding rectangle. The [sparse scanner](../../contracts/spatial/field-read.ts) owns decimal cell faces and samples only cells with positive area overlap. An omitted sample stays unknown. No dense grid is allocated for sparse observations. The [field integration test](../../../tests/integration/generation/spatial-field.test.ts) exercises the same evidence as a hard condition and a soft preference.
