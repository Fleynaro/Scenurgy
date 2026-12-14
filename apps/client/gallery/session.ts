import { Telemetry } from "@scenurgy/telemetry";
import type { OperationObservation } from "@scenurgy/telemetry";
import { telemetryOptions } from "../diagnostics/telemetry-config";
import type { Output, Request, Result } from "./jobs";

interface Pending {
  readonly job: Request;
  readonly token: number;
  readonly receive: (result: Output) => void;
  cancelled: boolean;
  span?: Pick<OperationObservation, "finish">;
}

/** A bounded compressed cache. DOM elements own their own object URLs only while visible. */
export class ImageCache {
  private readonly images = new Map<string, Blob>();
  private bytes = 0;
  constructor(private readonly limit = 12 * 1024 * 1024) {}
  /** @param key - Pack, builder, preview type. @returns The most recently used image, if resident. */
  read(key: string) {
    const image = this.images.get(key);
    if (image) {
      this.images.delete(key);
      this.images.set(key, image);
    }
    return image;
  }
  /** @param key - Stable per session. @param image - Encoded poster or sprite sheet. */
  write(key: string, image: Blob) {
    this.bytes -= this.images.get(key)?.size ?? 0;
    this.images.delete(key);
    if (image.size > this.limit) return;
    this.bytes += image.size;
    this.images.set(key, image);
    for (const [old, blob] of this.images) {
      if (this.bytes <= this.limit && this.images.size <= 64) break;
      this.bytes -= blob.size;
      this.images.delete(old);
    }
  }
}
function cacheKey(request: Request) {
  return request.kind === "cover" || request.kind === "spin"
    ? request.kind + "/" + request.key
    : undefined;
}

/** A single catalog visit. Never retain a live GPU scene or built mesh on the grid.
 * A scrub preempts queued covers. A full build supersedes obsolete preview work. */
export class GallerySession {
  private worker: Worker | undefined;
  private serial = 0;
  private readonly cache = new ImageCache();
  private readonly pending: Pending[] = [];
  private active: Pending | undefined;
  private timeout: number | undefined;
  private readonly telemetry = new Telemetry("scenurgy.gallery", false, telemetryOptions());
  private closed = false;

  /** @returns A span for one explicit model prompt, with only its outcome recorded. */
  observePrompt(): OperationObservation {
    return this.telemetry.observe("gallery.model-prompt");
  }

  /** @returns A bounded trace for choosing a resident semantic part, not its identifier. */
  observeSelection(): OperationObservation {
    return this.telemetry.observe("gallery.part-inspection");
  }

  /** @param job - Exact read-only image address. @returns A resident image without queuing a worker. */
  readImage(job: { readonly kind: "cover" | "spin"; readonly key: string }) {
    return this.cache.read(job.kind + "/" + job.key);
  }

  /** @param job - Only requests with a visible consumer are queued.
   * @param receive - A result belonging to this exact request.
   * @returns Release the consumer and drop any still queued work. */
  request(job: Request, receive: (result: Output) => void): () => void {
    const lookup = cacheKey(job),
      image = lookup ? this.cache.read(lookup) : undefined;
    if (image && (job.kind === "cover" || job.kind === "spin")) {
      receive({ kind: job.kind, image });
      return () => {};
    }
    const next = { job, token: ++this.serial, receive, cancelled: false };
    if (job.kind === "cover") this.pending.push(next);
    else this.pending.unshift(next);
    if (job.kind === "build" && this.active?.cancelled) this.stop();
    this.pump();
    return () => {
      next.cancelled = true;
      const i = this.pending.indexOf(next);
      if (i >= 0) this.pending.splice(i, 1);
      // One active long bake may be inside a synchronous solver. Terminate
      // it before accepting a replacement to fence all obsolete frames.
      if (this.active === next && (job.kind === "motion" || job.kind === "range.open")) {
        this.stop();
        this.pump();
      }
    };
  }
  private stop() {
    this.worker?.terminate();
    this.worker = undefined;
    this.active?.span?.finish("cancelled", "Superseded");
    this.active = undefined;
    window.clearTimeout(this.timeout);
  }
  private pump() {
    if (this.active || this.closed) return;
    const task = this.pending.shift();
    if (!task) return;
    this.active = task;
    const span = this.telemetry.start("gallery." + task.job.kind);
    task.span = {
      finish: (outcome, reason, attributes) => {
        if (attributes) span.setAttributes(attributes);
        if (reason) span.setAttribute("scenurgy.reason", reason);
        this.telemetry.finish(span, outcome);
      },
    };
    try {
      if (!this.worker) {
        const worker = new Worker(new URL("./gallery.worker.ts", import.meta.url), {
          type: "module",
          name: "model-gallery",
        });
        worker.onmessage = (e: MessageEvent<Result>) => {
          if (this.active?.token === e.data.token) this.complete(e.data);
        };
        worker.onerror = () => {
          if (this.worker === worker) this.fail("Preview worker could not start.");
        };
        worker.onmessageerror = () => {
          if (this.worker === worker) this.fail("Could not read preview data.");
        };
        this.worker = worker;
      }
      this.timeout = window.setTimeout(() => {
        this.fail("Preview generation timed out.");
      }, 30000);
      this.worker.postMessage({
        ...task.job,
        token: task.token,
        trace: this.telemetry.inject(span),
      });
    } catch {
      this.fail("Preview worker unavailable.");
    }
  }
  private fail(error: string) {
    this.worker?.terminate();
    this.worker = undefined;
    this.complete({ kind: "error", error });
  }
  private complete(reply: Output) {
    const task = this.active;
    if (!task) return;
    window.clearTimeout(this.timeout);
    this.active = undefined;
    const key = cacheKey(task.job);
    if (key && "image" in reply) this.cache.write(key, reply.image);
    task.span?.finish(
      task.cancelled ? "cancelled" : reply.kind === "error" ? "error" : "ok",
      reply.kind,
      reply.kind === "build" ? { "gallery.triangles": reply.summary.triangles } : undefined,
    );
    if (!task.cancelled) task.receive(reply);
    this.pump();
  }
  /** Terminate even a synchronous builder that has not yielded yet. */
  dispose() {
    this.closed = true;
    this.pending.length = 0;
    this.stop();
    void this.telemetry.shutdown();
  }
}
