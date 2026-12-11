# Telemetry and deterministic replay integration tests

[Integration suite map](../README.md)

OTLP and trace boundaries plus the recorded echo-evidence replay cases. The replay CLI runs the same positive and deliberately failing oracle with a supplied report.

**Representative test:** [reproduce.test.ts](reproduce.test.ts). Run the group from the repository root with `npm run test:integration -- tests/integration/telemetry`.
