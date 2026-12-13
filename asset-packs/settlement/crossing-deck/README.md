# Straight crossing deck

[Settlement pack](../README.md) · [Public API](index.ts) · [Stage 1 construction and transport plan](../../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md) · [Executable examples](../../../tests/unit/crossing-deck.test.ts)

`buildCrossingDeck` constructs a timber bridge with a continuous riding surface, two stringers, seven transverse ties, and two complete side rails. Timber posts and four stone end piers carry the rails. Two full-width stone end abutments sit directly under the deck. There is **no rail between the two end piers**. The 3 m opening is traversable in the local geometry at both ends.

## Placement and scope

`buildCrossingDeck({frame, westMm, floorMm, centerZmm}, options?)` takes the centre of the **west joint on top of the deck**, in the caller's frame. Positive X runs to the opposite joint, Y is up, and Z is across the deck. The [recipe](profile.ts) is immutable plain data suitable for an installed catalog pin; `crossingDeckVersion` identifies this edition. This reusable pack has no river, settlement, reference seed, browser, or World dependency.

All anchor coordinates must be whole 125 mm units within ±65,536,000 mm. That keeps every feature's frame-space metre coordinate exact in both Float32 buffers; callers cannot request silent snapping where a road is meant to meet the bridge. Outputs are newly allocated each time. In local metres:

| Physical part        | Extent or finish                                                                        |
| -------------------- | --------------------------------------------------------------------------------------- |
| Riding surface       | X 0…28, Z −1.75…+1.75, top Y 0, underside Y −0.25                                       |
| Side guards          | Inner faces at Z ±1.5; top at Y 1.125; both full-length top rails leave the centre open |
| Masonry seats        | West X 0…2, east X 26…28; full deck width, Y −1.25…−0.25                                |
| Underslung stringers | X 2…26, Z −1.625…−1.375 and +1.375…+1.625, Y −0.75…−0.25                                |
| Transverse ties      | At 3.5 m spacing; fit between stringers, with no centreline pier                        |

For example, with `westMm: 2000` and `centerZmm: 32000`, the joints lie at X 2 and 30 m. A reference scene can place the walking finish **125 mm above** its two measured level dry benches and join paved approaches at that level. Stone then touches the timber underside 125 mm below surveyed grade; both abutments are embedded in the banks. This asset does **not** survey either dry footprint, infer soil volume or bearing capacity, excavate terrain, or verify water clearance. A complete route must still independently test the combined site, both approaches, and native traversal. The single level, axis, length and section are coverage of this edition, not universal transport limits. A tilted, rotated, curved, suspended, destructible or variable-length crossing needs its own compatible implementation and tests.

## Buffers and read-back

The [builder](builder.ts) uses the [shared prism emitter](../geometry/prism-mesh.ts). `geometry` stores split-flat-normal indexed triangles and `timber`/`stone` triplanar surface ranges; `parts` maps original triangle ranges to stable local part keys. `collision` stores separate positions, welded indices per closed solid, and per-body index ranges. Do not replace the collection with one convex hull: that would seal the corridor and fill the waterway. Apply the frame once; buffers are already in frame metres. A renderer may batch by material without changing the underlying part provenance.

The bounded edition has 34 boxes, 408 triangles in each stream, 816 visual vertices, and 272 welded contact vertices. Its five typed arrays total 27,744 bytes, excluding metadata and native resources. There are no per-world-size allocations. Optional `settlement.crossing_deck.build` and `.verify` observations record aggregate costs or dimensions via the host's existing OpenTelemetry port. The standard host correlates logs with these spans; there are no per-triangle events, unbounded labels or new dependencies. Exporter start/finish failures do not change the result.

`verifyCrossingDeck(request, candidate)` [reads both streams](verify.ts) separately through the [bounded part/range validator](../geometry/prism-stream.ts) and the [oriented face-boundary verifier](../geometry/prism-readback.ts), then measures the reconstructed section, full-width masonry-to-deck contacts, suspended low point, and the unobstructed clear corridor. It does not trust a part's name to prove its shape. Torn, reversed, duplicated, hidden or wrongly bound faces fail even when byte counts match. An equivalent correct quad diagonal does not fail. A `Verified` result establishes local geometry, not a physics registration or World grant.

Run `npm exec vitest run tests/unit/crossing-deck.test.ts`. Independent line/triangle intersections inspect open joints and deck/support faces across translated placements. The tests alter the displayed or physical pier alone to actually close an opening, sink one end support, damage topology and bindings, and exercise exact-coordinate limits and exporter failures.

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Straight crossing deck · Complete crossing**

![Straight crossing deck, Complete crossing, rendered in the asset inspector](../previews/hd/crossing-deck.jpg)
