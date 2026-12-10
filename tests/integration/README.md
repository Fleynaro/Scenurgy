# Integration tests

[Tests](../README.md) · [Telemetry](../../packages/telemetry/README.md)

[Trace test](trace.test.ts) checks actual OpenTelemetry provider correlation with a serialized parent. Run npm run test:integration. The real worker boundary is tested in Playwright, not simulated here.
