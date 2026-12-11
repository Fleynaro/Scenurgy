import type { DurableId } from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";
import { planDetailDemand } from "./demand";
import type { DemandRefusal, DetailLimits, DetailRef, DetailUnit } from "./demand";

/** Independent consumers can share one exact output while inheriting the strongest urgency. */
export type DetailPriority = "required" | "visible" | "prefetch";
const priorities: Record<DetailPriority, number> = { required: 0, visible: 1, prefetch: 2 };

/** Measured output owned by the scheduler until every consumer has released it. */
export interface DetailResource<T> {
  /** Borrowed activation or CPU resource in the host's domain. */ readonly value: T;
  /** Actual retained resource bytes; host must honor the hard cap before allocating. */ readonly bytes: number;
}

/** Scope-captured host operations. No provider, geometry or renderer lives in this scheduler. */
export interface DetailHost<T> {
  /** @param id - Stable unit from the current authorized projection. @returns Verified descriptor or missing coverage. */
  lookup(id: DurableId): DetailUnit | undefined;
  /** @param unit - Exact detached descriptor. @param signal - Per-job fence. @param dependencies - Verified direct prerequisite resources pinned through this output’s retirement. @returns Independently validated resource at its declared readiness level. */
  load(
    unit: DetailUnit,
    signal: AbortSignal,
    dependencies: ReadonlyMap<DurableId, T>,
  ): Promise<DetailResource<T>>;
  /** Synchronous nonthrowing resource-owner callback. @param resource - Returned exactly once on rejection, retirement or final eviction. */
  dispose(resource: DetailResource<T>): void;
  /** @param phase - One aggregate lifecycle observation for an actual invocation. @returns Host-owned span. */
  observe?(phase: "generation.detail.prepare"): Pick<OperationObservation, "finish">;
}

/** One consumer, including its owned prerequisite references. Release when leaving its safe scope. */
export interface DetailLease<T> {
  /** Number of independently addressed units in the admitted closure, including prerequisites. */
  readonly units: number;
  /** Ready only after every requested unit and dependency is independently ready. */
  readonly ready: Promise<"Ready" | "Failed" | "Released">;
  /** @returns Whether the entire lease is still held and its resources are resident at this instant. */
  isReady(): boolean;
  /** @param ref - Exact requested unit or retained prerequisite. @returns Borrowed value while resident and still held by this lease. */
  read(ref: DetailRef): T | undefined;
  /** Drop only this consumer's demand; releasing twice is safe. */
  release(): void;
}

interface Entry<T> {
  /** Descriptor and generation-local identity fence. */ readonly unit: DetailUnit;
  /** Urgency references for all holders, not just the first consumer. */ readonly owners: Set<
    Demand<T>
  >;
  /** Live jobs/resources retaining this prerequisite even during delayed cancellation. */ pins: number;
  /** Actual input entries retained from dispatch through final disposal. */ readonly dependencies: Entry<T>[];
  /** A separate cancellation signal for each generation, including revisits. */ readonly controller: AbortController;
  /** Queued and running bytes remain reserved, resident bytes are measured. */ charge: number;
  /** Actual owned value once complete. */ resource?: DetailResource<T>;
  /** Only entries in the active map can become resident. */ state:
    | "queued"
    | "running"
    | "resident"
    | "failed"
    | "retired";
}
interface Demand<T> {
  /** Independent visibility/occupancy urgency. */ readonly priority: DetailPriority;
  /** Shared unit entries held by this demand. */ readonly entries: Map<DurableId, Entry<T>>;
  /** Idempotent native promise resolver; release also settles a waiting consumer. */ readonly finish: (
    value: "Ready" | "Failed" | "Released",
  ) => void;
}

/**
 * Scope-local, memory-bounded detail residency. Construct one instance per captured
 * World/timeline/catalog domain. Host F11 publication and protected recipe lookup
 * are separate from these leases, which acquire no durable authority.
 */
export class DetailResidency<T> {
  private readonly active = new Map<DurableId, Entry<T>>();
  private readonly demands = new Set<Demand<T>>();
  /** Prevent an equal-looking lease from a different World/timeline entering a handoff. */
  private readonly issued = new WeakSet<DetailLease<T>>();
  private running = 0;
  private units = 0;
  private charged = 0;
  private peak = 0;
  private residentBytes = 0;
  private peakResidentBytes = 0;
  private calls = 0;
  private scheduled = false;
  /** Scope retirement is final; shutdown completes only after late providers surrender their bytes. */
  private closing: Promise<void> | undefined;
  private finishClose: (() => void) | undefined;
  private readonly limits: DetailLimits;

  /** @param host - Scoped read/build/disposal boundary. @param limits - Positive hard bounds, copied for the entire scheduler lifetime. */
  public constructor(
    private readonly host: DetailHost<T>,
    limits: DetailLimits,
  ) {
    for (const value of [
      limits.maxBytes,
      limits.maxUnits,
      limits.maxLeases,
      limits.maxReads,
      limits.maxRunning,
    ])
      if (!Number.isSafeInteger(value) || value < 1)
        throw new RangeError("Invalid detail residency limits");
    this.limits = { ...limits };
  }

  /** @returns Exact aggregate counters; reserved bytes include in-flight releases until their provider settles. */
  public stats() {
    return {
      leases: this.demands.size,
      units: this.units,
      running: this.running,
      providerCalls: this.calls,
      chargedBytes: this.charged,
      peakChargedBytes: this.peak,
      residentBytes: this.residentBytes,
      peakResidentBytes: this.peakResidentBytes,
    };
  }

  /**
   * Reserve the complete dependency closure atomically. Two actors and a camera can
   * retain the same landing without starting a second provider or sharing release rights.
   * @param roots - Verified recipe references to materialize, never implicit children.
   * @param priority - Urgency inherited by every prerequisite.
   * @returns A demand lease, or a refusal which changes no work or ownership.
   */
  public acquire(
    roots: readonly DetailRef[],
    priority: DetailPriority,
  ): { readonly kind: "Leased"; readonly lease: DetailLease<T> } | DemandRefusal {
    if (this.closing !== undefined) return { kind: "Refused", reason: "RetiredScope" };
    if (this.demands.size >= this.limits.maxLeases)
      return { kind: "Refused", reason: "BudgetExceeded" };
    if (!Object.hasOwn(priorities, priority)) throw new RangeError("Invalid detail priority");
    const plan = planDetailDemand(roots, (id) => this.host.lookup(id), this.limits);
    if (plan.kind !== "Planned") return plan;
    let count = this.units,
      bytes = this.charged;
    for (const unit of plan.units) {
      const live = this.active.get(unit.id);
      if (live !== undefined) {
        // A pinned descriptor must keep its owner, frame and exact dependency
        // list even if a host changes its index without updating the recipe pin.
        const old = live.unit;
        if (
          old.recipe !== unit.recipe ||
          old.owner !== unit.owner ||
          old.frame !== unit.frame ||
          old.maxBytes !== unit.maxBytes ||
          old.requires.length !== unit.requires.length ||
          old.requires.some(
            (ref, index) =>
              ref.id !== unit.requires[index]?.id || ref.recipe !== unit.requires[index]?.recipe,
          )
        )
          return { kind: "Refused", reason: "IncompatibleRecipe" };
        continue;
      }
      if (++count > this.limits.maxUnits || unit.maxBytes > this.limits.maxBytes - bytes)
        return { kind: "Refused", reason: "BudgetExceeded" };
      bytes += unit.maxBytes;
    }

    let finish: Demand<T>["finish"] = () => {
      throw new Error("Missing lease resolver");
    };
    const ready = new Promise<"Ready" | "Failed" | "Released">((resolve) => {
      finish = resolve;
    });
    const demand: Demand<T> = { priority, entries: new Map(), finish };
    this.units = count;
    this.charged = bytes;
    this.peak = Math.max(this.peak, bytes);
    for (const unit of plan.units) {
      const entry = this.active.get(unit.id) ?? {
        unit,
        owners: new Set<Demand<T>>(),
        controller: new AbortController(),
        pins: 0,
        dependencies: [],
        charge: unit.maxBytes,
        state: "queued" as const,
      };
      entry.owners.add(demand);
      this.active.set(unit.id, entry);
      demand.entries.set(unit.id, entry);
    }
    this.demands.add(demand);
    this.schedule();
    const lease: DetailLease<T> = {
      units: demand.entries.size,
      ready,
      isReady: () =>
        this.demands.has(demand) &&
        [...demand.entries.values()].every((entry) => entry.state === "resident"),
      read: (ref) => {
        const entry = demand.entries.get(ref.id);
        return entry?.state === "resident" && entry.unit.recipe === ref.recipe
          ? entry.resource?.value
          : undefined;
      },
      release: () => {
        this.release(demand);
      },
    };
    this.issued.add(lease);
    return { kind: "Leased", lease };
  }

  /** @param lease - Candidate support lease. @returns Whether this scope issued the handle (including after release). */
  public owns(lease: DetailLease<T>): boolean {
    return this.issued.has(lease);
  }

  /**
   * Fence this World/timeline scope, release all consumers and retire outstanding work.
   * @returns A stable barrier that settles after even noncooperative providers return and dispose.
   */
  public close(): Promise<void> {
    if (this.closing !== undefined) return this.closing;
    this.closing = new Promise<void>((resolve) => {
      this.finishClose = resolve;
    });
    for (const demand of this.demands) this.release(demand);
    if (this.units === 0) this.finishClose?.();
    return this.closing;
  }

  /** @param demand - Consumer whose references are being dropped at the safe handoff. */
  private release(demand: Demand<T>): void {
    if (!this.demands.delete(demand)) return;
    demand.finish("Released");
    for (const entry of demand.entries.values()) {
      entry.owners.delete(demand);
      this.retireUnused(entry);
    }
    demand.entries.clear();
    this.schedule();
  }

  /**
   * Release a zero-reference unit and its pinned inputs without recursive teardown.
   * A retired worker may still read its inputs; only its completion releases their pins.
   * @param start - Entry whose consumer or dependent just released its reference.
   */
  private retireUnused(start: Entry<T>): void {
    const pending = [start];
    for (const entry of pending) {
      if (entry.owners.size !== 0 || entry.pins !== 0 || entry.state === "retired") continue;
      this.active.delete(entry.unit.id);
      const previous = entry.state;
      entry.state = "retired";
      if (previous === "running") {
        entry.controller.abort();
        continue;
      }
      if (entry.resource !== undefined) {
        this.residentBytes -= entry.resource.bytes;
        this.host.dispose(entry.resource);
        delete entry.resource;
      }
      this.units--;
      this.charged -= entry.charge;
      for (const input of entry.dependencies) {
        input.pins--;
        pending.push(input);
      }
      entry.dependencies.length = 0;
    }
  }

  /** Batch synchronous lease changes and never block the worker on a dependency. */
  private schedule(): void {
    if (this.scheduled) return;
    this.scheduled = true;
    queueMicrotask(() => {
      this.scheduled = false;
      this.pump();
    });
  }

  /** Dispatch bounded ready producers in urgency order, then settle consumers of completed output. */
  private pump(): void {
    const ready: { entry: Entry<T>; priority: number }[] = [];
    for (const entry of this.active.values()) {
      if (entry.state !== "queued") continue;
      if (!entry.unit.requires.every((ref) => this.active.get(ref.id)?.state === "resident"))
        continue;
      let priority = priorities.prefetch;
      for (const owner of entry.owners) priority = Math.min(priority, priorities[owner.priority]);
      ready.push({ entry, priority });
    }
    ready.sort((a, b) => a.priority - b.priority || (a.entry.unit.id < b.entry.unit.id ? -1 : 1));
    for (const { entry } of ready) {
      if (this.running >= this.limits.maxRunning) break;
      if (entry.state !== "queued") continue; // A synchronous host callback may have released another lease.
      this.running++;
      entry.state = "running";
      void this.prepare(entry);
    }
    for (const demand of this.demands) {
      const entries = [...demand.entries.values()];
      if (entries.some((entry) => entry.state === "failed")) demand.finish("Failed");
      else if (entries.every((entry) => entry.state === "resident")) demand.finish("Ready");
    }
  }

  /** @param entry - Exact generation token. A stale result must never activate a successor with the same unit ID. */
  private async prepare(entry: Entry<T>): Promise<void> {
    const inputs = new Map<DurableId, T>();
    for (const ref of entry.unit.requires) {
      if (inputs.has(ref.id)) continue;
      const source = this.active.get(ref.id);
      if (source?.state !== "resident" || source.resource === undefined)
        throw new Error("Missing ready detail input");
      source.pins++;
      entry.dependencies.push(source);
      inputs.set(ref.id, source.resource.value);
    }
    let observation: Pick<OperationObservation, "finish"> | undefined;
    try {
      observation = this.host.observe?.("generation.detail.prepare");
    } catch {
      /* Diagnostics cannot steal a worker slot. */
    }
    let reason: "Ready" | "Failed" | "Retired" = "Failed";
    try {
      // Bytes for the job are already charged. A provider must enforce its
      // reservation before allocation; reject oversized or malformed output on receipt as well.
      if (entry.controller.signal.aborted) {
        reason = "Retired";
        return;
      }
      this.calls++;
      const resource = await this.host.load(entry.unit, entry.controller.signal, inputs);
      if (entry.state === "retired") {
        this.host.dispose(resource);
        reason = "Retired";
        return;
      }
      if (
        !Number.isSafeInteger(resource.bytes) ||
        resource.bytes < 0 ||
        resource.bytes > entry.charge
      ) {
        this.host.dispose(resource);
        // A host disposal callback may synchronously release the final lease.
        if (this.active.get(entry.unit.id) !== entry) reason = "Retired";
        else entry.state = "failed";
        return;
      }
      this.charged += resource.bytes - entry.charge;
      entry.charge = resource.bytes;
      this.residentBytes += resource.bytes;
      this.peakResidentBytes = Math.max(this.peakResidentBytes, this.residentBytes);
      entry.resource = resource;
      entry.state = "resident";
      reason = "Ready";
    } catch {
      if (entry.state === "retired") reason = "Retired";
      else entry.state = "failed";
    } finally {
      this.running--;
      if (entry.state === "retired" || entry.state === "failed") {
        this.charged -= entry.charge;
        entry.charge = 0;
        if (entry.state === "retired") this.units--;
        for (const source of entry.dependencies) {
          source.pins--;
          this.retireUnused(source);
        }
        entry.dependencies.length = 0;
      }
      if (this.units === 0) this.finishClose?.();
      this.schedule();
      try {
        observation?.finish(
          reason === "Retired" ? "cancelled" : reason === "Ready" ? "ok" : "error",
          reason,
          {
            "scenurgy.detail.provider_calls": this.calls,
            "scenurgy.detail.charged_bytes": this.charged,
            "scenurgy.detail.resident_bytes": this.residentBytes,
            "scenurgy.detail.peak_charged_bytes": this.peak,
            "scenurgy.detail.peak_resident_bytes": this.peakResidentBytes,
          },
        );
      } catch {
        /* A failed exporter cannot resurrect or discard a resource. */
      }
    }
  }
}
