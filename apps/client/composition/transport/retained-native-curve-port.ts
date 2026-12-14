import { validateBuiltAsset, validatePreparedAsset, type PreparedAsset } from "@scenurgy/asset-sdk";
import {
  canonicalHash,
  canonicalJson,
  ContractFault,
  freezeData,
  type DurableId,
} from "@scenurgy/contracts";
import { sealNumericMeshBuffer, type GenerationSnapshot } from "@scenurgy/generation";
import type { CurvedStripSource } from "@scenurgy/generation/routes/curved-strip";
import type { RouteMesh } from "@scenurgy/generation/routes/mesh";
import type { WorldJournal } from "@scenurgy/world";
import type { bindNativeConnection } from "./native-connect-stock";

/** Trusted host link to the existing exact installed stock/cold reader. A World
 * command or transient Worker packet cannot provide this implementation. */
export type NativeRoadRestore = (
  journal: WorldJournal,
  owner: DurableId,
  signal: AbortSignal,
) => Promise<
  | Pick<Awaited<ReturnType<typeof bindNativeConnection>>, "asset" | "geometry" | "contacts">
  | undefined
>;

/** A named retained slab owner, not another reservation or a permission to mate. */
export interface RetainedNativeRoad {
  readonly owner: DurableId;
  readonly frame: DurableId;
  readonly world: DurableId;
  readonly timeline: DurableId;
  readonly revision: number;
  readonly birth: number;
  readonly recipe: string;
  readonly catalog: string;
  readonly receipt: string;
}

const issued = new WeakMap<
  RetainedNativeRoad,
  {
    readonly journal: WorldJournal;
    readonly snapshot: GenerationSnapshot;
    readonly signal: AbortSignal;
    readonly mesh: CurvedStripSource;
  }
>();
const current = (journal: WorldJournal, { head, view }: GenerationSnapshot, signal: AbortSignal) =>
  !signal.aborted && journal.head() === head && journal.read() === view;
const cap = 4096;

/** Snapshot packed transfer slices before awaiting their digest. Missing, excessive
 * or foreign memory never supplies a terminal or grants permission. */
function copy(mesh: RouteMesh): RouteMesh | undefined {
  if (
    !(mesh.positions instanceof Float32Array) ||
    !(mesh.indices instanceof Uint16Array || mesh.indices instanceof Uint32Array) ||
    !(mesh.positions.buffer instanceof ArrayBuffer) ||
    !(mesh.indices.buffer instanceof ArrayBuffer) ||
    !mesh.indices.length ||
    mesh.indices.length > 3 * cap ||
    mesh.positions.length > 9 * cap
  )
    return;
  return { positions: mesh.positions.slice(), indices: mesh.indices.slice() };
}

/** @param journal - Live or cold World being read. @param owner - Exact retained native owner.
 * @param restore - Trusted existing edition's independent local mesh reader.
 * @param signal - Receipt lease. @returns An opaque single-owner receipt, or closed.
 * Checks original command/event lineage and each independently rebuilt collider seal.
 * Non-identity/far poses require the separate window-frame rebasing contract. */
export async function readRetainedNativeRoad(
  journal: WorldJournal,
  owner: DurableId,
  restore: NativeRoadRestore,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const snapshot = journal.snapshot();
  const { head, view } = snapshot;
  const original = view.asset(owner),
    born = journal.birthBatch(owner);
  if (
    !original ||
    !born ||
    view.entity(owner)?.status !== "live" ||
    original.recipe.catalog !== head.catalog ||
    born.catalog !== head.catalog ||
    born.world !== head.world ||
    journal.batchAtRevision(born.revision) !== born ||
    original.pose.position.some((x) => x !== 0) ||
    original.pose.rotation.some((x, i) => x !== Number(i === 3)) ||
    !born.events.some(
      (e) => e.kind === "Asset.Bind" && canonicalJson(e.binding) === canonicalJson(original),
    )
  )
    return;
  const outcome =
    born.timeline === head.timeline
      ? journal.receipt(born.outcome.commandId)
      : journal.inheritedReceipt(born.timeline, born.outcome.commandId);
  if (
    outcome?.kind !== "Committed" ||
    !outcome.admission ||
    outcome.firstSequence !== born.firstSequence ||
    outcome.cursor > head.commandCursor ||
    canonicalJson(outcome.outcome) !== canonicalJson(born.outcome)
  )
    return;

  const stock = await restore(journal, owner, signal);
  if (
    !stock ||
    !current(journal, snapshot, signal) ||
    canonicalJson(stock.asset) !== canonicalJson(original)
  )
    return;
  let prepared: PreparedAsset;
  try {
    prepared = validatePreparedAsset(original.recipe, { maxRecords: 512 });
    validateBuiltAsset(
      prepared,
      { schemaVersion: 1, recipe: prepared.digest, level: 0, geometry: stock.geometry },
      { maxRecords: 512, maxTriangles: 3 * cap, maxBytes: 4 * 1024 * 1024 },
    );
  } catch (error) {
    if (error instanceof ContractFault) return;
    throw error;
  }
  const { colliders } = prepared.construction;
  if (
    colliders.length < 1 ||
    colliders.length > 32 ||
    colliders.length !== stock.contacts.length ||
    colliders.length !== stock.geometry.length
  )
    return;
  const packed = colliders.map((c, i) => {
    const draw = stock.geometry[i],
      solid = stock.contacts[i];
    if (
      !draw ||
      draw.id !== c.id ||
      !solid ||
      c.response !== "solid" ||
      c.shape.kind !== "mesh" ||
      c.pose.position.some((x) => x !== 0) ||
      c.pose.rotation.some((x, k) => x !== Number(k === 3))
    )
      return;
    const geometry = copy(draw),
      collision = copy(solid);
    return geometry && collision ? { geometry, collision, digest: c.shape.digest } : undefined;
  });
  const entries = [];
  for (const item of packed) {
    if (!item) return;
    entries.push(item);
  }
  const matches = await Promise.all(
    entries.map(
      async ({ collision, digest }) =>
        digest ===
        (await canonicalHash(
          await Promise.all([
            sealNumericMeshBuffer(collision.positions),
            sealNumericMeshBuffer(collision.indices),
          ]),
        )),
    ),
  );
  if (!matches.every(Boolean) || !current(journal, snapshot, signal)) return;
  const { frame } = original;
  const details = {
    owner,
    frame,
    world: head.world,
    timeline: head.timeline,
    revision: head.revision,
    birth: born.revision,
    recipe: original.recipe.digest,
    catalog: head.catalog,
  };
  const receipt = await canonicalHash({
    policy: "native-retained-curve-mouth/1",
    details,
    native: entries.map((p) => p.digest),
  });
  if (!current(journal, snapshot, signal)) return;
  const token: RetainedNativeRoad = freezeData({ ...details, receipt });
  issued.set(token, {
    journal,
    snapshot,
    signal,
    mesh: {
      id: owner,
      frame,
      geometry: entries.map((p) => p.geometry),
      collision: entries.map((p) => p.collision),
    },
  });
  return token;
}

/** @param journal - Hosting World. @param token - Exact issued road read.
 * @returns True only while both the original read and journal head are live. */
export function retainedNativeRoadCurrent(journal: WorldJournal, token: RetainedNativeRoad) {
  const entry = issued.get(token);
  return !!entry && entry.journal === journal && current(journal, entry.snapshot, entry.signal);
}

/** @param journal - The very same World instance. @param token - Host-issued
 * live read, never its JSON, detached mesh or inherited copy.
 * @returns A fresh disposable copy of the independently restored whole body. */
export function readRetainedNativeRoadMesh(journal: WorldJournal, token: RetainedNativeRoad) {
  const entry = issued.get(token);
  if (!entry || entry.journal !== journal || !current(journal, entry.snapshot, entry.signal))
    return;
  const { mesh } = entry;
  const copyAll = (meshes: readonly RouteMesh[]) =>
    meshes.map(({ positions, indices }) => ({
      positions: positions.slice(),
      indices: indices.slice(),
    }));
  return { ...mesh, geometry: copyAll(mesh.geometry), collision: copyAll(mesh.collision) };
}
