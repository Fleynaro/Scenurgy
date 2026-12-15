# When is an external owner actually known?

Companion to the [browser clock probe](../README.md), **not** a browser performance comparison. This diagnostic never sends early work, predicts ownership, skips a cropped request, or changes the gateway. The two workers still wait for the complete centre packet. It asks whether some of that wait could safely overlap with work on a **confirmed address**.

```sh
# Linux procfs, Node 22, full Git history; run after npm ci at repository root.
out=$(mktemp -d)
bash tools/stream-install/owners/replay.sh "$out/owners"
```

[Replay](replay.sh) stages `a3ac8af56739595dfd8b10547f0e4aec7260f53e`. The Node harness adapts worker messaging, not map generation, channel preparation, transfer lists, packet validation or dependency resolution. The esbuild [monitor](build.mjs) records the first actual insertion of a signed address into the centre's dependency maps. It asserts every expected call site is still present, observing an obligation, not a geometric guess about a neighbour. Workers return timestamps as test-only side data, outside the terminal application envelope. The process does not send a second application reply or make any extra request.

[Flight](flight.mjs) checks page, revision, epoch, LOD and exact crop on every submitted job. For Single, the cover is the centre page's signed half-open 128 m square. The observed list of cropped jobs in submission order must match the final spatially sorted dependencies. Cropped workers clear dependencies and the host must never recurse. The [checker](check.mjs) verifies this unmodified sequence, class-independent geometry counts and byte sizes against both separate proof runs. It records the [SHA-256](hash.mjs) of each ordered visible inventory, including placement and metadata, typed-array type, offsets, lengths and raw bytes, plus sky and total bytes. The stock proof has no dependency hooks. Neither proof's hash traversal contributes to timings.

## One shared-host observation

[Measured data](owners.json), Node 22.16.0, Hillside homes seed 909, Mid geometry, 15:00, Single, no horizon. Initial page (−2,0) is separate: 6/6 owners observed. Four handoffs below. Source means where an owner **first** became a dependency. The street bucket includes route/depot obligations, not just road meshes; it excludes later-only lot and vegetation decisions. Counts refer to this one successful trace, not to arbitrary cities.

| Centre | Final external | Street subset | Min street lead (ms) | First in final x/z order | First packet bytes | Owner tail (ms) |
| --- | ---: | ---: | ---: | --- | ---: | ---: |
| −1,0 | 5 | 3 | 1214.76 | −2,0 | 543894 | 472.35 |
| 0,0 | 6 | 4 | 965.59 | −1,0 | 834608 | 416.19 |
| 0,−1 | 5 | 3 | 239.92 | −1,−1 | 753456 | 328.50 |
| 1,−1 | 6 | 3 | 925.00 | 0,−1 | 158636 | 614.78 |

The centre worker observed 22/22 dependencies by completion with no extras. 13/22 (59.1%) appeared in the street layer before lot realization: 8,020,406/11,019,320 external packet bytes (72.8%) and 59/78 admitted external occurrences. The spatially first dependency was already in this subset on all four transitions. Four later addresses supplied zero occurrences **after** exact triangle/window filtering; this is not evidence that those requests can be skipped. Foliage and beach overhangs can depend on real geometry. Other seeds or unsupported stock may behave differently.

`headStart` is the gap from the first dependency insertion to the centre worker starting its final reply. It is **not** time saved or necessarily time available to a batch sent later. For 20/22 individual jobs the gap exceeded that job's subsequently observed round trip. The two-slot limit prevents using all such gaps independently. `actualDispatch` is the observed delay from centre post to owner dispatch. `ownerTail` is last owner receipt minus centre receipt. No overlapping elapsed times are summed into a prediction. Peak process PSS ~395.6 MiB (74 samples including startup and 400 ms quiet time), high-water RSS ~400.8 MiB. This includes Node and both worker threads, no renderer; it is not Chromium PSS or VRAM.

## Gate before any experiment

A confirmed street address is not permission to publish its result. In a separate test, try at most one already-known owner on a free, warm second slot only for active exterior Single movement. Require matching immutable revision, signed page and crop, effective LOD, epoch, and actual final dependency. Keep the existing byte ledger, validations, ownership and display order. On cancellation, malformed or stale input, failed centre, rejected window or absent final dependency, drop the speculative result; no cache promotion, no leaked slot and no duplicate work on a confirmed job. Never infer new owners from page adjacency. An unchanged ordered inventory and reduced end-to-end holds under repeated trials are required before a rollout.
