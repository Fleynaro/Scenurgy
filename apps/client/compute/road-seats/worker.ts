import type { Vec3 } from "@scenurgy/contracts";
import { measureBearingSeat } from "@scenurgy/settlement-pack/transport/bearing";
import type { Telemetry } from "@scenurgy/telemetry";
import { decodeRoadSeats, roadSeatPacketHash, type RoadSeatRows, type RoadSeatWork } from "./wire";

/** Pure seat trials on one detached loan. Provenance and clearance remain in
 * the host. This task returns no mesh, proof certificate or write capability. */
export async function executeRoadSeatWork(
  work: RoadSeatWork,
  telemetry: Telemetry,
  signal: AbortSignal,
) {
  const span = telemetry.start("road-seats.worker", {}, telemetry.extract(work.trace));
  let done = false;
  try {
    signal.throwIfAborted();
    if ((await roadSeatPacketHash(work.packet)) !== work.hash)
      throw Error("Road seat packet hash mismatch");
    signal.throwIfAborted();
    const { feet, capsMm } = decodeRoadSeats(work.packet);
    const rows: RoadSeatRows = feet.map(({ seat, foundation }) =>
      capsMm.map((height) => {
        signal.throwIfAborted();
        const atHeight = ([x, , z]: Vec3): Vec3 => [x, height, z];
        const result = measureBearingSeat(
          {
            ...seat,
            fromMm: atHeight(seat.fromMm),
            toMm: atHeight(seat.toMm),
          },
          foundation,
          signal,
        );
        return result.kind === "Measured"
          ? result.request.groundMm
          : result.reason === "BudgetExceeded"
            ? "BudgetExceeded"
            : null;
      }),
    );
    span.setAttribute("scenurgy.road-seat.trials", feet.length * capsMm.length);
    span.setAttribute("scenurgy.road-seat.bytes", work.packet.byteLength);
    done = true;
    return {
      kind: "road-seats.result",
      version: 1,
      traceId: span.spanContext().traceId,
      hash: work.hash,
      rows,
    };
  } finally {
    telemetry.finish(span, signal.aborted ? "cancelled" : done ? "ok" : "error");
  }
}
