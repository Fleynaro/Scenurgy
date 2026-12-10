import { ROOT_CONTEXT, SpanStatusCode, trace } from "@opentelemetry/api";
import type { Attributes, Context, Span } from "@opentelemetry/api";
import { W3CTraceContextPropagator } from "@opentelemetry/core";
import { BasicTracerProvider, BatchSpanProcessor, ConsoleSpanExporter } from "@opentelemetry/sdk-trace-base";

/** Serializable W3C carrier; deliberately excludes request data and arbitrary baggage. */
export interface TraceCarrier {
  /** W3C traceparent header, when a valid span is present. */
  readonly traceparent?: string;
  /** Optional W3C vendor state. */
  readonly tracestate?: string;
}

/** Diagnostic verbosity; logs are not authoritative domain events. */
export type LogLevel = "debug" | "info" | "warn" | "error";

/** Correlates bounded operation logs with explicitly passed span contexts. */
export class Telemetry {
  private readonly provider: BasicTracerProvider;
  private readonly propagator = new W3CTraceContextPropagator();
  private readonly tracer;
  private readonly debug: boolean;

  /**
   * Create an isolated provider per execution realm. Explicit context avoids relying
   * on an implicit browser context manager across asynchronous worker boundaries.
   * @param service - Low-cardinality instrumentation scope.
   * @param debug - Enables bounded console span export and detailed diagnostic logs.
   */
  public constructor(service: string, debug: boolean) {
    this.debug = debug;
    this.provider = new BasicTracerProvider({
      spanProcessors: debug
        ? [new BatchSpanProcessor(new ConsoleSpanExporter(), { maxQueueSize: 256, maxExportBatchSize: 32 })]
        : [],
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
    return this.tracer.startSpan(name, { attributes }, parent);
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
    if (level === "debug" && !this.debug) return;
    const { traceId, spanId } = span.spanContext();
    console[level]({ event, traceId, spanId });
  }

  /**
   * Close an operation on all terminal paths; avoid leaking spans on rejection.
   * @param span - Caller-owned span.
   * @param outcome - Stable outcome classification.
   */
  public finish(span: Span, outcome: "ok" | "error" | "cancelled"): void {
    span.setAttribute("scenurgy.outcome", outcome);
    span.setStatus({ code: outcome === "error" ? SpanStatusCode.ERROR : SpanStatusCode.OK });
    span.end();
  }

  /** Flush buffered diagnostics and release the provider; export failure is non-fatal. */
  public async shutdown(): Promise<void> {
    try { await this.provider.shutdown(); } catch { console.warn("Telemetry shutdown failed"); }
  }
}
