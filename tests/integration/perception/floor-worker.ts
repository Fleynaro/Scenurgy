import { expect } from "vitest";
import type { Telemetry } from "@scenurgy/telemetry";
import { parseLocalId } from "@scenurgy/contracts";
import type { DurableId, GenerationIR } from "@scenurgy/contracts";
import { validatePreparedAsset } from "@scenurgy/asset-sdk";
import type { AssetProviderPack } from "@scenurgy/asset-sdk";
import { floorContext } from "@scenurgy/interior-pack/specialists";
import type { FloorCatalog, restoreFurnishing } from "@scenurgy/interior-pack/specialists";
import { occupiedAssetBounds } from "@scenurgy/world";
import type { WorldJournal } from "@scenurgy/world";
import { executeFloorWork, isFloorWork } from "../../../apps/client/assets/committed/floor-work";
import { isStaticAssetWork } from "../../../apps/client/assets/committed/static-asset-protocol";
import { executeStaticAsset } from "../../../apps/client/assets/committed/static-asset-worker";
import { loadWorkerAssetRegistry } from "../../../apps/client/assets/committed/worker-asset-registry";
import { previewByteLimit } from "../../../apps/client/assets/preview/asset-preview-protocol";
import { ComputePool } from "../../../apps/client/compute/compute-pool";

/** @param telemetry - Instrumentation of the in-process worker boundary.
 * @param signal - Lease shared by both operation kernels.
 * @param packs - Optional local installation matched against the incoming job's exact pins.
 * @param failed - Observe the original failed worker operation before the generic pool notice.
 * @returns Ordinary pool with scheduling replaced, not proposal or measurement. */
export function worker(
  telemetry: Telemetry,
  signal: AbortSignal,
  packs?: readonly AssetProviderPack[],
  failed?: (cause: unknown) => void,
) {
  let receive: (value: unknown) => void = () => {};
  return new ComputePool(() => ({
    listen(callback) {
      receive = callback;
    },
    dispose() {
      receive = () => {};
    },
    send(command, transfer) {
      if (command.kind === "compute.cancel") return;
      const job: unknown = structuredClone(command.input, { transfer: [...transfer] });
      const reply = isFloorWork(job)
        ? executeFloorWork(job, telemetry, signal)
        : isStaticAssetWork(job)
          ? executeStaticAsset(job, telemetry, signal, packs)
          : Promise.reject(new Error("Unexpected floor job"));
      void reply.then(
        (output) => {
          receive({
            kind: "compute.completed",
            version: 1,
            id: command.id,
            output: structuredClone(output),
          });
        },
        (cause: unknown) => {
          failed?.(cause);
          receive({ kind: "compute.failed", version: 1, id: command.id });
        },
      );
    },
  }));
}

/**
 * @param journal - Original committed floor, never a provisional plan.
 * @param cold - Independent recovered writer for geometry demand.
 * @param roles - Owners physically approved by cold floor readback.
 * @param edition - Installed manifests matched to this journal.
 * @param ir - Public normalized authority and frame.
 * @param signal - Job lifetime.
 * @returns A retained-recipe builder shared by floor probes, not a ray oracle.
 */
export async function referenceBuilder(
  journal: WorldJournal,
  cold: WorldJournal,
  roles: Awaited<ReturnType<typeof restoreFurnishing>>,
  edition: FloorCatalog,
  ir: GenerationIR,
  signal: AbortSignal,
) {
  const { manifests } = edition,
    inventory = cold.read(),
    head = cold.head();
  const registry = await loadWorkerAssetRegistry(manifests, head.catalog, signal);
  return async function build(owner: DurableId, level: 0 | 1) {
    const role = roles.find((row) => row.owner === owner);
    const binding = inventory.asset(owner);
    if (!role || !binding || binding.frame !== ir.scope.frame) throw Error("Unbound floor owner");
    expect(binding).toEqual(journal.read().asset(owner));
    const prepared = validatePreparedAsset(binding.recipe);
    const provider = registry.open(role.type, prepared.provider, floorContext);
    const { world, timeline, revision, writerEpoch } = head;
    const built = await provider.build(
      {
        level,
        prepared,
        token: {
          world,
          timeline,
          revision,
          writerEpoch,
          session: owner,
          branch: parseLocalId("optics", ""),
          job: parseLocalId("level" + String(level), ""),
        },
        budget: { bytes: previewByteLimit, triangles: 12000, work: 128 },
      },
      { signal },
    );
    if (built.kind !== "Witness") throw Error("Missing retained optical geometry");
    return {
      id: owner,
      pose: binding.pose,
      prepared,
      built: built.value,
      thinSheets: [],
      bounds: occupiedAssetBounds(binding),
    };
  };
}
