# Two-storey hall: deck and stairwell

[Settlement pack](../README.md) · [Public API](index.ts) · [Stage 1 building contract](../../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md)

This is a pinned T08 construction, not an arbitrary building grammar. The hall has two levels around a real stair opening, a west doorway, an enclosed storage bay, repeated unglazed windows and a pitched roof. The shell does **not** supply the stair or prove a walking route. A scene that promises ascent must add the stair and independently check the approaches, headroom, support and connection to the upper deck.

## Placement

`buildHallShell({frame, westMm, centerZmm, floorMm})` takes the finished centre of the outside west threshold. The emitted coordinates are frame-space metres, with +X going inside, +Y up. Each origin coordinate must be an integer multiple of 125 mm within ±65,536,000 mm; the recipe then remains exactly representable in Float32. Unsupported placements raise a requirement error instead of translating the stair join to the nearest grid line.

| Measured feature                     | Local dimensions in metres                                                     |
| ------------------------------------ | ------------------------------------------------------------------------------ |
| Lower floor                          | X 0…16, Z −7…7, top Y 0; bottom Y −0.25                                        |
| Clear west door                      | width 1.5 around Z 0, height 2.25                                              |
| Upper deck                           | X 0.25…15.75, Z −6.75…6.75, Y 2.75…3                                           |
| Actual cut through deck              | X 2…8.9375, Z −4.5…−2.5; the upper landing meets X 8.9375                      |
| Storage                              | Ground-level northeast bay, width 1.25 and height 2.25 clear at its south door |
| Whole solid envelope, including roof | X −0.5…16.5, Z −7.5…7.5, Y −0.25…8.875                                         |

Four rectangular deck plates meet **around** the opening. The stair does not intersect a hidden floor. Timber guards border its north, south and west edges, leaving the east end open. The shell protects the shaft up to 1.8 m above the upper level and the full door section from the west overhang to 1 m inside. Ground outside the threshold, approaches to individual storage points, stair guards on the flight, furnishings, egress, fracture, optical queries, native registration and additional LODs are separate concerns.

## Mesh and verification

The immutable [profile](profile.ts) is plain data suitable for catalog fingerprinting. The [builder](builder.ts) extrudes convex sections, using welded vertices for static contact and split flat normals for display. The physical and render buffers are independent fresh allocations. Keep individual solids, or bake them as indexed triangles; a single convex hull would seal the hall. SDK surface ranges bind `stone`, `plaster`, `timber` and `slate`. Consecutive solids can share a material; consumers can batch by slot without changing triangle provenance.

The geometry contains 154 construction solids, 1,840 triangles in each stream, 3,684 visible vertices and 1,228 welded collision vertices. The five typed arrays total 125,232 bytes, excluding metadata. Construction and verification are bounded by the installed edition, not the world size. The optional observation factory sends one OpenTelemetry operation per build or verification, with aggregate counts or measured dimensions. Exporter failure leaves the result unchanged.

`verifyHallShell(request, candidate)` [reads](verify.ts) both streams before accepting the local shell. The [shared validator](../geometry/prism-stream.ts) checks exact buffer budgets, materials and contiguous part coverage, then [reconstructs each closed convex boundary](../geometry/prism-readback.ts) including orientation, triangulation coverage, normals and welded contact. It measures the four real slab edges, doorway and clear volumes in the recovered solids. A missing solid, floating slab, patched well in only one layer or fictitious material binding is not rescued by a valid version string. A verified shell is not a World publication receipt or proof of player traversal.

## Reproduce

Run `npm exec vitest run tests/integration/assets/hall-shell.test.ts`. The [fixture](../../../tests/integration/assets/hall-shell.test.ts) probes actual coplanar indexed triangles on both sides of the well, deck join, doors and windows; checks the pitched roof; then seals the well independently in each mesh, tears a contact face and forges a surface binding. It also exercises translated/extreme poses and a broken telemetry exporter.

[The separate upper-passage edition](upper-passage.ts) offers an exactly bounded, movable
upper opening on the east facade. Each pier and lintel is real indexed geometry; both final
streams independently verify the same threshold. The original west-entry recipe remains
unchanged and does not gain this port implicitly. A complete route from the stair to an
arbitrary upper exit and a separately authorized destination still require their own checks.

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Two-storey hall · Complete hall**

![Two-storey hall, Complete hall, rendered in the asset inspector](../previews/hd/hall-shell.jpg)
