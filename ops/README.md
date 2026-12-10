# Local operations infrastructure

[Root](../README.md) · [Observability plan](../docs/IMPLEMENTATION_PLAN.md#17-observability)

[Observability](observability/README.md) contains an optional local-only development collector and Grafana stack. Runtime correctness does not depend on these containers. No external telemetry service is configured by default. Production hosting, credentials, access control, retention, quotas and redaction require an explicit deployment decision.
