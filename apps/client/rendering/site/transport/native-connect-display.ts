import { Ray } from "@babylonjs/core/Culling/ray";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { validatePreparedAsset } from "@scenurgy/asset-sdk";
import { canonicalJson, type DurableId } from "@scenurgy/contracts";
import type { SiteGeometry, SitePartRange, SitePlan, SitePoint } from "@scenurgy/settlement-pack";
import type { SiteInstallation } from "@scenurgy/settlement-pack/specialists/input";
import type { WorldJournal } from "@scenurgy/world";
import { nativeBridgeCatalog } from "../../../composition/site/native-bridge.edition";
import { nativeConnectCatalog } from "../../../composition/site/native-connect.edition";
import { routeConnect } from "../../../composition/transport/native-connect-contract";
import { routeBridge } from "../../../composition/transport/native-bridge-contract";
import { geometryBytes, siteOutputBytes } from "../../../compute/site/packet";
import { roadDraws } from "./draws";

/** The same viewer only recognises these two exact retained recipe owners.
 * Geometry code stays lazy; no writer mode or new catalog can opt itself in. */
const editions = new Map([
  [
    nativeConnectCatalog,
    {
      type: routeConnect.type,
      description: "Verified native road",
      recover: async (journal: WorldJournal, owner: DurableId, signal: AbortSignal) =>
        (await import("../../../composition/transport/native-connect")).restoreNativeConnection(
          journal,
          owner,
          signal,
        ),
    },
  ],
  [
    nativeBridgeCatalog,
    {
      type: routeBridge.type,
      description: "Verified native bridge",
      recover: async (journal: WorldJournal, owner: DurableId, signal: AbortSignal) =>
        (await import("../../../composition/transport/native-bridge")).restoreNativeBridge(
          journal,
          owner,
          signal,
        ),
    },
  ],
]);

export interface NativeRouteAttachment {
  readonly kind: "native-route";
  readonly geometry: SiteGeometry;
  readonly description: string;
  /** A current logical snapshot, not a grant to open collision or a writer. */
  current(): boolean;
  /** Independently query the actual selected static collider below its pick.
   * @returns A measured same-surface height, or no support in this scope. */
  contact(part: SitePartRange, point: SitePoint): number | undefined;
}

/** Do not silently omit an orphan, retired or additional Route owner when
 * resolving a saved edition. A genuine base survey has none. */
export function selectNativeRouteDisplay(journal: WorldJournal) {
  const { head, view } = journal.snapshot();
  const edition = editions.get(head.catalog);
  if (!edition) return { kind: "Invalid" } as const;
  const [entry, other] = view.byType(edition.type, undefined, 2);
  if (!entry && head.revision === 1) return { kind: "Original" } as const;
  return head.revision !== 2 || other || entry?.status !== "live"
    ? ({ kind: "Invalid" } as const)
    : ({ kind: "Retained", owner: entry.id } as const);
}

/** @param journal - Recovered exact original World, normally a Continue fork.
 * @param kit - Exact link resolved by the same ordinary Site presentation.
 * @param plan - Independently re-read Site plan for this display.
 * @param owner - Sole retained verified Route entity, not a candidate pose.
 * @param signal - Read/viewport lifetime. @returns Original attributed geometry,
 * SDK Route draws and its own indexed contact inspection. No dynamic colliders. */
export async function restoreNativeRouteDisplay(
  journal: WorldJournal,
  kit: SiteInstallation,
  plan: SitePlan,
  owner: DurableId,
  signal: AbortSignal,
): Promise<NativeRouteAttachment | undefined> {
  signal.throwIfAborted();
  const { head, view } = journal.snapshot();
  const current = () => !signal.aborted && journal.head() === head && journal.read() === view;
  const edition = editions.get(head.catalog);
  if (!edition || head.catalog !== kit.metadata.lock) return;
  const proved = await edition.recover(journal, owner, signal);
  if (!proved || !current() || canonicalJson(proved.plan) !== canonicalJson(plan)) return;
  const { asset, geometry, contacts, original } = proved;
  const construction = validatePreparedAsset(asset.recipe).construction;
  if (
    asset.pose.position.some((v) => v !== 0) ||
    asset.pose.rotation.some((v, i) => v !== (i === 3 ? 1 : 0)) ||
    original.owners.some(({ id }) => id === owner) ||
    original.nextSurface !== undefined ||
    contacts.length !== geometry.length
  )
    return;

  const available =
    siteOutputBytes -
    geometryBytes(original.batches) -
    geometry.reduce(
      (bytes, batch) =>
        bytes + batch.positions.byteLength + batch.normals.byteLength + batch.indices.byteLength,
      0,
    ) -
    contacts.reduce(
      (bytes, mesh) => bytes + mesh.positions.byteLength + mesh.indices.byteLength,
      0,
    );
  if (available <= 0) return;
  const { batches } = roadDraws(
    {
      members: geometry.map((part) => ({ owner, geometry: part, slots: construction.slots })),
    },
    available,
  );
  const pieces = new Map(geometry.map((part, i) => [part.id as string, contacts[i]]));
  const bounds = {
    min: [
      Math.min(original.bounds.min[0], construction.bounds.min[0]),
      Math.min(original.bounds.min[1], construction.bounds.min[1]),
      Math.min(original.bounds.min[2], construction.bounds.min[2]),
    ],
    max: [
      Math.max(original.bounds.max[0], construction.bounds.max[0]),
      Math.max(original.bounds.max[1], construction.bounds.max[1]),
      Math.max(original.bounds.max[2], construction.bounds.max[2]),
    ],
  } as const;
  return {
    kind: "native-route",
    description: edition.description,
    current,
    geometry: {
      ...original,
      bounds,
      owners: [...original.owners, { id: owner, bounds: construction.bounds }],
      batches: [...original.batches, ...batches],
    },
    contact(part, [x, y, z]) {
      const mesh = pieces.get(part.part);
      if (!current() || part.owner !== owner || !mesh || ![x, y, z].every(Number.isFinite)) return;
      // Do not let a visually picked side report support just because the
      // underside or adjacent grade is nearby. Measure the same local point;
      // 0.002 m accommodates camera/Float32 ray roundoff only, not gaps.
      const tolerance = 0.002;
      const ray = new Ray(new Vector3(x, y + 0.125, z), new Vector3(0, -1, 0), 0.25);
      const corners = [new Vector3(), new Vector3(), new Vector3()] as const;
      let distance = Infinity;
      for (let i = 0; i < mesh.indices.length; i += 3) {
        for (const k of [0, 1, 2] as const) {
          const p = 3 * Number(mesh.indices[i + k]);
          corners[k].set(
            Number(mesh.positions[p]),
            Number(mesh.positions[p + 1]),
            Number(mesh.positions[p + 2]),
          );
        }
        const hit = ray.intersectsTriangle(...corners);
        if (hit && hit.distance >= 0 && hit.distance <= ray.length)
          distance = Math.min(distance, hit.distance);
      }
      const contact = y + 0.125 - distance;
      if (Math.abs(contact - y) <= tolerance) return contact;
      return undefined;
    },
  };
}
