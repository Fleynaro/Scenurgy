import { meshLimits, readFaces } from "@scenurgy/generation/routes/mesh";
import type { GenerationUnresolved } from "@scenurgy/generation";
import { joinPorts, type Join } from "./joins";
import type { PartMeasurement, PartProvider, PartReadback, SourcePort } from "./parts";

/** Resolve declared source ports through the actual directed edges of this branch.
 * A nominal port without a unique authorized edge provides no evidence. */
export function partDependencies<Key extends string>(
  provider: PartProvider,
  outgoing: readonly { readonly kind: Join; readonly to: Key }[],
): ReadonlyMap<SourcePort, Key> | undefined {
  const reads = new Map<SourcePort, Key>();
  for (const port of provider.reads ?? []) {
    const edges = outgoing.filter(({ kind }) => joinPorts[kind][0] === port);
    if (edges.length !== 1 || !edges[0]) return;
    reads.set(port, edges[0].to);
  }
  return reads;
}

/** Read bounded indexed triangles, not the producer's claimed envelope. The survey origin
 * is already the frame origin; route faces use half-mm ticks, while these providers use mm.
 * No opaque mesh buffers, recipe or World reference crosses the supplier prerequisite port. */
export function readPartDependencies<Key>(
  reads: ReadonlyMap<SourcePort, Key>,
  get: (key: Key) => PartReadback | undefined,
  signal: AbortSignal,
): ReadonlyMap<SourcePort, PartMeasurement> | GenerationUnresolved {
  const evidence = new Map<SourcePort, PartMeasurement>(),
    millimetresPerTick = 1000 / meshLimits.ticksPerMetre;
  for (const [port, key] of reads) {
    signal.throwIfAborted();
    const target = get(key),
      mesh = target?.mesh;
    if (!target || !mesh || mesh.frame !== target.frame)
      return { kind: "Unresolved", reason: "IncompleteContext" };
    // This reference survey fits inside the route reader's clearance envelope.
    const min: [number, number, number] = [Infinity, Infinity, Infinity],
      max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
    for (const stream of [mesh.geometry, mesh.collision]) {
      const faces = readFaces(stream, [0, 0, 0], "road-clearance");
      if (typeof faces === "string")
        return {
          kind: "Unresolved",
          reason: faces === "BudgetExceeded" ? faces : "IncompleteContext",
        };
      for (const face of faces)
        for (const axis of [0, 1, 2] as const) {
          min[axis] = Math.min(min[axis], face.min[axis] * millimetresPerTick);
          max[axis] = Math.max(max[axis], face.max[axis] * millimetresPerTick);
        }
    }
    evidence.set(
      port,
      Object.freeze({
        frame: target.frame,
        boundsMm: Object.freeze({ min: Object.freeze(min), max: Object.freeze(max) }),
      }),
    );
  }
  return evidence;
}
