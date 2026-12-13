import type { SiteInstallation } from "@scenurgy/settlement-pack/specialists/input";
import type { Telemetry } from "@scenurgy/telemetry";
import { ComputePool } from "../../../apps/client/compute/compute-pool";
import { isSiteJob } from "../../../apps/client/compute/site/wire";
import { executeSiteWork } from "../../../apps/client/compute/site/worker";

/** Only the Worker scheduling boundary is local here. Both directions use actual
 * transferred ownership. The pool, hash/trace envelopes, edition lookup, worker
 * verification and split/retry logic are all the normal client implementations.
 * @param telemetry - Shared instrumentation for this in-process transport.
 * @param installation - Optional separately linked worker stock; otherwise use the active deployment.
 * @param inspect - Optional adversarial fixture at the received-transfer boundary. */
export function transport(
  telemetry: Telemetry,
  installation?: SiteInstallation,
  inspect?: (received: unknown) => void,
) {
  const packets: number[] = [],
    sent: number[] = [];
  let detached = true;
  let defer: { skip: number; resolve: (release: () => void) => void } | undefined;
  /** @param skip - Number of replies to deliver before holding the next result.
   * Delay only after ownership moved across both boundaries. The caller
   * does not receive the pending message until it releases this gate. */
  function holdNext(skip = 0) {
    if (defer) throw Error("A receipt is already delayed");
    if (!Number.isSafeInteger(skip) || skip < 0) throw Error("Invalid receipt delay");
    return new Promise<() => void>((resolve) => {
      defer = { skip, resolve };
    });
  }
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
          const deliver = () => {
            inspect?.(copy);
            receive({ kind: "compute.completed", version: 1, id: command.id, output: copy });
          };
          const blocked = defer;
          if (blocked && blocked.skip === 0) {
            defer = undefined;
            blocked.resolve(deliver);
          } else {
            if (blocked) blocked.skip--;
            deliver();
          }
        },
        () => {
          receive({ kind: "compute.failed", version: 1, id: command.id });
        },
      );
    },
  }));
  return { pool, packets, sent, holdNext, detached: () => detached };
}
