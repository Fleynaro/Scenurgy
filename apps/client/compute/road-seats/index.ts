import type { Telemetry, TraceCarrier } from "@scenurgy/telemetry";
import type { ComputePool } from "../compute-pool";
import {
  decodeRoadSeatRows,
  encodeRoadSeats,
  roadSeatPacketHash,
  roadSeatReserveBytes,
  type RoadSeatBatch,
  type RoadSeatRows,
  type RoadSeatWork,
} from "./wire";

export type PrepareRoadSeats = (
  batch: RoadSeatBatch,
  signal: AbortSignal,
  current: () => boolean,
) => Promise<RoadSeatRows>;

/** Borrow the active Site queue without claiming another slot or realm for
 * the view. The caller's exact source-issue predicate is never serialized.
 * @param pool - Common host queue. @param telemetry - Host observability.
 * @param trace - Parent read. @param portable - Explicitly borrow available
 * capacity for stateless inputs, including on a one-worker host. */
export function workerRoadSeats(
  pool: Pick<ComputePool, "submit">,
  telemetry: Telemetry,
  trace: TraceCarrier,
  /** Opt into a second realm only for independent detached source crops. */
  portable?: true,
): PrepareRoadSeats {
  return async (batch, signal, current) => {
    const check = () => {
      signal.throwIfAborted();
      if (!current()) throw Error("Retired road seat preparation");
    };
    const span = telemetry.start("road-seats.dispatch", {}, telemetry.extract(trace));
    let done = false;
    try {
      check();
      const feet = batch.feet.length,
        caps = batch.capsMm.length;
      const packet = encodeRoadSeats(batch);
      const hash = await roadSeatPacketHash(packet);
      const child = telemetry.inject(span);
      const input: RoadSeatWork = {
        kind: "road-seats.work",
        version: 1,
        packet,
        hash,
        trace: child,
      };
      check();
      const rows = await pool.submit({
        key: "road-seats.measure",
        priority: 0,
        input,
        transfer: [packet],
        reserveBytes: roadSeatReserveBytes,
        signal,
        ...(portable && { portable }),
        observe: () => telemetry.observe("compute.dispatch", telemetry.extract(child)),
        decode(v) {
          check();
          if (
            typeof v !== "object" ||
            v === null ||
            !("kind" in v) ||
            v.kind !== "road-seats.result" ||
            !("version" in v) ||
            v.version !== 1 ||
            !("traceId" in v) ||
            v.traceId !== span.spanContext().traceId ||
            !("hash" in v) ||
            v.hash !== hash ||
            !("rows" in v)
          )
            throw Error("Uncorrelated road seat result");
          return decodeRoadSeatRows(v.rows, feet, caps);
        },
      });
      check();
      done = true;
      return rows;
    } finally {
      telemetry.finish(span, signal.aborted ? "cancelled" : done ? "ok" : "error");
    }
  };
}
