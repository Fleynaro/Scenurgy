# Telemetry

[Packages](../README.md) · [Observability plan](../../docs/IMPLEMENTATION_PLAN.md#17-observability)

The [facade](index.ts) owns one OpenTelemetry provider per realm. Explicit W3C parent carriers cross worker boundaries; stable operation names and structured correlated logs are diagnostic only. Debug console export is bounded by a batch queue, production keeps tracing context without console export, and shutdown catches exporter errors. Every caller owns its span and must finish on all terminal paths. The [integration test](../../tests/integration/trace.test.ts) checks cross-provider trace IDs; the browser probe exercises actual worker transport. OTLP collector, metrics, sampling configuration, privacy and overload tests remain pending. No promise of non-blocking export has been verified yet.
