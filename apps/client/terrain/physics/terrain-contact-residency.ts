import type { Scene } from "@babylonjs/core/scene";
import { canonicalHash, parseDurableId } from "@scenurgy/contracts";
import type { SurfaceCell } from "@scenurgy/contracts";
import { DetailResidency } from "@scenurgy/generation";
import type { DetailLease, DetailUnit } from "@scenurgy/generation";
import { terrainFrame, terrainOwner } from "@scenurgy/nature-pack/elevation/terrain-design";
import type { OperationObservation, TraceCarrier } from "@scenurgy/telemetry";
import type { ComputePool } from "../../compute/compute-pool";
import { decodeTerrainContactBytes, viewCell } from "../generation/terrain-work";
import type { TerrainWork } from "../generation/terrain-work";
import type { TerrainAuthority } from "../terrain-region";
import { contactDetail, registerTerrainContact } from "./terrain-contact-profile";
import { installWindowContact } from "./terrain-native-window";

type Mounted = Awaited<ReturnType<typeof installWindowContact>>;
// Charge the whole allowance per live physical cell. This is a conservative
// logical budget, not a purported measurement of WASM allocation.
const contactBytes = 128 * 1024;
type Phase = "generation.detail.prepare" | "terrain.contact.resolve" | "terrain.contact.activate";
interface ContactHost {
  readonly scene: Scene;
  readonly authority: TerrainAuthority;
  readonly compute: Pick<ComputePool, "submit">;
  readonly trace: TraceCarrier;
  /** @returns Whether this scene still owns the captured World and fixed frame. */
  current(): boolean;
  /** @param stop - Producer lifetime. @returns A bounded yield before native preparation. */
  paint(stop: AbortSignal): Promise<void>;
  /** @param phase - Low-cardinality operation name. @returns One owned observation. */
  observe(phase: Phase): OperationObservation;
}

/** One finite window's independent physical interests. Borrowed bodies expire
 * on release; readiness does not establish traversal or authorize generation. */
export interface ContactDemand extends Pick<DetailLease<Mounted>, "ready" | "release"> {
  /** @returns Complete native handles in requested order, if still owned. */
  read(): readonly Mounted[] | undefined;
}

/**
 * Reuse the fixed mechanical tier across visual LOD changes. The scheduler
 * and byte budget already exist; there is no second compute queue or global
 * shape cache. A new World, writer, or native origin requires another scope.
 * @param host - Private fixed-region and native scene owner.
 * @returns Scoped contact acquisition, handoff and disposal.
 */
export async function terrainContactResidency(host: ContactHost) {
  const { authority, scene, trace } = host;
  const { world, timeline, writerEpoch, revision, seed, catalog, pin } = authority;
  const units = new Map(
    await Promise.all(
      [-1, 0, 1].map(async (x) => {
        const cell: SurfaceCell = Object.freeze({ x, z: 0 });
        const unit: DetailUnit = {
          id: parseDurableId("terrain-contact:" + String(x), ""),
          owner: terrainOwner,
          frame: terrainFrame,
          recipe: await canonicalHash([
            "contact-v1",
            world,
            timeline,
            writerEpoch,
            revision,
            seed,
            catalog,
            pin,
            terrainOwner,
            terrainFrame,
            cell,
            contactDetail,
          ]),
          maxBytes: contactBytes,
          requires: [],
        };
        return [unit.id, { unit, cell }] as const;
      }),
    ),
  );
  const register = registerTerrainContact(authority);
  let backend: NonNullable<ReturnType<Scene["getPhysicsEngine"]>> | undefined;
  const current = () => !scene.isDisposed && host.current() && scene.getPhysicsEngine() === backend;
  const stream = new DetailResidency<Mounted>(
    {
      lookup: (id) => units.get(id)?.unit,
      observe: (name) => host.observe(name),
      async load(unit, stop) {
        const entry = units.get(unit.id);
        const live = () => !stop.aborted && current();
        if (!entry || !live()) throw Error("Retired terrain contact");
        await host.paint(stop);
        if (!live()) throw Error("Retired terrain preparation");
        const recipe = await register(entry.cell);
        if (!live()) throw Error("Retired terrain registration");
        const input: TerrainWork = {
          kind: "terrain.tile",
          version: 1,
          seed,
          catalog,
          pin,
          cell: entry.cell,
          detail: contactDetail,
          resource: "contact-v1",
          trace,
        };
        const bytes = await host.compute.submit({
          key: unit.id,
          priority: 10,
          input,
          signal: stop,
          reserveBytes: contactBytes,
          decode: (value) => decodeTerrainContactBytes(value, input),
          observe: () => host.observe("terrain.contact.resolve"),
        });
        if (!live()) throw Error("Retired terrain contact resource");
        // An optional telemetry sink must not block a verified native mount.
        let observation: Pick<OperationObservation, "finish"> = { finish() {} };
        try {
          observation = host.observe("terrain.contact.activate");
        } catch {
          /* Keep the native path available without diagnostics. */
        }
        const value = await installWindowContact(
          scene,
          entry.cell.x,
          recipe,
          bytes,
          live,
          observation,
        );
        if (!live()) {
          value.dispose();
          throw Error("Retired terrain contact mount");
        }
        return { value, bytes: contactBytes };
      },
      dispose: ({ value }) => {
        value.dispose();
      },
    },
    { maxLeases: 3, maxUnits: 3, maxReads: 2, maxRunning: 1, maxBytes: 3 * contactBytes },
  );
  const held = new Set<ContactDemand>();

  /** @param cells - Required signed cells, not a range or a visual LOD.
   * @param signal - This consumer only; shared work lives while needed by another.
   * @returns A checked bounded claim, or no ready-capable claim. */
  function acquire(cells: readonly SurfaceCell[], signal: AbortSignal): ContactDemand | undefined {
    const stopped = () => signal.aborted;
    if (stopped() || cells.length < 1 || cells.length > 2 || !cells.every(viewCell)) return;
    backend ??= scene.getPhysicsEngine() ?? undefined;
    if (!backend || !current()) return;
    const refs: DetailUnit[] = [];
    for (const { x } of cells) {
      const ref = units.get(parseDurableId("terrain-contact:" + String(x), ""))?.unit;
      if (!ref || refs.includes(ref)) return;
      refs.push(ref);
    }
    const result = stream.acquire(refs, "required");
    if (result.kind !== "Leased") return;
    const { lease } = result;
    function release() {
      signal.removeEventListener("abort", release);
      held.delete(demand);
      lease.release();
    }
    const demand: ContactDemand = {
      ready: lease.ready,
      release,
      read() {
        if (!current() || !lease.isReady()) return;
        const bodies: Mounted[] = [];
        for (const ref of refs) {
          const value = lease.read(ref);
          if (!value || value.node.isDisposed() || value.node.physicsBody?.isDisposed !== false)
            return;
          bodies.push(value);
        }
        return bodies;
      },
    };
    held.add(demand);
    signal.addEventListener("abort", release, { once: true });
    if (stopped()) {
      release();
      return;
    }
    return demand;
  }

  return {
    acquire,
    /** Acquire overlapping claims before retiring old-only bodies. The next
     * producer runs in a later microtask, so production never mounts a third
     * body just to transfer a pair.
     * @param cells - Newly displayed signed pair. @param signal - This view.
     * @param previous - Only a claim issued by this scope may be released here. */
    replace(cells: readonly SurfaceCell[], signal: AbortSignal, previous: ContactDemand) {
      if (!held.has(previous)) return;
      const next = acquire(cells, signal);
      previous.release();
      return next;
    },
    stats: () => stream.stats(),
    close() {
      const settled = stream.close();
      for (const demand of held) demand.release();
      return settled;
    },
  };
}
