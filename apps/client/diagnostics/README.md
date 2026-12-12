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
