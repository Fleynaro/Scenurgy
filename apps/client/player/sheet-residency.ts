import { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Geometry } from "@babylonjs/core/Meshes/geometry";
import { canonicalHash, parseDurableId } from "@scenurgy/contracts";
import type { DurableId } from "@scenurgy/contracts";
import { DetailResidency } from "@scenurgy/generation";
import type { DetailHost, DetailUnit } from "@scenurgy/generation";
import { reduceSheet } from "../rendering/static-surfaces/compact";
import { checkSheetBoundary, sheetLimit } from "../rendering/static-surfaces/lattice";
import type { FaceGrid, FaceSheet } from "../rendering/static-surfaces/lattice";
import { readSurface, uploadSurface } from "../rendering/static-surfaces/upload";

export type SheetObservation = NonNullable<DetailHost<unknown>["observe"]>;
export type SheetTier = "cells" | "patches";
interface Source {
  readonly owner: DurableId;
  readonly frame: DurableId;
  readonly pin: string;
  readonly grid: FaceGrid;
  readonly source: FaceSheet;
  current(): boolean;
}
interface Resident {
  readonly tier: SheetTier;
  readonly geometry: Geometry;
  readonly stage?: Mesh;
  readonly vertices: number;
  readonly triangles: number;
}

// Babylon retains existing submeshes if their bounds *fit* the new
// geometry. On a return to a larger stream this would draw only the old
// prefix and silently hide the rear wall even though all indices exist.
const fullDraw = (mesh: Mesh) => {
  const range = mesh.subMeshes[0];
  return (
    mesh.subMeshes.length === 1 &&
    !!range &&
    range.materialIndex === 0 &&
    range.indexStart === 0 &&
    range.indexCount === mesh.getTotalIndices() &&
    range.verticesStart === 0 &&
    range.verticesCount === mesh.getTotalVertices()
  );
};
const sizeOf = (sheet: FaceSheet) =>
  sheet.positions.byteLength + sheet.normals.byteLength + sheet.indices.byteLength;
const matches = (a: FaceSheet, b: FaceSheet) =>
  (["positions", "normals", "indices"] as const).every(
    (k) => a[k].length === b[k].length && a[k].every((x, i) => Object.is(x, b[k][i])),
  );

/** @param target - The live original, with its own material/observer/spatial identity.
 * @param grant - Privately retained, independent copy authenticated against a binding.
 * @param signal - Attempt lifetime. @param observe - Optional detail preparation telemetry.
 * @returns A two-slot visual residency scope. The native shape and all motion
 * leases are owned elsewhere. No cache or lease is shared across Worlds or forks. */
export async function leaseSheet(
  target: Mesh,
  grant: Source,
  signal: AbortSignal,
  observe?: SheetObservation,
) {
  const { owner, frame, pin, grid, source } = grant;
  const scene = target.getScene(),
    material = target.material,
    origin = target.geometry;
  let closed = false,
    starting = true,
    pending = false;
  const live = () =>
    !closed &&
    !signal.aborted &&
    grant.current() &&
    !scene.isDisposed &&
    !target.isDisposed() &&
    target.material === material &&
    fullDraw(target) &&
    target.computeWorldMatrix(true).isIdentity();
  const unit = async (tier: SheetTier): Promise<DetailUnit> => ({
    id: parseDurableId("surface:" + tier, ""),
    owner,
    frame,
    requires: [],
    maxBytes: sheetLimit,
    recipe: await canonicalHash({ pin, tier, scheme: 1 }),
  });
  const [cells, patches] = await Promise.all([unit("cells"), unit("patches")]);
  if (!live() || !origin || target.geometry !== origin || !matches(readSurface(target), source))
    return;
  // One complete CPU sheet is kept separately as an immutable rebuild source.
  // At most the current and one proposed Babylon resource coexist. Charges
  // are their logical numeric bytes, not a graphics-driver memory estimate.
  const stream = new DetailResidency<Resident>(
    {
      lookup: (id) => (id === cells.id ? cells : id === patches.id ? patches : undefined),
      ...(observe && { observe }),
      load(request, stop) {
        stop.throwIfAborted();
        if (!live()) throw Error("Retired sheet");
        const tier = request.id === cells.id ? "cells" : "patches";
        const output = tier === "cells" ? source : reduceSheet(grid, source);
        if (!output) throw Error("No useful reduction");
        const stage = starting ? undefined : new Mesh("staging-" + tier, scene);
        try {
          if (stage) {
            stage.setEnabled(false);
            stage.isPickable = false;
            uploadSurface(stage, output);
          }
          const mesh = stage ?? target;
          const geometry = mesh.geometry;
          if (!geometry || !fullDraw(mesh) || !matches(readSurface(mesh), output))
            throw Error("Unverified upload");
          const value: Resident = {
            tier,
            geometry,
            ...(stage && { stage }),
            vertices: mesh.getTotalVertices(),
            triangles: mesh.getTotalIndices() / 3,
          };
          return Promise.resolve({ value, bytes: sizeOf(output) });
        } catch (error) {
          stage?.dispose();
          throw error;
        }
      },
      dispose({ value }) {
        // Only detach retired buffers. The renderer still owns whichever
        // representation is attached when the complete scope shuts down.
        if (value.stage && !value.stage.isDisposed()) value.stage.dispose();
        if (value.geometry !== target.geometry && !value.geometry.isDisposed())
          value.geometry.dispose();
      },
    },
    { maxUnits: 2, maxLeases: 2, maxBytes: 2 * sheetLimit, maxReads: 2, maxRunning: 1 },
  );
  const first = stream.acquire([cells], "visible");
  if (first.kind !== "Leased") throw Error("No initial visual residency");
  const initial = (await first.lease.ready) === "Ready" && first.lease.read(cells);
  starting = false;
  if (!initial || !live() || target.geometry !== initial.geometry) {
    await stream.close();
    return;
  }
  let active = { value: initial, lease: first.lease };
  const current = () =>
    live() &&
    active.lease.isReady() &&
    target.geometry === active.value.geometry &&
    !active.value.geometry.isDisposed();
  const dispose = () => {
    if (closed) return;
    closed = true;
    signal.removeEventListener("abort", dispose);
    void stream.close();
  };
  signal.addEventListener("abort", dispose, { once: true });
  /** @param tier - A presentation request, never a physics readiness flag.
   * @param wanted - Re-sampled after asynchronous preparation; an obsolete camera request must never publish.
   * @returns False leaves the prior resident active if the request was refused. */
  async function select(tier: SheetTier, wanted?: () => boolean) {
    if (!current() || pending || (wanted && !wanted())) return false;
    if (tier === active.value.tier) return true;
    const ref = tier === "patches" ? patches : cells;
    const demand = stream.acquire([ref], "visible");
    if (demand.kind !== "Leased") return false;
    pending = true;
    try {
      const next = (await demand.lease.ready) === "Ready" && demand.lease.read(ref);
      if (
        !next ||
        !next.stage ||
        next.stage.geometry !== next.geometry ||
        (wanted && !wanted()) ||
        !current()
      )
        return false;
      try {
        const candidate = readSurface(next.stage),
          prior = readSurface(target);
        // No full-sheet scan on the render loop. Do recheck the outgoing
        // presentation at every handoff, including return to the full range.
        if (active.value.tier === "cells") {
          if (!matches(prior, source)) return false;
        } else checkSheetBoundary(grid, source, prior);
        if (tier === "cells" && !matches(candidate, source)) return false;
        checkSheetBoundary(grid, source, candidate);
      } catch {
        return false;
      }
      const old = active;
      // One synchronous commit on one live mesh, no enabled overlap, no
      // invisible frame and no change of inspector identity or contact.
      try {
        target.releaseSubMeshes();
        next.geometry.applyToMesh(target);
        if (
          !live() ||
          target.geometry !== next.geometry ||
          target.getTotalIndices() !== next.triangles * 3
        )
          throw Error("Incomplete display handoff");
        next.stage.dispose();
      } catch {
        if (!target.isDisposed() && !old.value.geometry.isDisposed()) {
          target.releaseSubMeshes();
          old.value.geometry.applyToMesh(target);
          if (!fullDraw(target)) target.subdivide(1);
        }
        return false;
      }
      active = { value: next, lease: demand.lease };
      old.lease.release();
      return true;
    } finally {
      if (active.lease !== demand.lease) demand.lease.release();
      pending = false;
    }
  }
  return {
    owner,
    frame,
    pin,
    current,
    select,
    dispose,
    stats: () => stream.stats(),
    read: () =>
      current()
        ? {
            tier: active.value.tier,
            triangles: active.value.triangles,
            vertices: active.value.vertices,
          }
        : undefined,
  };
}
