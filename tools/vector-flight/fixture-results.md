# Static fixture materialization: four-window flight

This is an experimental resolver change, **not** a fix for all boundary stalls.
Both variants keep the same 16 MiB / 256-key weighted cache per resolver,
worker count, one-page forecast, placement, geometry tier and draw distance.

## Why fixture builds

Separate, instrumented runs compared LRU (`d14a8614ac`) with the weighted
policy (`571e52f48a`). The first move reused six resident pages and requested
three native frontier pages. The two workers received these at priority 2
before 15 external owner jobs at priority 1 and one apron job at priority 0.
The next forecast followed the packet. On those three pages, LRU missed
32 of 165 lookups and weighted missed 31 (one fewer hydrant); owner jobs
missed 20 of 42 versus 17. Replaying each worker's key trace reproduced
the misses. The earlier slower first packet is not explained by more
weighted misses in this sample. Queue delays on the three native jobs
peaked at 4.0 and 21.3 ms respectively.

On the weighted run just seven builds accounted for 1,465 of 2,015 ms of
summed native miss time: three cycle racks, two service cabinets, a pergola
and a street clock. Ten apartment plus eleven commercial builds took 377 ms.
These timers **overlap** across workers; they are not elapsed route times.

The [resolver](../../asset-packs/generation/resolver/furnishings.ts) now
projects same-worker static Mid/Far surveys for streetscape, public space,
utilities and transit fixtures. It skips sealing and revalidating a saved
recipe when only render meshes are requested. Construction, ownership,
material slots, bounds and geometry budgets are still checked. Near,
gallery and durable recipe paths are unchanged. Rural stock stays on the
linked path: directly projecting a wheelbarrow shifted vertex coordinates.
In a separate instrumented native-survey run the same four fixture classes
took 41 ms across eight misses. Worker assignment and total misses differed;
the comparison below uses fresh **uninstrumented** runs.

## Protocol and results

Serve each build and use a fresh output directory per run:

```sh
OUTPUT_DIR=$(mktemp -d) python3 tools/vector-flight/linux-pss.py \
  node tools/vector-flight/probe.mjs --buffered --handoffs=4 --peak-heap --warm
```

The existing `--handoffs` flag still stops after two. For four, use the same
probe on both builds. Local minified esbuild bundles, Chromium 134 Linux /
SwiftShader, Metropolis 321, start (-1, 0), Buffered HD, extent 1, horizon 5,
geometry 2, Shift+D. Five independent pairs, order AB BA AB BA AB, A =
weighted, B = weighted + static fixtures. Each run started a new browser.
`--warm` enables forecast, not a prepopulated browser cache. Times in ms;
medians over five runs except pooled nearest-rank percentiles.

| Metric | A | B |
| --- | ---: | ---: |
| Generate → ready | 15,190 | 11,768 |
| Initial packet | 7,365.7 | 3,307.9 |
| First replacement packet | 2,014.8 | 955.2 |
| Second replacement packet | 1,151.2 | 1,051.9 |
| Third replacement packet | 2,324.8 | 738.7 |
| Fourth replacement packet | 1,854.2 | 917.2 |
| First packet → prepared frame | 1,877.7 | 2,894.3 |
| Flight start → first visible copy | 4,275.5 | 4,561.1 |
| Flight start → second visible copy | 8,222.5 | 8,936.3 |
| Flight start → fourth visible copy | 13,797.5 | 13,752.7 |
| Clipped movement per crossing, p50 / p95 | 1,637.9 / 3,017.6 | 852.6 / 2,322.6 |
| Total clipped per flight | 5,458.1 | 5,198.7 |
| UI tick gap, p50 / p95 | 16.6 / 26.7 | 16.6 / 29.8 |
| Sampled peak browser PSS (MiB) | 1,335.9 | 1,140.0 |
| Sampled peak page JS heap (MiB) | 271.8 | 276.7 |

Packet times use the gateway's request-to-reply wall clock. For each
crossing, sum tick intervals marked clipped until the first tick following
commit, including zero-wait crossings (20 samples per variant). Tick gaps
are consecutive movement timestamps (4,193 / 3,781 samples). PSS covers
the browser tree from ready to final copy, not GPU VRAM. JS heap samples
cover the flight, not all worker memory.

First packet and cold start improved in all five pairs. Total clipping
improved in all five, but the second packet and fourth visible copy only
improved in four. Earlier packets do not imply earlier visible frames:
first- and second-copy medians and p95 tick gaps regressed. Next isolate
the packet-to-prepared stage, especially overlap with retirement and
upload. No FPS or hardware-GPU improvement is inferred.

## Output checks

All ten runs reached (0,0), (4,-1), (5,-1) and (9,-2) at identical camera
poses with 1,836 / 1,368 / 1,084 / 827 meshes and 883,518 / 734,584 /
668,407 / 631,057 triangles. The final 900 × 409 canvas PNG SHA-256 was
`8259be0eedfeee98a79508f34826d947c60a9fc2ecfc57d0bad256ccb4ce2570`.
Capture runs after the stop marker. A separate saved-image trial and all
instrumented runs were excluded from the timing table.

The [fixture tests](../../tests/unit/vector-native-fixtures.test.ts) check
full emitted meshes against the linked gallery at both tiers, plus malformed
geometry and missing material bindings. A separate sweep of all 136 presets
in the four changed families matched in 272/272 comparisons. Serialized
page output including typed buffers matched the weighted reference across
90 held-out page results: 3 × 3 direct and reversed for Metropolis 735
and 9355, Opposite banks 167, Highland grotto 817 and seed-only 372.
