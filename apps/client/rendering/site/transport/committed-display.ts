import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { Scene } from "@babylonjs/core/scene";
import type {
  SiteBatch,
  SiteBounds,
  SiteGeometry,
  SiteMaterial,
  SitePlan,
} from "@scenurgy/settlement-pack";
import type { SiteInstallation } from "@scenurgy/settlement-pack/specialists";
import type { WorldJournal } from "@scenurgy/world";
import { openFrontierReader } from "../../../compute/site";
import { frontierPacketBytes, geometryBytes, siteOutputBytes } from "../../../compute/site/packet";
import { upload } from "../batch-upload";
import type { ResidentFootprint } from "../../atmosphere/horizon";
import { fingerprint } from "../display-hash";
import type { SiteFrontierHost } from "../frontier-range";
import { anchorRoadGroup } from "./anchor";
import { applied, copyDraw, displayCheck, type DisplayRow } from "./display-streams";
import { roadDraws, roadDrawsCurrent } from "./draws";
import { placeRoadMember, roadPageBytes, snapshotRoadPage } from "./page-stock";
import { roadDisplayWitness, roadGroupCurrent, type RecoveredRoadGroup } from "./source";

/** A fresh exact recovery issued by the transport reader in the current World.
 * This is not a raw chapter, user-selected placement or any physics authority. */
export interface CommittedRoadDisplay {
  readonly journal: WorldJournal;
  readonly kit: SiteInstallation;
  readonly group: RecoveredRoadGroup;
}

/** Borrow the ordinary renderer's one Scene and its own pick attribution map.
 * The adapter owns only the meshes it adds and never disposes shared finishes. */
interface DisplayHost
  extends Pick<
    SiteFrontierHost,
    "kit" | "catalog" | "request" | "pool" | "borrowFrontier" | "telemetry" | "trace" | "current"
  > {
  readonly scene: Scene;
  readonly plan: SitePlan;
  readonly original: SiteGeometry;
  readonly batches: Map<AbstractMesh, SiteBatch>;
  readonly status: Pick<HTMLElement, "dataset">;
  material(slot: SiteMaterial): PBRMaterial;
  /** Borrow the existing scene's shadow map only after complete optical admission. */
  openShadows?(): (bounds?: ResidentFootprint) => void;
  /** Release presentation objects (e.g. an outline) derived from these meshes. */
  onWithdraw?(): void;
}

/** The attachment's framing and lifetime, without raw mesh access. */
export interface MountedCommittedRoadDisplay {
  readonly focus: SiteBounds;
  readonly triangles: number;
  current(): boolean;
  bounds(owner: string): SiteBounds | undefined;
  dispose(): void;
}

const mounted = new WeakMap<Scene, object>();
const presentation = new WeakMap<DisplayHost["status"], object>();
const pageCeiling = 3 * 1024 * 1024;
const digestBytes = 2 * 64;
const ownerMetadataBytes = 4096;

/** @returns A bounding box of the owner’s actual, placed optical vertices.
 * The local signed vertices are not rewritten; only the Scene draw has this
 * fixed origin. Coordinates here are for orbit framing, never occupancy. */
function framing(
  { positions, indices }: Pick<SiteBatch, "indices" | "positions">,
  origin: readonly [number, number],
): SiteBounds {
  const min: [number, number, number] = [Infinity, Infinity, Infinity],
    max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const index of indices)
    for (const k of [0, 1, 2] as const) {
      const value =
        Number(positions[3 * index + k]) + (k === 0 ? origin[0] : k === 2 ? origin[1] : 0);
      min[k] = Math.min(min[k], value);
      max[k] = Math.max(max[k], value);
    }
  if (![...min, ...max].every(Number.isFinite)) throw Error("Unframed committed road");
  return Object.freeze({ min: Object.freeze(min), max: Object.freeze(max) });
}

/** The fixed overlay and retained survey share one final rendered space. Measure
 * indexed geometry in that space, not the worker's metadata or local page bbox. */
function shadowFootprint(
  retained: readonly SiteBatch[],
  added: readonly DisplayRow[],
  origin: readonly [number, number],
): ResidentFootprint {
  let west = Infinity,
    east = -Infinity,
    north = Infinity,
    south = -Infinity;
  const expand = ({ min, max }: SiteBounds) => {
    west = Math.min(west, min[0]);
    east = Math.max(east, max[0]);
    north = Math.min(north, min[2]);
    south = Math.max(south, max[2]);
  };
  for (const row of retained) expand(framing(row, [0, 0]));
  for (const { batch } of added) expand(framing(batch, origin));
  return {
    x: (west + east) / 2,
    z: (north + south) / 2,
    halfWidth: (east - west) / 2,
    halfDepth: (south - north) / 2,
  };
}

/** @param host - The actual retained draw and original provider outside the
 * transport overlay. @param receipt - The exact same World's cold group.
 * @param signal - Optical view lifetime. @returns The visible part bounds
 * and their disposal/freshness lease. No bodies, actor, renderer fork or
 * World write are created by this optical attachment. */
export async function mountCommittedRoadDisplay(
  host: DisplayHost,
  { journal, kit, group }: CommittedRoadDisplay,
  signal: AbortSignal,
): Promise<MountedCommittedRoadDisplay> {
  signal.throwIfAborted();
  const { scene, batches, original, status, plan, request } = host;
  if (mounted.has(scene)) throw Error("Committed road display already owned");
  const witness = roadDisplayWitness(group, journal, kit);
  if (
    !witness ||
    host.kit !== kit ||
    host.catalog !== kit.metadata.lock ||
    !scene.useRightHandedSystem
  )
    throw Error("Foreign committed road display");
  const anchor = anchorRoadGroup(journal, kit, group, { request, plan });
  const token = {};
  mounted.set(scene, token);
  let dropped = false;
  const current = () =>
    !dropped &&
    !signal.aborted &&
    !scene.isDisposed &&
    host.current() &&
    host.kit === kit &&
    host.catalog === kit.metadata.lock &&
    mounted.get(scene) === token &&
    roadGroupCurrent(group, journal, kit);
  const check = () => {
    signal.throwIfAborted();
    if (!current()) throw Error("Retired committed road display");
  };
  const rows: DisplayRow[] = [];
  let firstFrame: ReturnType<Scene["onAfterRenderObservable"]["addOnce"]> | undefined;
  let published = false;
  let shadows: ((bounds?: ResidentFootprint) => void) | undefined;
  const dispose = () => {
    if (dropped) return;
    dropped = true;
    signal.removeEventListener("abort", dispose);
    scene.onBeforeRenderObservable.remove(beforeFrame);
    if (firstFrame) scene.onAfterRenderObservable.remove(firstFrame);
    scene.onDisposeObservable.remove(closeScene);
    if (mounted.get(scene) === token) mounted.delete(scene);
    if (presentation.get(status) === token) {
      presentation.delete(status);
      for (const key of [
        "committedRoad",
        "committedRoadRevision",
        "committedRoadOwner",
        "committedRoadOwners",
      ])
        Reflect.deleteProperty(status.dataset, key);
    }
    for (const { mesh } of rows) {
      batches.delete(mesh);
      mesh.dispose(true, false);
    }
    rows.length = 0;
    if (published) {
      // The Scene's common shadow listener is registered after beforeFrame.
      // Queue restoration before that same admission/render turn collects casters.
      shadows?.();
      try {
        host.onWithdraw?.();
      } catch {
        // A presentation listener does not own the geometry or its teardown.
      }
    }
  };
  const beforeFrame = scene.onBeforeRenderObservable.add(() => {
    if (!current()) dispose();
  });
  const closeScene = scene.onDisposeObservable.addOnce(dispose);
  signal.addEventListener("abort", dispose, { once: true });

  let transport: ReturnType<NonNullable<DisplayHost["borrowFrontier"]>> | undefined;
  try {
    check();
    if (2 * geometryBytes(original.batches) + digestBytes > siteOutputBytes)
      throw Error("Committed road retained display budget");
    // Detach all incoming stock before the first await: the issued wrapper
    // alone does not authenticate its mutable transfer arrays.
    const exact = snapshotRoadPage(journal, group, roadPageBytes);
    if (exact?.kind !== "Copied") throw Error("Incomplete committed road stock");
    transport = host.borrowFrontier?.(signal);
    const pool = transport ? { prepareAfterAdmission: transport.port } : host.pool;
    if (!pool) throw Error("Missing committed road transport");
    const [stillRetained, read] = await Promise.all([
      displayCheck(original.batches, witness.retained),
      openFrontierReader(pool, request, anchor.field, host.telemetry, host.trace, host.catalog),
    ]);
    check();
    const { geometry } = await read(anchor.cell, signal);
    transport?.release();
    transport = undefined;
    check();
    if (!geometry) throw Error("Missing committed road signed page");
    const sourceCharge =
      frontierPacketBytes(geometry) + geometryBytes(geometry.batches) + digestBytes;
    const remaining =
      pageCeiling -
      sourceCharge -
      exact.visualBytes -
      exact.contactBytes -
      exact.rows.length * ownerMetadataBytes;
    if (remaining < 0) throw Error("Committed road signed display budget");

    const land = geometry.batches.map(copyDraw);
    const [signed, verified] = await Promise.all([
      fingerprint({ batches: land }),
      Promise.all(exact.rows.map((row) => placeRoadMember(group, row))),
    ]);
    check();
    if (signed !== witness.signed || !stillRetained(original.batches) || verified.includes(false))
      throw Error("Unverified committed road display geometry");

    const drawPage = {
      members: exact.rows.map(({ part, geometry }) => ({
        owner: part.owner,
        geometry,
        slots: part.construction.slots,
      })),
    };
    const display = roadDraws(drawPage, remaining);
    const { origin } = group.source;
    const focus = exact.rows.find(({ part }) => part.kind === "lane");
    if (!focus) throw Error("Missing committed road lane");
    const ownerBounds = new Map(
      exact.rows.map((row) => [row.part.owner as string, framing(row.geometry, origin)]),
    );
    const frame = ownerBounds.get(focus.part.owner);
    if (!frame) throw Error("Missing committed road framing");

    for (const batch of [...land, ...display.batches]) {
      const finish = host.material(batch.material);
      const mesh = new Mesh("committed-road:" + batch.material, scene);
      rows.push({ mesh, batch, finish });
      mesh.setEnabled(false);
      mesh.position.set(origin[0], 0, origin[1]);
      upload(mesh, batch, finish);
    }
    check();
    if (
      !rows.every((row) => applied(row, scene, false, origin)) ||
      !roadDrawsCurrent(drawPage, display.batches)
    )
      throw Error("Unregistered committed road draw");
    // Do not even open the depth aperture while a worker or optical check is
    // pending. The borrowed listener is ordered after the revocation guard.
    const footprint = host.openShadows && shadowFootprint(original.batches, rows, origin);
    if (footprint) shadows = host.openShadows?.();
    // Publish only the complete checked set. Neither frame callbacks nor
    // custom pick predicates may see a partially authenticated owner.
    for (const { mesh, batch } of rows) {
      batches.set(mesh, batch);
      mesh.setEnabled(true);
    }
    published = true;
    if (footprint) shadows?.(footprint);
    firstFrame = scene.onAfterRenderObservable.addOnce(() => {
      if (!current()) return;
      presentation.set(status, token);
      Object.assign(status.dataset, {
        committedRoad: "visible",
        committedRoadRevision: String(group.revision),
        committedRoadOwner: focus.part.owner,
        committedRoadOwners: String(group.stock.length),
      });
    });
    return Object.freeze({
      focus: frame,
      current,
      triangles: rows.reduce((n, { batch }) => n + batch.indices.length / 3, 0),
      bounds: (owner: string) => (current() ? ownerBounds.get(owner) : undefined),
      dispose,
    });
  } catch (error) {
    dispose();
    throw error;
  } finally {
    transport?.release();
  }
}
