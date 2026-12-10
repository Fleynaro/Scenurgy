# Browser client foundation

[Applications](../README.md) · [Stage 1](../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md)

The [entry](main.ts) boots a reference scene and submits the [worker probe](worker-probe.ts) through the [shared compute owner](compute-browser.ts), using the public telemetry package. [Scene initialization](scene-probe.ts) owns the WebGL engine, camera, PBR swatches, Havok plugin and explicit body aggregates. Disposal stops the render loop and releases scene resources and the worker. The [task protocol](echo-protocol.ts) validates the echo payload in both directions. The [worker](echo.worker.ts) extracts the parent span and finishes each task separately.

Run `npm run dev` from root. The [browser fixture](../../tests/browser/foundation.spec.ts) checks readiness, trace correlation, the worker's lifetime and explicit cleanup. It captures an image for review. The reference workload reports a bounded failure if Havok cannot start. Physical mobile profiling, generated content and optical queries remain pending.

The [compute pool](compute-pool.ts) starts one worker on demand and retains it across tasks. It bounds admitted job count, declared byte reservations and transferable buffer count. A queue orders ready work by urgency and stable key. The [outer protocol](compute-protocol.ts) validates the version and dispatch ID independently of the task payload. The worker owns transferred inputs after dispatch. A retired slot remains occupied until a terminal response or watchdog recovery, and the caller's promise rejects immediately. A worker error or watchdog clears the realm before later queued jobs start a replacement. Replies from old realms and duplicate dispatch IDs cannot become task evidence. [Deterministic transport tests](../../tests/unit/compute-pool.test.ts) drive replies, cancellation and timeouts without sleeps. This worker currently supports the reference task. Specialist operations and continuations, output accounting and World attempt fencing remain open.

[Performance probe](performance-probe.ts) stores a fixed ring of recent frame intervals and aggregates browser long tasks; diagnostics are sampled on demand, not on every frame. Worker cancellation uses the client AbortSignal, and a 4 KiB buffer is transferred both ways to check actual structured-clone ownership. The physical contact oracle is exercised in the browser fixture.

The shell imports the renderer dynamically after validation and the traced worker. The reference renderer uses specific Babylon module imports to reduce startup cost; the actual bundle and runtime must be measured rather than inferred from the import graph.

The renderer selects a right-handed frame before scene creation. The frame report now includes estimated FPS and P99 alongside P95. `npm run test:perf` exercises deterministic ring tests and the reference browser workload; it cannot certify G24 without the full physical route.

The cold [player menu](index.html) uses native DOM [controls](shell.ts) and shared neutral [vector tokens](shell.css), with no Babylon dependency until navigation to [the probe](probe.html). The settings dialog preserves keyboard focus and stores only validated cosmetic preferences. World features are explicitly unavailable. [Studio](../studio/README.md) is a separate build entry and not imported by the player. The fixture uses actual shadow mapping for contact readability; new captures require inspection.

The traced worker now computes the canonical seed digest through the public contracts package; the main realm compares it and Playwright independently checks the exact SHA-256 using Node. The 32-bit transport fixture is not the World seed format.

The latest [verified capture](../../docs/STAGE_1_IMPLEMENTATION_STATUS.md#verified-code-candidate-9f2f583--gui-otlp-and-deterministic-contracts) includes a visible contact shadow, matching dev/production PNGs, a desktop action inside the viewport, and a 360px high-contrast mobile-emulated menu. These are reviewed fixture results, not final generator or physical-device performance evidence.
