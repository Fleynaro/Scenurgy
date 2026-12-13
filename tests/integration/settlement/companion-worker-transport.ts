import { Worker } from "node:worker_threads";
import { ComputePool, defaultComputePoolLimits } from "../../../apps/client/compute/compute-pool";
import { isEchoRequest } from "../../../apps/client/compute/echo-protocol";
import { isSiteJob } from "../../../apps/client/compute/site/wire";
import { isRoadSeatWork } from "../../../apps/client/compute/road-seats/wire";
import { isOpticalWork } from "../../../apps/client/perception/worker/wire";
import { isTerrainWork } from "../../../apps/client/terrain/generation/terrain-work";
import { frontierPacketBytes } from "@scenurgy/settlement-pack/frontier";
import type { Cell, SiteGeometry } from "@scenurgy/settlement-pack";

interface TransferObservation {
  readonly op: string;
  readonly thread: number;
  readonly input: number;
  readonly output: number;
}

type Dispatched = Omit<TransferObservation, "output">;
interface HeldReply {
  readonly sent: Dispatched;
  readonly output: unknown;
  deliver(): void;
}

const record = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object";
const isPage = (x: unknown): x is { cell: Cell; geometry?: SiteGeometry } =>
  record(x) && Array.isArray(x.cell) && x.cell.length === 2;

/** Diagnostic transport runs the actual Worker message protocol on one or two
 * Node Workers, not the in-process test's deliberately un-cached edition. */
export function companionWorkerTransport(workers: 1 | 2, inspect: (output: unknown) => void) {
  const log: TransferObservation[] = [];
  const dispatched: Dispatched[] = [];
  let held: { readonly op: string; id?: number; capture(reply: HeldReply): void } | undefined;
  /** Hold a genuine terminal receipt after its transfer from a real Worker.
   * The existing scheduler still owns that thread and its admitted charge.
   * @param op - Next dispatched typed operation to delay, even if its peer replies first.
   * @returns The one-shot delivery edge. */
  function holdNext(op: string) {
    if (held) throw Error("A terminal Worker receipt is already delayed");
    return new Promise<HeldReply>((capture) => {
      held = { op, capture };
    });
  }
  const realms = new Set<number>();
  const pool = new ComputePool(
    () => {
      const worker = new Worker(new URL("./companion-worker-bridge.mjs", import.meta.url), {
        workerData: { root: process.cwd() },
      });
      const thread = worker.threadId;
      realms.add(thread);
      const transfers = new Map<number, Dispatched>();
      return {
        listen(receive) {
          worker.on("error", (error) => {
            console.error(error);
            receive({ kind: "compute.invalid" });
          });
          worker.on("message", (message: unknown) => {
            if (!record(message) || typeof message.id !== "number") {
              receive(message);
              return;
            }
            const sent = transfers.get(message.id);
            transfers.delete(message.id);
            if (!sent) {
              receive(message);
              return;
            }
            const output = message.output;
            let delivered = false;
            const deliver = () => {
              if (delivered) return;
              delivered = true;
              inspect(output);
              const value = record(output) ? output.value : undefined;
              const pages: readonly unknown[] = Array.isArray(value) ? value : [value];
              log.push({
                ...sent,
                output: pages.reduce<number>(
                  (n, p) => n + (isPage(p) ? frontierPacketBytes(p.geometry) : 0),
                  0,
                ),
              });
              receive(message);
            };
            if (held?.id === message.id) {
              const gate = held;
              held = undefined;
              gate.capture({ sent, output, deliver });
            } else deliver();
          });
        },
        dispose() {
          void worker.terminate();
        },
        send(command, received) {
          if (command.kind === "compute.run") {
            const work = command.input;
            let op = "other";
            if (isSiteJob(work)) {
              const raw: unknown = JSON.parse(new TextDecoder().decode(work.packet));
              if (record(raw) && typeof raw.op === "string") op = raw.op;
            } else if (isRoadSeatWork(work)) op = "road-seats";
            else if (isTerrainWork(work)) op = "terrain.tile";
            else if (isOpticalWork(work)) op = "optics." + work.action;
            else if (isEchoRequest(work)) op = "echo";
            const sent = {
              op,
              thread,
              input: received.reduce((n, v) => n + v.byteLength, 0),
            };
            dispatched.push(sent);
            transfers.set(command.id, sent);
            if (held?.op === op && held.id === undefined) held.id = command.id;
          }
          worker.postMessage(command, received);
          if (received.some((b) => b.byteLength)) throw Error("Worker input was not transferred");
        },
      };
    },
    { ...defaultComputePoolLimits, workers, watchdogMs: 30_000 },
  );
  const report = () => ({
    workers: realms.size,
    jobs: log.reduce<Record<string, number>>((n, { op }) => {
      n[op] = (n[op] ?? 0) + 1;
      return n;
    }, {}),
    input: log.reduce((n, { input }) => n + input, 0),
    geometry: log.reduce((n, { output }) => n + output, 0),
    seatWorkers: new Set(log.filter((x) => x.op === "road-seats").map(({ thread }) => thread)).size,
  });
  return { pool, log, dispatched, report, holdNext };
}
