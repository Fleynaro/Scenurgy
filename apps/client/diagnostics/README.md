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
