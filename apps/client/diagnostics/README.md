# Browser diagnostics

[Parent overview](../README.md)

Smoke probes exercise the actual worker, solver, asset and render boundaries without becoming a gameplay controller. Configuration owns the browser/worker telemetry export knobs; interval measurement is sampled and bounded.

**Entry point:** [telemetry-config.ts](telemetry-config.ts). The runtime notes explain the probe URL switches. The foundation Playwright suite exercises work correlation, cancellation and disposal.
