# Browser diagnostics

[Parent overview](../README.md)

[ProbeScreen](ProbeScreen.tsx) starts [boot](../main.ts) with the current route's abort signal. An unmount retires its worker and any active renderer, including a late installation. The terrain demo shares the [player viewport](../player/FlightViewport.tsx). [Studio](../../studio/main.ts) starts its diagnostic view explicitly outside the player navigation tree.

Smoke probes exercise the actual worker, solver, asset and render boundaries without becoming a gameplay controller. Configuration owns the browser/worker telemetry export knobs; interval measurement is sampled and bounded.

**Entry point:** [telemetry-config.ts](telemetry-config.ts). The runtime notes explain the probe URL switches. The foundation Playwright suite exercises work correlation, cancellation and disposal.

[Traversal timing](traversal-timing.ts) accumulates an ordinary journey on a single monotonic clock:
accepted input to first usable view, ordered checkpoints, elapsed time, overlapping readiness
holds through the first safe advance, and predeclared save/restore stops. It rejects interrupted
foreground evidence, incomplete routes, slower input, and impossible checkpoint timing. Only
once-per-run aggregates enter OpenTelemetry. The recorder needs independent input and spatial
observers; it does not create them, choose or attest hardware, report thermal behavior, or close
[the physical G24 requirement](../../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md#entry-and-traversal-timing).
Run `npx vitest run tests/unit/traversal-timing.test.ts` for clock and wait-union controls.

The [desktop negative rehearsal](../../../tests/browser/site-ground-rehearsal.spec.ts)
opts into [read-only ground submissions](ground-samples.ts) by placing
`data-measure-ground` on the viewport **before** launching the World. It holds
ordinary input at the local survey edge and then retreats; a drawn frame is
not evidence of travel across the signed boundary. The [in-page observer](ground-intervals.ts)
records ordered native steps, support and every CPU submission interval
(idle, travel, hold through first progress, retreat), not the last 240.
Storage is five fixed 4,097-counter histograms, at most 128 checkpoint times
and three attempts per submission. Percentiles use 1 ms upper bins; overflow
past 4,095 ms has no numeric percentile estimate. See the
[clock controls](../../../tests/unit/ground-intervals.test.ts) for long-tail,
continuous-stall and invalid-observation cases. This run neither presents
a completed signed walk nor measures GPU delivery, phone throughput,
save/restore continuity, thermal behavior or physical-device G24.

For the [signed positive control](../../../tests/browser/site-ground-window.spec.ts),
the observer also cross-checks the rendered camera against the real local
capsule, the first eight measured support changes and the physical projection
stamp. A changed origin must reproduce **exactly** by subtracting the two
origins before translating the prior native X/Z, then unwrapping the new
local position. This can differ by one binary64 unit from the old logical
number but earns no travel. There is no horizontal drift budget. A stationary
remeasurement must stay within the controller’s existing 10 µm height budget.
The phase breakdown separates initial preparation and window holds from
waiting for explicit consent, no-input intervals and other refusals. Durations
are CPU submission wall intervals, not isolated worker timings.

The same westbound walking control records fresh and cold journeys. A
separate cold 3.8 m northbound survey changes seed, orientation, permit
and contact owner. Each foreground run reports its **own** whole ledger
plus the [reservation ceiling](../rendering/site/README.md#grounded-delivery-budget)
at return, before closing its lease. Do not average these routes or
subtract waiting frames when comparing implementations.

## Physical Android bring-up before G24

The smallest existing reference is the westbound [ordinary signed walk](../../../tests/browser/ground-control.ts), not the full G24 route. If a phone owner runs it later, use a pinned production build served on loopback (`npm run build`, then `npm run preview`). With an independently authorized USB-debugging connection, `adb reverse tcp:4173 tcp:4173` lets Android Chrome open `http://127.0.0.1:4173/world.html?type=site` on the same local preview. An installed cloud browser, desktop viewport or desktop shader profile is not an Android device result. No public Vite listener or translation credentials are needed.

- Pin the full source revision, dependency and production build hashes, actual catalog/pack lock, device model and SoC/RAM, OS and browser version, viewport/DPR, quality and cache state. Record the configured worker limit and the actual thread count separately. The [browser pool](../compute/compute-browser.ts) chooses a second slot on sufficiently large reported CPU/memory tiers; there is no shipped way to pin it to one on every phone. Playwright's own runner-worker count is not this setting.
- Use seed **127**, a **15 × 15** Site survey at **4.3 m** pitch, relief **1.2**, vegetation **0.4**, no rivers/lakes, and the exact authored west road and one-floor housing constraint in [`draftRoad`](../../../tests/browser/ground-control.ts). In Director JSON, start from the ordinary generated draft and retain its fresh World and command identity; do not replay a prior test identity into another World.
- In the ordinary viewport use **Walk on ground → Prepare road → Continue on foot**. The westward leg uses **Walk back** on the touch pad, and the eastward return uses **Walk forward**, without changing the heading. The pinned checkpoints are **4.2, 8.4 and 11.2 m**, with the outbound trial continuing beyond **15.3 m**. Confirm actual native support changes from `survey:land` to `frontier:-1:0` and returns through the same crossing, rather than replacing that leg with spectator flight. Save and cold Continue on the same origin and repeat; preserve separate reports.
- The existing browser observer is keyboard-only: it independently witnesses trusted W/S events, not touch press/pointer capture/cancel. Its `entryMs` runs from the Generate click to the later first walking submission, so it also includes manual time to enter walking. Neither value is a device pass. A phone verifier must independently correlate trusted touch holds with native ticks, distinguish accepted generation from a click that exits at validation, and time the first usable presented yet supported view separately from manual interaction. A CPU submission is not a measured GPU presentation.

The [release workload](../../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md#mobile-performance-contract-mandatory) is larger than this bring-up. Before scoring, pin the ordered route and native support checkpoints (river-town, forest/unloaded boundaries, house, cave and LOD), commanded speed, run count, valid stop points and numeric limits. Exercise real background generation, optical queries, bounded damage and UI07, without dropping the hard contact or route checks. Keep the app foreground for at least ten minutes after warm-up; record cold/warm entry separately, complete each route, show cumulative and longest holds through the first legal advance, input and frame/long-task tails, CPU/available GPU measures, queue/transfer/activation work, eviction plateau and early/late thermal trends. Keep oversized/slow/fault-injection controls separate; unsupported device metrics are unknown, not zero.

Preserve one evidence artifact plus its exact build/profile provenance for `generation/G24/physical-mobile`. The [release preflight](../../../tools/stage1/README.md#what-keeps-a-candidate-pending) currently lacks physical-report authority; a matching local report hash or a completed desktop control cannot close this gate.
