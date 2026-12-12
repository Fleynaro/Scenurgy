import type { SiteInstallation } from "@scenurgy/settlement-pack/specialists/input";
import type { Telemetry } from "@scenurgy/telemetry";
import { ComputePool } from "../../../apps/client/compute/compute-pool";
import { isSiteJob } from "../../../apps/client/compute/site/wire";
import { executeSiteWork } from "../../../apps/client/compute/site/worker";

/** Only the Worker scheduling boundary is local here. Both directions use actual
 * transferred ownership. The pool, hash/trace envelopes, edition lookup, worker
 * verification and split/retry logic are all the normal client implementations.
 * @param telemetry - Shared instrumentation for this in-process transport.
 * @param installation - Optional separately linked worker stock; otherwise use the active deployment. */
export function transport(telemetry: Telemetry, installation?: SiteInstallation) {
  const packets: number[] = [],
    sent: number[] = [];
  let detached = true;
  let receive: (value: unknown) => void = () => {};
  const life = new AbortController();
  const pool = new ComputePool(() => ({
    listen(callback) {
      receive = callback;
    },
    dispose() {
      life.abort();
    },
    send(command, buffers) {
      if (command.kind === "compute.cancel") {
        life.abort();
        return;
      }
      const input: unknown = structuredClone(command.input, { transfer: [...buffers] });
      if (!isSiteJob(input)) throw Error("Invalid site job");
      sent.push(input.packet.byteLength);
      detached &&= buffers.every((b) => !b.byteLength);
      void executeSiteWork(input, telemetry, life.signal, installation).then(
        ({ output, transfer }) => {
          packets.push(transfer.reduce((n, b) => n + b.byteLength, 0));
          const copy: unknown = structuredClone(output, { transfer });
          detached &&= transfer.every((b) => !b.byteLength);
          receive({ kind: "compute.completed", version: 1, id: command.id, output: copy });
        },
        () => {
          receive({ kind: "compute.failed", version: 1, id: command.id });
        },
      );
    },
  }));
  return { pool, packets, sent, detached: () => detached };
}
