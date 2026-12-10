import { ROOT_CONTEXT, SpanStatusCode, trace } from "@opentelemetry/api";
import type { Attributes, Context, Span } from "@opentelemetry/api";
import { W3CTraceContextPropagator } from "@opentelemetry/core";
import { BasicTracerProvider, BatchSpanProcessor, ConsoleSpanExporter, ParentBasedSampler, TraceIdRatioBasedSampler } from "@opentelemetry/sdk-trace-base";
import type { SpanProcessor } from "@opentelemetry/sdk-trace-base";
import { resourceFromAttributes } from "@opentelemetry/resources";
import { createOtlpSignals, severity } from "./otlp";
import type { OtlpSignals, TelemetryOptions } from "./otlp";
export type { TelemetryOptions } from "./otlp";

/** Serializable W3C carrier; deliberately excludes request data and arbitrary baggage. */
export interface TraceCarrier {
  /** W3C traceparent header, when a valid span is present. */
  readonly traceparent?: string;
  /** Optional W3C vendor state. */
  readonly tracestate?: string;
}

/** Diagnostic verbosity; logs are not authoritative domain events. */
export type LogLevel = "trace" | "debug" | "info" | "warn" | "error";

/** Minimal structural diagnostic span for dependency-free callers. */
export interface OperationObservation {
  /** @param name - Stable child operation name. @returns Explicitly parented observation. */
  child(name: string): OperationObservation;
  /**
   * @param outcome - Terminal outcome.
   * @param reason - Bounded host-owned classification.
   * @param attributes - Bounded summary data for the span; never metric dimensions.
   */
  finish(outcome: "ok" | "error" | "cancelled", reason?: string, attributes?: Attributes): void;
}

/** Correlates bounded operation logs with explicitly passed span contexts. */
export class Telemetry {
  private readonly provider: BasicTracerProvider;
  private readonly propagator = new W3CTraceContextPropagator();
  private readonly tracer;
  private readonly debug: boolean;
  private readonly signals: OtlpSignals | undefined;
  // Weak ownership prevents abandoned spans from accumulating diagnostic state.
  private readonly active = new WeakMap<Span, { readonly name: string; readonly started: number }>();
  private shutdownPromise: Promise<void> | undefined;

  /**
   * Create an isolated provider per execution realm. Explicit context avoids relying
   * on an implicit browser context manager across asynchronous worker boundaries.
   * @param service - Low-cardinality instrumentation scope.
   * @param debug - Enables bounded console span export and detailed diagnostic logs.
   * @param options - Opt-in trusted collector endpoint and trace sampling.
   */
  public constructor(service: string, debug: boolean, options: TelemetryOptions = {}) {
    this.debug = debug;
    const rate = options.sampleRate ?? 1;
    if (!Number.isFinite(rate) || rate < 0 || rate > 1) throw new RangeError("Invalid trace sample rate");
    this.signals = options.otlpBaseUrl === undefined ? undefined : createOtlpSignals(service, options.otlpBaseUrl);
    const processors: SpanProcessor[] = [];
    if (debug) processors.push(new BatchSpanProcessor(new ConsoleSpanExporter(), { maxQueueSize: 256, maxExportBatchSize: 32 }));
    if (this.signals !== undefined) processors.push(this.signals.traces);
    this.provider = new BasicTracerProvider({
      resource: resourceFromAttributes({ "service.name": service, "service.version": "0.1.0" }),
      sampler: new ParentBasedSampler({ root: new TraceIdRatioBasedSampler(rate) }),
      spanProcessors: processors,
    });
    this.tracer = this.provider.getTracer(service);
  }

  /**
   * Start an operation under an explicit parent; caller must finish in finally.
   * @param name - Stable operation name, never an ID.
   * @param attributes - Bounded diagnostic attributes.
   * @param parent - Explicit context, or root for independent work.
   * @returns A live span owned by the caller.
   */
  public start(name: string, attributes: Attributes = {}, parent: Context = ROOT_CONTEXT): Span {
    const span = this.tracer.startSpan(name, { attributes }, parent);
    this.active.set(span, { name, started: performance.now() });
    return span;
  }

  /**
   * Bridge pure domain instrumentation ports to the actual SDK. Callers must
   * provide stable phase names and low-cardinality reason classifications.
   * @param name - Root operation name.
   * @param parent - Explicit parent context.
   * @returns Diagnostic observation; no raw request is accepted here.
   */
  public observe(name: string, parent: Context = ROOT_CONTEXT): OperationObservation {
    const span = this.start(name, {}, parent);
    return {
      child: (childName) => this.observe(childName, trace.setSpan(ROOT_CONTEXT, span)),
      finish: (outcome, reason, attributes) => {
        try {
          if (attributes !== undefined) span.setAttributes(attributes);
          if (reason !== undefined) span.setAttribute("scenurgy.reason", reason);
          this.log(outcome === "error" ? "warn" : "debug", "operation." + outcome, span);
        } finally {
          // Close the span even if a console or log exporter throws.
          this.finish(span, outcome);
        }
      },
    };
  }

  /**
   * Serialize only standard tracing headers for a worker message.
   * @param span - Parent span to propagate.
   * @returns A structured-clone-compatible carrier.
   */
  public inject(span: Span): TraceCarrier {
    const carrier: Record<string, string> = {};
    this.propagator.inject(trace.setSpan(ROOT_CONTEXT, span), carrier, {
      set: (target: Record<string, string>, key: string, value: string) => { target[key] = value; },
    });
    return carrier;
  }

  /**
   * Read a remote parent without sharing SDK objects between realms.
   * @param carrier - Validated wire headers.
   * @returns Parent context; invalid headers yield a root context.
   */
  public extract(carrier: TraceCarrier): Context {
    return this.propagator.extract(ROOT_CONTEXT, carrier, {
      keys: (source: TraceCarrier) => Object.keys(source),
      get: (source: TraceCarrier, key: string) => key === "traceparent" ? source.traceparent : key === "tracestate" ? source.tracestate : undefined,
    });
  }

  /**
   * Emit one bounded structured diagnostic record.
   * @param level - Severity.
   * @param event - Stable event name.
   * @param span - Associated operation.
   */
  public log(level: LogLevel, event: string, span: Span): void {
    if ((level === "debug" || level === "trace") && !this.debug) return;
    const { traceId, spanId } = span.spanContext();
    console[level === "trace" ? "debug" : level]({ event, traceId, spanId });
    this.signals?.logger.emit({
      context: trace.setSpan(ROOT_CONTEXT, span),
      severityNumber: severity[level], severityText: level.toUpperCase(), body: event,
    });
  }

  /**
   * Close an operation on all terminal paths; avoid leaking spans on rejection.
   * @param span - Caller-owned span.
   * @param outcome - Stable outcome classification.
   */
  public finish(span: Span, outcome: "ok" | "error" | "cancelled"): void {
    const operation = this.active.get(span);
    if (operation === undefined) return; // Finish is idempotent and realm-owned.
    this.active.delete(span);
    const labels = { operation: operation.name, outcome };
    try {
      span.setAttribute("scenurgy.outcome", outcome);
      span.setStatus({ code: outcome === "error" ? SpanStatusCode.ERROR : SpanStatusCode.OK });
      // Never use trace IDs, world IDs, seeds or user input as metric labels.
      this.signals?.completed.add(1, labels);
      this.signals?.duration.record(performance.now() - operation.started, labels);
    } finally {
      // Optional metric recorders do not own the lifetime of a trace span.
      span.end();
    }
  }

  /**
   * Flush buffered diagnostics for explicit test/diagnostic barriers only.
   * @returns Whether every SDK provider resolved its flush without rejection.
   */
  public async flush(): Promise<boolean> {
    const tasks = [this.provider.forceFlush()];
    if (this.signals !== undefined) tasks.push(this.signals.logs.forceFlush(), this.signals.metrics.forceFlush());
    const results = await Promise.allSettled(tasks);
    return results.every((result) => result.status === "fulfilled");
  }

  /** Release every provider exactly once; receiver failure must not throw into gameplay. */
  public shutdown(): Promise<void> {
    if (this.shutdownPromise === undefined) {
      const tasks = [this.provider.shutdown()];
      if (this.signals !== undefined) tasks.push(this.signals.logs.shutdown(), this.signals.metrics.shutdown());
      this.shutdownPromise = Promise.allSettled(tasks).then((results) => {
        if (results.some((result) => result.status === "rejected")) console.warn("Telemetry shutdown failed");
      });
    }
    return this.shutdownPromise;
  }
}
