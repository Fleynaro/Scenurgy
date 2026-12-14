import { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import type { Scene } from "@babylonjs/core/scene";
import type { GeometryBatch } from "@scenurgy/asset-sdk";
import { ContractFault, type DurableId } from "@scenurgy/contracts";
import type { Cell } from "@scenurgy/settlement-pack";
import type { SiteInstallation } from "@scenurgy/settlement-pack/specialists";
import type { RoadStockMember } from "@scenurgy/settlement-pack/transport/road-stock";
import { WorldFault, type WorldJournal } from "@scenurgy/world";
import { cookPair, releasePair } from "../../../physics/static-banks";
import { bakeSiteShape } from "../native-ground";
import { placeRoadMember, roadPageBytes, snapshotRoadPage } from "./page-stock";
import { roadGroupCurrent, type RecoveredRoadGroup } from "./source";

/** One independent owner in signed page metres. Its original World pose has
 * already been applied to both streams; do not apply the pose a second time. */
interface PreparedMember {
  readonly owner: DurableId;
  readonly kind: RoadStockMember["kind"];
  /** Resolve each draw slot to the original construction part, including
   * the individually labelled footing, neck, capital and contact faces. */
  readonly slots: RoadStockMember["construction"]["slots"];
  readonly parts: RoadStockMember["construction"]["parts"];
  /** Detached reference draw for the trusted host to transfer once. */
  readonly geometry: GeometryBatch;
  /** Unbound, scene-local Havok shape, NOT the owner of a physical lease. */
  readonly shape: ReturnType<typeof bakeSiteShape>;
}

export interface PreparedRoadPage {
  readonly frame: DurableId;
  readonly cell: Cell;
  /** Signed page centre in Site metres. The floating host subtracts its
   * own origin from this offset before placing both draws and bodies. */
  readonly origin: Cell;
  readonly choice: string;
  readonly members: readonly PreparedMember[];
  /** Input payload, not estimates of the GPU or Havok heap allocations. */
  readonly visualBytes: number;
  readonly contactBytes: number;
  /** Call once detached from any bodies; harmless on repeated release. */
  dispose(): void;
}

type Refusal = "Stale" | "Backend" | "BudgetExceeded" | "InvalidStock";
type Result =
  | { readonly kind: "Ready"; readonly page: PreparedRoadPage }
  | { readonly kind: "Rejected"; readonly reason: Refusal };
const refuse = (reason: Refusal): Result => ({ kind: "Rejected", reason });
const prepared = new WeakMap<
  PreparedRoadPage,
  {
    scene: Scene;
    backend: PhysicsEngine;
    group: RecoveredRoadGroup;
    signal: AbortSignal;
  }
>();

/** @param page - Original successful preparation, not a serialized descriptor.
 * @param scene - Native scene nominated for the entire window.
 * @param journal - Current World. @param kit - Installed survey package.
 * @param group - Exact renewed read still held by the caller.
 * @returns Liveness of this parked set only. Does not attest a later draw,
 * mounted body, free space, walkable window, or continued coverage of land. */
export function roadPageCurrent(
  page: PreparedRoadPage,
  scene: Scene,
  journal: WorldJournal,
  kit: SiteInstallation,
  group: RecoveredRoadGroup,
) {
  const lease = prepared.get(page);
  return (
    !!lease &&
    lease.group === group &&
    !lease.signal.aborted &&
    lease.scene === scene &&
    !scene.isDisposed &&
    scene.useRightHandedSystem &&
    scene.getPhysicsEngine() === lease.backend &&
    roadGroupCurrent(group, journal, kit) &&
    page.members.every((m) => m.shape.live)
  );
}

/** @param scene - Existing right-handed V2 scene; bodies are never touched.
 * @param journal - Integrity-checked live World. @param kit - Exact host link.
 * @param group - Complete issued recovery, not an owner list or raw stock.
 * @param signal - Host cancellation; rolls back every unreturned shape.
 * After handoff a revoked page must be unbound and disposed by the host.
 * @param budget - Remaining combined draw/contact allowance (at most 192 KiB)
 * and optional cooperative work between synchronous native copies. A twin
 * scope charges and prepares two independent native leaves per body.
 * @returns Staged actual members only. The host still has to account for
 * terrain, foreign stock, full coverage, visual upload and native activation. */
export async function prepareRoadPage(
  scene: Scene,
  journal: WorldJournal,
  kit: SiteInstallation,
  group: RecoveredRoadGroup,
  signal: AbortSignal,
  budget: {
    readonly maxBytes?: number;
    readonly pause?: () => Promise<void>;
    readonly twins?: object;
  } = {},
): Promise<Result> {
  signal.throwIfAborted();
  const { maxBytes = roadPageBytes, pause, twins } = budget;
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 0 || maxBytes > roadPageBytes)
    return refuse("BudgetExceeded");
  const backend = scene.getPhysicsEngine();
  if (
    !(backend instanceof PhysicsEngine) ||
    backend.getPluginVersion() !== 2 ||
    !scene.useRightHandedSystem ||
    scene.isDisposed
  )
    return refuse("Backend");
  const current = () => {
    signal.throwIfAborted();
    return (
      !scene.isDisposed &&
      scene.useRightHandedSystem &&
      scene.getPhysicsEngine() === backend &&
      roadGroupCurrent(group, journal, kit)
    );
  };
  if (!current()) return refuse("Stale");
  let input: ReturnType<typeof snapshotRoadPage>;
  try {
    input = snapshotRoadPage(journal, group, maxBytes);
  } catch (error) {
    if (error instanceof WorldFault && error.code === "BudgetExceeded")
      return refuse("BudgetExceeded");
    if (error instanceof ContractFault || error instanceof TypeError || error instanceof RangeError)
      return refuse("InvalidStock");
    throw error;
  }
  if (!input) return refuse("InvalidStock");
  if (input.kind === "BudgetExceeded") return refuse(input.kind);
  const { rows, visualBytes } = input;
  const contactBytes = input.contactBytes * (twins ? 2 : 1);
  if (contactBytes + visualBytes > maxBytes) return refuse("BudgetExceeded");
  // No scratch mesh or shape until every mutable stream has been re-sealed.
  const verified = await Promise.all(rows.map((row) => placeRoadMember(group, row)));
  if (!current()) return refuse("Stale");
  if (verified.includes(false)) return refuse("InvalidStock");
  const members: PreparedMember[] = [];
  let handedOff = false;
  const release = () => {
    for (const { shape } of members) releasePair(shape);
  };
  try {
    for (const { part, geometry, collision } of rows) {
      if (!current()) return refuse("Stale");
      const {
        owner,
        kind,
        construction: { slots, parts },
      } = part;
      const cook = () => bakeSiteShape(scene, { owner, ...collision });
      const shape = twins ? cookPair(scene, twins, owner, cook) : cook();
      members.push(Object.freeze({ owner, kind, slots, parts, geometry, shape }));
      if (pause && members.length < rows.length) await pause();
    }
    if (!current()) return refuse("Stale");
    const { frame, cell, origin } = group.source;
    const page: PreparedRoadPage = Object.freeze({
      frame,
      cell,
      origin,
      choice: group.choice,
      members: Object.freeze(members),
      visualBytes,
      contactBytes,
      dispose() {
        if (prepared.delete(page)) release();
      },
    });
    prepared.set(page, { scene, backend, group, signal });
    handedOff = true;
    return { kind: "Ready", page };
  } finally {
    if (!handedOff) release();
  }
}
