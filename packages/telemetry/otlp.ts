import { SeverityNumber } from "@opentelemetry/api-logs";
import type { Logger } from "@opentelemetry/api-logs";
import type { Counter, Histogram } from "@opentelemetry/api";
import { OTLPLogExporter } from "@opentelemetry/exporter-logs-otlp-http";
import { OTLPMetricExporter } from "@opentelemetry/exporter-metrics-otlp-http";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { resourceFromAttributes } from "@opentelemetry/resources";
import { BatchLogRecordProcessor, LoggerProvider } from "@opentelemetry/sdk-logs";
import { MeterProvider, PeriodicExportingMetricReader } from "@opentelemetry/sdk-metrics";
import { BatchSpanProcessor } from "@opentelemetry/sdk-trace-base";
import type { LogLevel } from "./index";

/** Export configuration is trusted application configuration, never director input. */
export interface TelemetryOptions {
  /** Absolute base URL of a controlled OTLP/HTTP receiver, without /v1 signal suffix. */
  readonly otlpBaseUrl?: string;
  /** Root span sample probability in [0,1]; descendants follow the parent's sampling flag. */
  readonly sampleRate?: number;
}

/** All SDK instruments and owners for one opt-in execution realm. */
export interface OtlpSignals {
  /** Batch trace processor, owned by BasicTracerProvider after registration. */
  readonly traces: BatchSpanProcessor;
  /** Log provider owns its bounded processor. */
  readonly logs: LoggerProvider;
  /** Logger bound to the execution realm. */
  readonly logger: Logger;
  /** Metric provider owns the periodic exporter and its timer. */
  readonly metrics: MeterProvider;
  /** Low-cardinality count of completed operations. */
  readonly completed: Counter;
  /** Duration of completed operations in milliseconds. */
  readonly duration: Histogram;
}

/** Severity mapping preserves the semantic difference between trace and debug. */
export const severity: Readonly<Record<LogLevel, SeverityNumber>> = {
  trace: SeverityNumber.TRACE,
  debug: SeverityNumber.DEBUG,
  info: SeverityNumber.INFO,
  warn: SeverityNumber.WARN,
  error: SeverityNumber.ERROR,
};

/**
 * Validate the trusted endpoint and append the signal path. No URL from a
 * gameplay request is ever routed through this helper.
 * @param base - Absolute HTTP(S) receiver URL with no credentials/query/fragment.
 * @param signal - OTLP signal name.
 * @returns Absolute signal URL.
 */
export function signalUrl(base: string, signal: "traces" | "metrics" | "logs"): string {
  const url = new URL(base);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new TypeError("Invalid trusted OTLP receiver URL");
  }
  url.pathname = url.pathname.replace(/\/+$/, "") + "/v1/" + signal;
  return url.href;
}

/**
 * Construct the official OpenTelemetry exporters. Batches bound memory and
 * concurrency; a slow or unavailable receiver never participates in World logic.
 * @param service - Stable realm name (not a user/session identifier).
 * @param baseUrl - Explicit controlled collector endpoint.
 * @returns SDK owners, with one metric reader and one bounded processor per signal.
 */
export function createOtlpSignals(service: string, baseUrl: string): OtlpSignals {
  const resource = resourceFromAttributes({ "service.name": service, "service.version": "0.1.0" });
  const tracesUrl = signalUrl(baseUrl, "traces");
  const logsUrl = signalUrl(baseUrl, "logs");
  const metricsUrl = signalUrl(baseUrl, "metrics");
  // A finite timeout applies to HTTP requests and SDK flushing. Keep the queue
  // small because diagnostics must yield to the renderer under collector overload.
  const traces = new BatchSpanProcessor(new OTLPTraceExporter({
    url: tracesUrl, timeoutMillis: 2000, concurrencyLimit: 1,
  }), { maxQueueSize: 256, maxExportBatchSize: 32, scheduledDelayMillis: 1000, exportTimeoutMillis: 2500 });
  const logs = new LoggerProvider({ resource, processors: [
    new BatchLogRecordProcessor(new OTLPLogExporter({
      url: logsUrl, timeoutMillis: 2000, concurrencyLimit: 1,
    }), { maxQueueSize: 256, maxExportBatchSize: 32, scheduledDelayMillis: 1000, exportTimeoutMillis: 2500 }),
  ] });
  const metrics = new MeterProvider({ resource, readers: [
    new PeriodicExportingMetricReader({
      exporter: new OTLPMetricExporter({ url: metricsUrl, timeoutMillis: 2000, concurrencyLimit: 1 }),
      exportIntervalMillis: 5000, exportTimeoutMillis: 2500,
    }),
  ] });
  const meter = metrics.getMeter("scenurgy.operations");
  return {
    traces, logs, logger: logs.getLogger(service), metrics,
    completed: meter.createCounter("scenurgy.operation.count", { description: "Completed engine operations" }),
    duration: meter.createHistogram("scenurgy.operation.duration", { unit: "ms", description: "Engine operation latency" }),
  };
}
