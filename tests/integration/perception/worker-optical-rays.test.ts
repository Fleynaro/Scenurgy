import { expect, it } from "vitest";
import { Telemetry } from "@scenurgy/telemetry";
import { ComputePool } from "../../../apps/client/compute/compute-pool";
import { installWorkerOptics } from "../../../apps/client/perception/worker/client";
import { executeOpticalWork } from "../../../apps/client/perception/worker/kernel";
import { isOpticalWork } from "../../../apps/client/perception/worker/wire";
import { full, glass, segment, sheet, stamp, wood } from "./optical-fixture";

/** Same kernel/transfer/decoder as Chromium, with a controlled point to substitute a malformed
 * terminal reply or retire a World. Browser coverage separately exercises Worker and module loading.
 * @param telemetry - Trace facade shared only in this headless harness. @param change - Inject faults after isolated execution. */
function harness(
  telemetry: Telemetry,
  change: (v: Awaited<ReturnType<typeof executeOpticalWork>>) => unknown = (v) => v,
) {
  let receive: (v: unknown) => void = () => {};
  let active: AbortController | undefined;
  return new ComputePool(() => ({
    listen(callback) {
      receive = callback;
    },
    dispose() {
      active?.abort();
    },
    send(command, buffers) {
      if (command.kind === "compute.cancel") {
        active?.abort();
        return;
      }
      const task: unknown = structuredClone(command.input, { transfer: [...buffers] });
      if (!isOpticalWork(task)) throw Error("Rejected optical wire envelope");
      const controller = new AbortController();
      active = controller;
      void executeOpticalWork(task, telemetry, controller.signal).then(
        (result) => {
          active = undefined;
          receive({
            kind: "compute.completed",
            id: command.id,
            version: 1,
            output: change(result),
          });
        },
        () => {
          active = undefined;
          receive({
            kind: controller.signal.aborted ? "compute.cancelled" : "compute.failed",
            id: command.id,
            version: 1,
          });
        },
      );
    },
  }));
}
const { from, to } = segment(),
  ray = { from, to };
it("reuses the detached index, rejects pose/stamp changes, cancellation and loss with no privileged identity", async () => {
  const telemetry = new Telemetry("optical.integration", false),
    pool = harness(telemetry);
  const lifetime = new AbortController();
  const panes = [sheet("first", -0.5, glass), sheet("second", 0.5, glass)];
  const snapshot = { stamp, covered: full, instances: panes.map((p) => p.instance) };
  let latest = { ...stamp };
  try {
    const opening = installWorkerOptics(pool, telemetry, snapshot, () => latest, lifetime.signal);
    for (const p of panes) p.batch.positions.fill(0);
    const lease = await opening;
    const reading = await lease.query([ray, ray]);
    if (reading.kind !== "Observed") throw Error("Missing observed batch");
    expect(reading.rays).toHaveLength(2);
    expect(reading.rays[0]).toEqual({ kind: "Clear", crossings: 2, transmission: 0.8 ** 2 });
    await expect(lease.query([{ from, to: from }])).rejects.toThrow(/segment/);
    const queued = lease.query([ray]);
    latest = { ...stamp, snapshotEpoch: stamp.snapshotEpoch + 1 };
    expect(await queued).toEqual({ kind: "Unknown", reason: "StaleSnapshot" });
    expect(await lease.query([ray])).toEqual({ kind: "Unknown", reason: "StaleSnapshot" });
    await expect(
      installWorkerOptics(pool, telemetry, snapshot, () => latest, lifetime.signal),
    ).rejects.toThrow(/changed/);
    lifetime.abort();
    expect(await lease.query([ray])).toEqual({ kind: "Unknown", reason: "Cancelled" });
    lease.dispose();
  } finally {
    lifetime.abort();
    pool.dispose();
    await telemetry.shutdown();
  }
});

it("refuses invalid worker correlation and extraneous attributed owners even in an otherwise current epoch", async () => {
  const telemetry = new Telemetry("optical.integration", false),
    lifetime = new AbortController();
  const snapshot = { stamp, covered: full, instances: [sheet("rock", 0, wood).instance] };
  let corrupt: "trace" | "owner" | undefined;
  const pool = harness(telemetry, (result) => {
    if (result.action !== "batch") return result;
    if (corrupt === "trace") return { ...result, parent: "different parent" };
    if (corrupt === "owner" && result.data.kind === "Observed")
      return {
        ...result,
        data: {
          ...result.data,
          results: [
            {
              kind: "Blocked",
              distance: 2,
              crossings: 1,
              transmission: 0,
              surface: { instance: "hidden:intruder", part: "patch", slot: "face" },
            },
          ],
        },
      };
    return result;
  });
  try {
    const lease = await installWorkerOptics(
      pool,
      telemetry,
      snapshot,
      () => stamp,
      lifetime.signal,
    );
    expect(await lease.query([ray])).toMatchObject({
      kind: "Observed",
      rays: [{ kind: "Blocked", distance: 2, surface: { instance: "object:rock" } }],
    });
    for (const fault of ["trace", "owner"] as const) {
      corrupt = fault;
      expect(await lease.query([ray])).toEqual({ kind: "Unknown", reason: "WorkerUnavailable" });
    }
    corrupt = undefined;
    // Deliberately replace the only worker slot. An obsolete release can retire only its exact token.
    const newer = await installWorkerOptics(
      pool,
      telemetry,
      { ...snapshot, instances: [] },
      () => stamp,
      lifetime.signal,
    );
    expect(await lease.query([ray])).toEqual({ kind: "Unknown", reason: "WorkerUnavailable" });
    lease.dispose();
    expect(await newer.query([ray])).toMatchObject({
      kind: "Observed",
      rays: [{ kind: "Clear", transmission: 1, crossings: 0 }],
    });
    pool.dispose();
    expect(await newer.query([ray])).toEqual({ kind: "Unknown", reason: "WorkerUnavailable" });
  } finally {
    lifetime.abort();
    pool.dispose();
    await telemetry.shutdown();
  }
});
