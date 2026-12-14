# Independent review: vector generation design and holdouts

**Scope.** This is a design review against the director brief, not a claim about code, visual quality, performance or release readiness. See the [canonical design](VECTOR_WORLD_GENERATION_PLAN.md) and [recorded browser evidence](../apps/client/generation/README.md).

**Expressiveness is not unbounded search.** All valid combinations of supported map primitives (points, paths, N-gons, scoped stock, counts, contexts and level anchors) use one public pipeline. Do not whitelist scenarios. This does not include arbitrary relational predicates, unlimited budgets or physically impossible demands. Distinguish malformed input, unsupported feature/class, geometric contradiction, and exhausted work budget with the responsible feature IDs/fields. Never silently erase, shift or weaken a hard input. A budget refusal is not proof of impossibility.

## What constitutes evidence

A count of premises does not measure occupied ground. A visible elevated deck
does not establish a traversable interchange. Loading a distant authored
survey is not discovery of a fresh city from the seed. Measure what is
present, continuous and usable, not what was requested, connected in a
debug diagram or shown at one angle.

## Independent holdouts for implementation

Use generated inputs as well as examples. Freeze test seeds and assertions outside production; changing fixture IDs or order must not select algorithms. Tolerances must be fixed in advance in world units. Where figures below are proposals, document the selected threshold and the result.

| Failure to guard against | Probe and observable pass condition |
|---|---|
| Runtime boundary leak | Follow actual imports from the editor and worker, including lazy provider chains. Only the pure authoring subpath runs before demand. Native geometry builders and neutral SDK/infrastructure are allowed; durable write authority, unrelated pack content and unsafe map payloads are not. |
| Only presets work | Generate from an empty drawing at multiple seeds; request a negative-coordinate remote city window before the origin. Change only a local polygon. Unaffected remote pages stay byte-equivalent after stable ordering. No work proportional to distance, polygon area or a long line's bounding box. |
| Silently losing the Director's intent | Concave district with a notch, two overlapping areas, one exactly pinned oriented building and an area class/count spanning chunks. Assert actual pivots/attributes and global count, including after eviction; bounds respect the polygon, not its AABB. Self-crossing polygon, zero-length edge, non-finite coordinates, impossible dry pin inside hard water, unknown class, exhausted work budget, impossible quantity and unsupported relations/tags each produce a stable attributable error; normalize only representation-preserving edits such as winding. No partial success presented as complete. |
| Cracks, duplicates and disappearing owners | Compare a joined window to individual signed pages in reverse completion order, one versus several Workers, including mixed LOD and an object centered outside the visible page. Exactly one visible instance per key, no missing overhang, equal shared heights, consistent normals, cross-sections and water. Cancel an old revision in flight; it cannot replace a newer one. |
| A bridge decal rather than a route | Draw a bent river, differently styled opposite cities and only a short skew crossing without IDs. Trace a physically joined road through both approaches and the deck into each street network. Assert dry approaches, abutments, clearance and acceptable grade. Tangent/parallel bank roads must not invent crossings. At a multilevel junction trace a legal transfer via ramps, not the crossing XY point. |
| Sparse buildings or fake density | In a fixed dry downtown window compute union area of clipped native ground footprints / gross XZ area, not sum of lots, sidewalks, shoulder grading or all floors. Target ≥25% in dense cores, not every city. Central median height should exceed fringe height; verify several distinct silhouettes, nonparallel fronts, no unintended interpenetrations, reachable streets, and native details in an eye-height view. Inspect at least one irregular holdout, not just a reference grid. |
| Flat terrain or staged cave | Trace a river across signed seams; verify downstream water and wetted channel, lake shore, dry banks and relief. For a cave, probe actual generated triangles at the entrance, along a clear route below surrounding grade and beneath an intact roof. Fail a hidden intact terrain lid, painted void or disconnected exported cave. |
| Empty or blocked levels | Test both sparse entrance/destination/item pins and detailed rooms/bent corridor strokes. Trace a walkable path with width and head clearance using emitted walls, floor joins and furniture envelopes; no item blocking a door. Refuse conflicting hard anchors instead of moving them. |
| Resolver that is just a switch | Register a second compatible sofa or building provider and remove the first without changing generation logic. Test a mixed style context and child override 0; observe changed physical construction/material controls on the emitted object, not just tags. Account for every existing pack by native role, observed output or explicit exclusion. |
| Development-only success | Draw, correct, regenerate and reopen the same vector input through normal controls. Inspect Babylon screenshots of aerial and street, bridge, cave and furnished interiors; distinguish native instances from proxies. Record cold/warm elapsed time, resident pages, packet size, Worker count and render costs for fixed windows near/far. Verify single-Worker progress, cancellation and bounded eviction. Browser CPU evidence is not handset performance. |

## Adversarial reference cases

- Millimetre admission near the proposed coordinate limit: in metres A = (−1000000, −1000000), B = (1000000, 999999.997), C = (333333.333, 333333.331), D = (1000000, −1000000). A→B→C→D is simple. Shift C by (+0.001, +0.001) and C→D crosses A→B. The signed determinants AB×AC are −1 and +2 mm²; ordinary float multiplication on mm integers collapses both to zero. Test admission only, not area expansion.
- With 128 m half-open pages, −128.001, −128, −0.001, 0, 127.999 and 128 belong to −2, −1, −1, 0, 0 and 1 respectively. Render an asymmetric rotated object whose nominal pivot lies on the border; at two LODs, demand just the overhanging side and then both. Assert one stable owner, not a new owner selected from LOD bounds.
- Preserve zero-valued child controls under a nonzero inherited context. Contradictory duplicate yaw instructions on one pin, an unknown relation and a non-finite material parameter each have a distinct invalid input, not an accepted map with missing data.
- Reverse completion order and transfer a multi-part packet whose meshes share typed buffers. Re-request after eviction and compare final transforms and buffers. A Worker cannot serve an already detached or stale cached buffer.

## Dependency test contract

Build the [editor HTML](../apps/client/generation.html) and its actual
[Worker](../apps/client/generation/generation.worker.ts) with Vite. Walk resolved
static and dynamic imports, including lazy provider adapters. Reject an empty
graph and missing Worker. A re-export barrel is not a pure leaf if it activates
unrelated runtime. The first-use Home path must enter this same editor.
Keep Models and Studio separate from generation.

## Review findings

- §§1–2 separate observer geometry from durable authority, define a public cold editor path and give measured placement priority over infill. Source-level quotas and pending offscreen assignments address the common error of interpreting success on one page as global success.
- §3 explicitly restricts heavy work to a bounded pool and makes station-dependent border decisions independent of completion order. Review expanded the proposed nine extra owners to a full 16-page perimeter around a 3×3 window. The independent 96 MiB CPU geometry cap and explicit one-page/alternate LOD recovery prevent treating a truncated window as valid. A response's version alone must not authorize stale installation.
- §4's route and terrain requirements are strong enough to reject disconnected bridge props, painted cave entrances and flat placeholder cities. Keep measurements independent of the graph's declarations.

- §§4–5 cover levels, placement, explicit inventory of 16 eligible and eight excluded packs, construction evidence and stable LOD-independent origins. The normal resolver can add providers; an independent injected registry must also allow default removal for the substitution test.
- §§6–7 and Appendix A set the public editor, Worker and integration contracts. Treat the cold authoring subpath, diagnostics, visual evidence and adversarial gates as acceptance criteria, not optional polish.

## Verdict

**PASS for implementation.** Reviewed the full plan, including the revised dependency and memory limits, against the original brief. No remaining architectural blocker. This approves the design, not the implementation: no runtime test has passed by virtue of this review, and none of the listed acceptance checks can be claimed without evidence.
