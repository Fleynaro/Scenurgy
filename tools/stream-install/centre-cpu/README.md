# Centre-thread CPU: world and loader held constant

The evidence isolates the **five ordinary central page jobs**, not the 28 neighbouring crop jobs or the browser render path. There is no early owner, page lead, shader change, relaxed admission or runtime patch. Both arms use stock source at `a3ac8af56739595dfd8b10547f0e4aec7260f53e`, captured by `git archive`, and the same real gateway with two worker threads. This is a diagnostic pair, not an optimization comparison.

## Reproduce

Use Linux with procfs and scheduler statistics enabled, Node 22.16.0 (same V8 and canonical bytes as the earlier witness), installed workspace dependencies, shell/coreutils and the exact source pin available locally. Run from the checkout containing this tool:

```sh
out=$(mktemp -d)
bash tools/stream-install/centre-cpu/replay.sh "$out/profile"
node tools/stream-install/centre-cpu/check.mjs "$out/profile"
```

The runner builds and destroys one disposable source tree at a time. One fresh process runs the [existing uninstrumented witness](../overlap/); a second runs the same route with in-memory esbuild hooks. The second process samples the first field of `/proc/thread-self/schedstat`: cumulative on-CPU time of the JavaScript thread, not total process CPU, WebCrypto worker CPU, time asleep or waiting to run. The worker records one cumulative clock at each phase boundary. Nested hooks charge children separately; their totals are **not added to the enclosing provider or phase**.

The scheduler updates this value in coarse steps (around 4 ms here). A zero at a small phase does not mean the code was free. Do not divide totals into purported per-function latencies. Hook bookkeeping, runtime work, GC and synchronous reads on this thread count; parallel GC or kernel work elsewhere does not. The first page includes worker session creation but excludes bootstrap/module evaluation before the first command. The last marker is just before the worker's post, not structured transport, client receipt, GPU submission or screen visibility. Whole-process CPU and gateway wall durations in the [record](summary.json) are supplied only as context. Full fingerprints are computed by the client **after** response assembly for each page.

## Pinned observation

Hillside homes 909, exterior Single, Mid, 15:00, horizon off. Start (−2,0), move to (−1,0), (0,0), (0,−1), (1,−1). The central job stayed on slot one. Both runs completed two workers, 33 jobs, five matching ordered windows, 751 occurrences and all five full fingerprints equal to the earlier Node 22.16 witness. No extra owner dispatch, no missing crop, no cache hit. Shared Linux host, 05:44:10–05:44:57 UTC, competing CPU load and a separate renderer. No elapsed-time or throughput comparison should be drawn from this pair.

| Instrumented stage, JS CPU ms | Cold centre | Four following centres, sum |
|---|---:|---:|
| Job through pre-post | 2214.6 | 4723.4 |
| Session, plan, required features | 30.7 | 4.7 |
| Streets and routes before infill | 449.9 | 389.7 |
| Infill and remaining urban pass | 1520.3 | 3940.1 |
| Terrain | 133.0 | 111.2 |
| Page result through transfer-list enumeration | 80.6 | 277.8 |

| Overlapping drill-down, ms | Cold | Warm sum |
|---|---:|---:|
| All resolver operations | 1639.8 | 3693.7 |
| Actual provider calls | 1567.5 | 3640.7 |
| Fence (8 and 32 calls) | 550.0 | 2017.1 |
| Branching tree (21 and 30 calls) | 574.2 | 569.2 |
| Park table | 23.5 | 421.2 |
| Houses | 85.8 | 269.6 |
| Road network | 118.1 | 143.3 |

| Exclusive selected leaves, ms | Cold | Warm sum |
|---|---:|---:|
| All canonical JSON | 444.7 | 1646.0 |
| Tree palette atlas | 430.0 | 488.3 |
| Street geometry emission | 34.9 | 106.5 |
| Building joinery / mesh path | 27.6 | 91.4 |
| Tree mesh | 105.3 | 62.6 |
| SDK validation before and after build | 35.9 | 70.1 |
| Building + street palettes | 11.8 | 11.3 |
| Gallery projection after validation | 9.5 | 9.8 |

For the 32 warm fence provider calls the semantic boundary is costlier than the metal. **1,444.8 ms in canonical JSON vs 98.5 ms emitting geometry.** Of 544 observed canonical calls, 352 small inputs consumed 85.7 ms. The other 192 are six large passes per operation:

| Fence record shape | Calls | UTF-16 units | Thread ms |
|---|---:|---:|---:|
| Unsigned recipe | 32 | 955811 | 201.3 |
| Recipe SHA input, original and replay | 64 | 1913094 | 465.0 |
| Sealed recipe for budget check | 32 | 958243 | 294.9 |
| Construction, received and regenerated | 64 | 1854672 | 398.0 |

Across all callers the 44 sealed records accounted for 315.5 ms, about 6.7% of the sampled warm centre work. This is an **observed cost, not a promised saving**. A narrow next experiment could reuse the byte count of an already validated canonical representation and the fixed-size digest property. Keep original hash validation, independent replay and per-packet admission. If shape, budgets or diagnostics are not provably equivalent, take the original path. No new cache or mutable recipe sharing is justified by these numbers.

A preliminary check on Node 24.24 used a different thread clock. Its observed and unobserved runs agreed internally at all five windows but did not reproduce the pinned Node 22.16 fingerprints despite matching counts and charges. That is an unresolved cross-runtime observation, not evidence of a regression in a candidate. The check here deliberately requires the original runtime and original digests; the table excludes the preliminary run.

### Reading the numbers

* Phase boundaries partition total centre CPU. `plan` ends before required objects, `required` before urban assembly, `streets` before infill, `urban` after infill, `terrain` after terrain. The balance covers page result assembly, sky, packet validation, structured clone, channel preparation and transfer-list enumeration.
* `resolved` groups all requests by semantic class, including resolver cache hits. `providers` instead groups actual builder invocations by provider ID. One resolution can realize several representations when reserving a footprint. Do not subtract their counts to estimate cache hits, or sum provider time and class time.
* `leaf` is the exclusive cost of selected nested code regions. `canonical` counts the canonical JSON pass, not the crypto threads. `prepare` and `build` are the **remainder** of the SDK operation after the measured child scopes are subtracted, not all preparation and build time. `emit`, `treeMesh` and `buildingMesh` are different geometry paths. `palette` is finish selection; `atlas` the CPU tree texture, not GPU materials. `project` includes binding and semantics. `residualUs` is everything outside the instrumented leaves, including planning and packet work.
* `canonicalByKind` groups admitted canonical strings by the shape of their input: SHA-256 domain envelope, unsigned recipe, sealed recipe, independent construction table, and other calls (e.g. manifest and small keys). `charUnits` counts UTF-16 code units, **not** UTF-8 packet bytes. Neither masks nor data are reserialized by the observer.
