# Local OpenTelemetry stack

[Operations](../README.md) · [Telemetry facade](../../packages/telemetry/README.md)

The [Compose file](compose.yaml) uses the upstream [Grafana LGTM development image](https://grafana.com/docs/opentelemetry/docker-lgtm/) pinned by version and digest. Its Collector receives OTLP/HTTP JSON on 4318; Tempo stores traces, Loki logs, and the provisioned metrics backend receives counters and histograms. Grafana listens on 3000. Only loopback ports are published; this is not a production or multi-user deployment.

From the repository root:

    docker compose -f ops/observability/compose.yaml up -d
    docker compose -f ops/observability/compose.yaml logs -f

Open http://127.0.0.1:3000 after the image reports readiness. Start Vite from the repo root with `VITE_SCENURGY_OTLP=1` in the environment (PowerShell: `$env:VITE_SCENURGY_OTLP = "1"; npm run dev`). The browser and its worker send only to the same-origin /otel/v1 signal routes; Vite forwards these fixed routes to localhost:4318. Production remains opt-in at build time and requires its own controlled proxy. No URL or diagnostic data comes from a director request.

Open /probe.html, complete the reference scene, click Measure and Release. In Grafana Explore, search Tempo by service name (scenurgy.client / scenurgy.worker), inspect the shared trace ID, search Loki for the operation logs, and query the operation count/duration instruments in the metrics data source. Attribute names are normalized by the selected backend. Trace IDs are never metric labels. Use an unavailable collector or HTTP 400 receiver to check diagnostic failure isolation; see [integration tests](../../tests/integration/telemetry/otlp.test.ts).

Stop and remove the disposable development stack with:

    docker compose -f ops/observability/compose.yaml down

Local container data is disposable unless explicitly configured otherwise. Do not expose these ports publicly. Actual Docker stack startup and physical-mobile overhead measurement remain pending in the authoring environment.
