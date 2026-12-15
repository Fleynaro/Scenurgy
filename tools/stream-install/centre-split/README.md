# Central-worker attribution, 52c3e2f

**Diagnostics only.** No change to the application, scheduling, cache, admission, reader, renderer, or any builder. This is not a race between different implementation variants. The [browser observation](../centre-prefix/) narrows the question to each warm centre's generation. Do not mathematically combine browser elapsed time, Node scheduler time and V8 sample counts.

## Reproduce

Use Linux with procfs scheduler statistics, Python 3 with assertions, Bash, Git, Node **22.16.0** and installed workspace dependencies. Run from the checkout containing the [stock worker replay](../overlap/) and [thread CPU hooks](../centre-cpu/). Ensure `52c3e2f89e6d8570aa42b0c9630760afb3dd0e04` is available locally. An optional `SOURCE_COMMIT` must name the same tree, `c40a69f40c013bfcc071a242bb155529d77604f2`.

```sh
out=$(mktemp -d)
bash tools/stream-install/centre-split/replay.sh "$out/control"
```

The [runner](replay.sh) creates temporary source copies for three separate measurements of Hillside homes 909, Single / Mid / 15:00 without a horizon, in order (−2,0), (−1,0), (0,0), (0,−1), (1,−1). It does not dispatch unconfirmed owners, and uses the original two slots. It measures only the centre jobs for CPU attribution. An owner crop can be running on the same worker at other times. Keep the raw profiles and generated bundle locally; do not check them in.

* Run one is stock with no generation probes. [Reducer](reducer.py) extracts its exact output witness during this replay instead of assuming one from another city revision.
* Run two uses the existing thread-clock hooks to partition JS thread CPU by phase. Synchronous scheduled runtime comes from `/proc/thread-self/schedstat`, which may advance in coarse steps. Nested provider figures are inclusive; selected leaves are exclusive. Never add them to phase totals. Bookkeeping, allocations and JS-thread GC can be included. Other threads, queueing, blocked time and asynchronous native tasks are not charged to these CPU figures.
* Run three uses a local [V8 sampling session](sample.mjs) on the publishing worker, from each centre input through pre-post. No inspector server. The third bundle has source maps and no minification to retain source names, rather than phase hooks. [Lines](lines.mjs) counts unweighted samples and maps line ticks using the first nonspace column of each generated line. A line can include several expressions; inlining, GC, tiering and stalls can change where samples appear. `canonicalSelfOrDescendant` follows stacks, not absolute time. Tick counts are not a clock, cannot be summed with phase durations and do not guarantee a particular throughput benefit. Profiling, line mapping, per-frame fingerprints and local file writes invalidate comparisons of wall time between these diagnostic runs.

## Observations

[Thread report](summary.json) and [sampled stacks](lines.json) refer to this revision only. The three runs matched all five SHA-256 window witnesses, crop claims, instances and byte counts. There were five centre and 28 signed crop jobs, with 1,208 emitted instances. Addresses, instance counts and page bytes also agree with the browser trace; this is a count check, **not** a cross-engine digest comparison. Host CPU steal measured across all cores was 20.31%, 10.97% and 15.24% respectively. These are not paired timings and cannot show a speedup.

### Browser: elapsed milliseconds

The [previous browser record](../centre-prefix/record.json) gives this partition for the four post-boot **central** requests only.

| Page | Send → callback | Inbound | In worker | Of which before readPacket | Outbound |
| --- | ---: | ---: | ---: | ---: | ---: |
| −1,0 | 2,045.7 | 3.1 | 2,022.3 | 1,903.3 | 20.3 |
| 0,0 | 1,665.8 | 0.9 | 1,650.6 | 1,601.2 | 14.3 |
| 0,−1 | 368.3 | 0.4 | 353.8 | 293.0 | 14.1 |
| 1,−1 | 1,251.1 | 0.1 | 1,236.6 | 1,171.7 | 14.4 |
| Total | 5,330.9 | 4.5 | 5,263.3 | 4,969.2 | 63.1 |

The 4,969.2 ms before packet read account for 93.2% of the central round trip, not 93.2% of the entire flight guard. The remaining 294.1 ms within the worker include admission, clone and channels. An outbound call to postMessage takes a cumulative 23.3 ms **within** outbound, not an additional queue. Times include waits; this is separate from the replay below.

### Node: central JS thread CPU and separate unweighted stack samples

| Job | Instances, full window | JS CPU ms | Urban CPU ms | Canonical CPU ms | Encoder under append / samples |
| --- | ---: | ---: | ---: | ---: | ---: |
| −2,0 cold | 361 | 1,874.7 | 1,046.2 | 230.5 | 349 / 3,826 |
| −1,0 | 311 | 1,390.9 | 1,229.2 | 380.3 | 309 / 1,843 |
| 0,0 | 168 | 1,298.6 | 1,010.2 | 371.0 | 459 / 2,575 |
| 0,−1 | 204 | 515.3 | 306.2 | 48.3 | 37 / 730 |
| 1,−1 | 164 | 850.2 | 698.0 | 239.5 | 247 / 1,716 |
| Four warm jobs | 847 | 4,055.0 | 3,243.5 | 1,039.1 | 1,052 / 6,864 |

The first job spends 527.0 ms on terrain. The four warm jobs spend 142.0 ms there **combined**. Across those four, 32 native fence resolves cost 1,388.6 ms, including 851.8 ms attributed to canonicalization. The same four centres see 30 native tree resolves at 643.2 ms, including 522.8 ms in atlas generation. This is the actual requested Mid window, including any internal LOD work for fit.

## Decision

The stack filter counts samples directly in the Node encoder or its native UTF-8 implementation under CanonicalWriter.append (packages/contracts/values/canonical.ts:61), not TextEncoder calls for the final digest. It found 1,052 / 6,864 warm samples (15.3%). That is a candidate to test, not a predicted time saving. A separate experiment could avoid **per-fragment** typed-array creation while the full UTF-8 prefix provably fits, returning to exact per-fragment accounting near the threshold. It would still need to preserve the first error path, the exact bytes sent to the hash, every validation and all page witnesses. Unlike the prior recipe-size trial, it must not infer the length of a sealed recipe or remove any canonical walk.
