# Browser client foundation

[Applications](../README.md) · [Stage 1](../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md)

The [entry](main.ts) boots a reference scene and a single-flight [worker probe](worker-probe.ts), using the public telemetry package. [Scene initialization](scene-probe.ts) owns the WebGL engine, camera, PBR swatches, Havok plugin and explicit body aggregates; disposal stops the loop and releases native resources. No logical World or content provider is implemented here. The [wire protocol](echo-protocol.ts) validates both directions, and [worker](echo.worker.ts) extracts the parent span and flushes before termination.

Run npm run dev from root. The browser fixture in [tests](../../tests/browser/foundation.spec.ts) checks readiness, trace correlation and explicit cleanup, and captures an image. The image requires human/agent review. The smoke uses a finite timeout and intentionally fails instead of silently falling back if Havok cannot start. Mobile profiling, a persistent pool, optical queries, real geometry and the player menu remain pending.

[Performance probe](performance-probe.ts) stores a fixed ring of recent frame intervals and aggregates browser long tasks; diagnostics are sampled on demand, not on every frame. Worker cancellation uses the client AbortSignal, and a 4 KiB buffer is transferred both ways to check actual structured-clone ownership. The physical contact oracle is exercised in the browser fixture.

The shell imports the renderer dynamically after validation and the traced worker. The reference renderer uses specific Babylon module imports to reduce startup cost; the actual bundle and runtime must be measured rather than inferred from the import graph.

The renderer selects a right-handed frame before scene creation. The frame report now includes estimated FPS and P99 alongside P95. `npm run test:perf` exercises deterministic ring tests and the reference browser workload; it cannot certify G24 without the full physical route.

The cold [player menu](index.html) uses native DOM [controls](shell.ts) and shared neutral [vector tokens](shell.css), with no Babylon dependency until navigation to [the probe](probe.html). The settings dialog preserves keyboard focus and stores only validated cosmetic preferences. World features are explicitly unavailable. [Studio](../studio/README.md) is a separate build entry and not imported by the player. The fixture uses actual shadow mapping for contact readability; new captures require inspection.

The traced worker now computes the canonical seed digest through the public contracts package; the main realm compares it and Playwright independently checks the exact SHA-256 using Node. The 32-bit transport fixture is not the World seed format.

The latest [verified capture](../../docs/STAGE_1_IMPLEMENTATION_STATUS.md#verified-code-candidate-9f2f583--gui-otlp-and-deterministic-contracts) includes a visible contact shadow, matching dev/production PNGs, a desktop action inside the viewport, and a 360px high-contrast mobile-emulated menu. These are reviewed fixture results, not final generator or physical-device performance evidence.
