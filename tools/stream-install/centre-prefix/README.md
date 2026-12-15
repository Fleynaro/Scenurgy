# Can centre setup overlap confirmed owners?

One **stock-policy diagnostic**, not an optimization. The application and generation worker come from urban commit `52c3e2f89e6d8570aa42b0c9630760afb3dd0e04` (Git tree `c40a69f40c013bfcc071a242bb155529d77604f2`). A passive overlay records existing admission, frame, mesh and pump events. No speculative dispatch, new worker, new timer, extra pump or prematurely visible packet. This is not the previous owner-overlap proposal: that one started another worker task **before** the centre reply. Here the only interval of interest is **after** the centre passed its checks, starting just before dispatch of its final dependencies, **before** all of them passed. No production file is changed by this archive.

## Reproduce

Use Linux, procfs, GNU patch/coreutils, Python 3 with assertions enabled, Node 22.16.0, workspace dependencies and Playwright Chromium. Run from a Git checkout containing the parent [stage observer](../) and the two commits in [replay.sh](replay.sh). Fetch the source and the `experiment/stream-current-urban` observer branch if missing. `SOURCE_COMMIT` accepts a commit with exactly the same Git tree as the pinned source. The extra [probe](observe.py) runs on a temporary archive, on top of the existing clock observer. Serve only the test page on local port 5464. Use a different output path for every trial.

```sh
dir=tools/stream-install/centre-prefix
out=$(mktemp -d)
bash "$dir/replay.sh" "$out/stock"
python3 "$dir/measure.py" "$out/stock"
```

The [stage report](record.json) includes the route, camera, instance inventory signatures, held intervals, stage clocks, signed addresses, PSS and fixed-view PNG hash. The [prefix report](prefix.json) adds charged bytes, group counts, main-thread setup durations and pump opportunities by epoch. The local files retain raw material/owner classification flags and timestamps, not mesh sources or references. Compilation only: append `--bundle-only`. The [original protocol](../README.md) still applies; the stage analyser's embedded source ID is set to this test's pin in the temporary copy, not left at a prior city.

## Eligibility is narrower than ownership

1. Mark the centre's exact occurrence objects in a weak set **after** the normal frame reader, issue checks, byte/ID checks, owner collection and cancellation barrier. Existing external dispatch and ordering are untouched. Start the eligibility clock after tagging; stop just after the existing owner fetch completes, before final assembly. These host events do not rely on the order of passive Worker listeners. No scene object is stored by the observer beyond weak membership.
2. Inspect the actual Babylon groups in insertion order after the complete frame arrives. `central` means **every** occurrence in that group is from the exact centre packet. Count mixed and external groups separately. An occurrence may carry several meshes, so group occurrences are not distinct scene objects. The submitted overlap ledger must reconcile on every group: previous bytes plus each actual incoming charge (including unique mip chains) equals the staged total, never above 192 MiB. This is not driver memory.
3. `eligible` further requires a **new disabled** mesh with positive incoming charge, no outgoing template or borrowed image. `newPrefix` stops before the first ineligible group; it excludes speculative reordering. `strictSubset` additionally excludes use of any live mesh's material. Only `strictPrefix`, not that unordered subset, can be considered without reordering or old material references. Reuse of the same shader or scene-global effects is not ruled out. A matching group is not proof that constructing it early is safe.
4. Measure `setupMs` from just before the existing factory call through transforms, flags, freeze and warm-list insertion. This is elapsed main-thread time, not GPU duration. It excludes grouping, resumed bookkeeping, later bounds reduction, shader tests, publication and queue wait. `createSpanMs` includes gaps between the first and last new-prefix setup. `stageMs` is packet arrival to the existing upload barrier only, not the entire installation. `looseCeilingMs` sums per-epoch minima of this stage and the owner tail; `prefixCeilingMs` uses the prefix span instead. These are only optimistic overlap envelopes under unchanged durations. They are **not observed savings**.
5. `clearEmpty` counts actual pumps inside that interval with clear presentation queue, no retirement and no pending stage. `activeBudget` sums their normal slice targets (3 ms active or 6 ms idle); no extrapolated callbacks. `insideFrameMs` counts the intersection with existing frame/spare spans. Unaccounted intervals need not be idle. No preview, shadow readiness, user input or ground support is advanced.
6. [Offline](measure.py), place the measured setup-only durations into those callbacks in strict order, with the observed 64-step and 2 MiB targets. `fit` and `strictFit` forbid overshoot, so a single large job can stop the entire prefix. `postBudgetFit` and `postBudgetStrictFit` check targets *after* one indivisible group as the real loop does. Both models ignore grouping yields and non-factory costs and assume timing would remain unchanged under contention. Quantization can round short setup intervals to zero. Neither model predicts that many meshes will successfully render.

## Observation

Node 22.16.0 runner, Chromium 134.0.6998.35, headless Linux / SwiftShader, 06:33:03–06:33:44 UTC on a shared host (host-wide CPU steal 10.20%). Hillside homes 909, Single / Mid / HD, 15:00, no horizon, Aerial → Fly, Shift+D. All 33 jobs including boot completed, 1,208 occurrences over five windows, four commits and four GPU-work-ready signals. No warm packet cache hit. Peak sampled Chromium-tree PSS 894.7 MiB. This is not VRAM, device FPS or a paired result.

| Signed centre | Hold ms | Centre RTT ms | Owner interval ms | Setup stage ms | Clear pumps | Centre / outside groups | Strict prefix | Fits 3 ms, strict / allowing shared materials |
|:--|--:|--:|--:|--:|--:|--:|--:|--:|
| −1,0 | 3488.6 | 2045.7 | 703.9 | 455.0 | 43 | 427 / 122 | 4 | 0 / 0 |
| 0,0 | 2501.7 | 1665.8 | 267.2 | 270.2 | 17 | 555 / 207 | 4 | 4 / 201 |
| 0,−1 | 1195.0 | 368.3 | 353.4 | 272.8 | 21 | 318 / 184 | 4 | 4 / 180 |
| 1,−1 | 1984.6 | 1251.1 | 334.3 | 215.9 | 21 | 456 / 180 | 3 | 3 / 310 |

Measured clipping was 9,169.9 ms total; p50 1,984.6, p95=max 3,488.6 ms (nearest rank, four observations). Centre round trips totalled 5,330.9 ms: 4.5 ms from host submission to worker message, 5,263.3 ms inside the worker through pre-post, 63.1 ms from pre-post to the passive host observer. The worker-reported compute span was **4,969.2 ms** (93.2% of centre RTT), leaving 294.1 ms for worker ingress, admission, clone, channel preparation and transfer-list enumeration. The outgoing call itself took 23.3 ms **within** the 63.1 ms. These wall times are not CPU times. Outbound spans also include message scheduling and possible processing before the passive listener. No inference about queueing before submission.

The owner interval was 1,658.8 ms between the tagged host barriers; the passive-listener interval in the underlying report was 1,655.6 ms. Do not add them. No draws, 102 existing clear callbacks, 306 ms nominal aggregate active budget, 20.5 ms inside frame callbacks. Upload staging was 1,213.9 ms, followed by 49.8 ms drain and 846.2 ms warmup. A loose upper overlap envelope of 1,210.9 ms falls to 845.6 ms for the centre creation spans alone. Neither figure is time that can necessarily be hidden.

All 1,756 centre-only groups were new, totalling 26,849,984 charged incoming bytes and 461.6 ms of setup. There were 693 outside groups, no mixed groups and no retained meshes. **1,050 centre groups reused an active material**. Of the 706 others, only 15 occupied the contiguous leading positions (784,248 bytes, 23.8 ms setup). The first group on the first crossing took 12.3 ms, beyond the 3 ms target. Excluding overshoot leaves 11 such groups / 8.3 ms. Even allowing shared materials, the setup-only estimates range from 691 groups / 154.2 ms (no overshoot) to 1,240 / 361.4 ms (post-step budget). Overshoot can worsen input delay and is not a goal.

## Decision

**Do not implement this strict overlap.** The work that fits without changing creation order, touching an active material or exceeding an active slice is too small to warrant provisional GPU ownership. A material identity hit does not prove a scene mutation; relaxing that exclusion would require a separate audit. Focus instead on the centre generation path.

Any implementation would have to keep the existing ticket, revision, signed centre, complete owner set, exact crop, geometry identity, order, transforms, mip charges and incoming allocation **once**. Provisional work must not alter the outgoing scene, ground, picks, shadows or origin. Release every new resource on cancellation, map change, failure, late owners, overlap failure or quality change. No motion before complete admission, shader readiness and atomic publication. A real change requires separate opposite-order pairs on the same pin, image and packet parity, and cancellation and memory tests; these traces by themselves cannot authorize a rollout.
