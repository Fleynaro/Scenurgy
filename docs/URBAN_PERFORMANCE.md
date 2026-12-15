# World generation: measuring urban cost

The quality bar is threefold: follow the requirements on the map, give different
districts recognisably different layouts, and keep them fast enough to explore.
A different seed alone is not proof of useful variety, and an earlier silhouette
is not proof of a faster native page. Keep those measures separate.

## Native page cost and distant massing

Run an opt-in probe on the same runtime and machine before and after a change:

```sh
SCENURGY_URBAN_COST=1 npx vitest run --minWorkers=1 --maxWorkers=1 tests/integration/vector/urban-cost.test.ts
```

It uses signed pages on three fixed routes, with full streetscape detail. It prints
cold/warm samples by route, total triangles and resident CPU packet bytes (unique
buffers), as well as planner issues. A horizon sample spans a sector; a Near
sample builds one native page. Compare each sample with its counterpart, not one
mode with the other. Discard timing comparisons from concurrently loaded runs.
If an editor preset changed its requirements, copy the same map into both
versions or label the result as a different workload. Smaller geometry caused
by silently losing buildings or paths is a failure, not a performance gain.

For the first instrumented comparison, the mixed-use route identified signed
page `(-2,0)` as a cold outlier. After adding city detail, the `(2,0)` Near
packet grew from about 6.1 to 9.3 MB; the same sector's distant packet stayed
near 0.3 MB. Those are reproducible packet counts for that snapshot, not
a hardware benchmark. Focus on repeated geometry/maps in native work: a
diagnostic on one construction-heavy page counted 82,850 vertices across
23 hoarding segments. Retain silhouettes, daylight material and LOD distance
when reducing that cost.

## Explorer cost

Replay the same seed, saved route, camera speed and detail settings on both
revisions. Record per-page demand, worker-ready, first visible frame, and
native-complete timestamps. Also report frame gaps and how long movement is held
at the edge of a not-yet-ready page; otherwise a faster worker can coexist
with slower scene upload or a worse player experience. Identify the renderer
and report P50/P95 across runs, plus the worst held-boundary wait and maximum
resident packet bytes. The CPU probe above does not measure any GPU upload,
frame pacing, mobile performance or end-to-end loading.

Keep request correctness independent of LOD and demand order: an explicit
no-development area, authored water boundary and required route must remain
stable. Compare contextual variation in authored and inferred land use
(retail streets, sheltered houses, workshops, beach access), preserving these
tests when changing geometry or caches.
