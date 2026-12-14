# Browser diagnostics

[Browser client](../README.md) · [Compute transport](../compute/README.md)

[Engine preview](ProbeScreen.tsx) boots one reference scene on demand.
[Worker probe](worker-probe.ts) performs a real echo with trace correlation
and an owned transferred buffer. [Scene probe](scene-probe.ts) checks the
native Babylon/Havok, PBR, capsule and ray setup. The release button, route
navigation and document lifetime all dispose the same lease. **Measure
probe** reads the active reference; no generated map or persistent World
is needed.

[Performance](performance-probe.ts) measures foreground CPU frame intervals
without assuming presentation completion or profiling GPU time.
[Traversal timing](traversal-timing.ts) gives motion hosts a bounded sample
per lifetime. [Telemetry configuration](telemetry-config.ts) exposes
optional browser signal endpoints and scalar diagnostics, not private
map text or live geometry.

The [world editor](../generation/README.md) reports its native page
loads, geometry transfer and scene readiness separately. An isolated
probe or software Chromium can validate behavior and timing methodology,
not certify hardware or a mobile frame budget.
