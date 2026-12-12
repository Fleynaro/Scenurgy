import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Material } from "@babylonjs/core/Materials/material";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import "@babylonjs/core/Meshes/instancedMesh";
import "@babylonjs/core/Meshes/thinInstanceMesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import type { Scene } from "@babylonjs/core/scene";
import { isSurfaceCell, surfaceCellMetres, surfaceGridVersion } from "@scenurgy/contracts";
import type { DurableId, LocalId, SurfaceCell, Vec3 } from "@scenurgy/contracts";
import { buildCoarseTreePrototype, vegetationVersion } from "@scenurgy/nature-pack";
import type { VegetationCandidate, VegetationTile } from "@scenurgy/nature-pack";
import type { GeometryBatch } from "@scenurgy/asset-sdk";
import type { OperationObservation } from "@scenurgy/telemetry";
import { WindowHorizon } from "../../rendering/atmosphere/horizon";
import type { ResidentFootprint } from "../../rendering/atmosphere/horizon";
import { surfaceAtFace } from "../../rendering/preview-surfaces";

/** Host-owned pins. A worker cannot authorize its own changed frame, recipe, ground or owner. */
export interface TreeTileExpectation {
  readonly frame: DurableId;
  readonly owner: SurfaceCell;
  readonly recipeDigest: string;
  readonly groundDigest: string;
}
/** Admission is per owner tile. A streaming host must also bound simultaneous tile leases. */
export interface TreeLeaseOptions {
  /** Frame origin represented by Babylon XYZ=0. Rebase before uploading distant cells. */
  readonly originCell?: SurfaceCell;
  /** Use the identical optical footprint as the surface beneath the stand. */
  readonly horizon?: ResidentFootprint;
  /** Number of unique accepted trees, each drawn once as bark and once as needles. */
  readonly maxInstances?: number;
  /** Effective triangles drawn across all physical copies, not the two source mesh sizes alone. */
  readonly maxTriangles?: number;
  readonly observe?: (name: "nature.tree.install") => Pick<OperationObservation, "finish">;
}
/** Owns every GPU buffer, mesh and material it created; the scene, camera and engine are borrowed. */
export interface TreeTileLease {
  readonly instanceCount: number;
  readonly triangles: number;
  readonly drawMeshes: number;
  /** @returns Borrowed instanced pages, empty after disposal. Visibility and
   * lifetime remain with this lease; consumers never enable or retain a copy. */
  activeMeshes(): readonly Mesh[];
  /** Polls both native instanced material variants, even while disabled. No implicit visibility change. */
  isReady(): boolean;
  /** @param cell - Nearby display origin. Translate the two prototypes, never rewrite all
   * instance buffers or alter the stable logical feature addresses. */
  rebase(cell: SurfaceCell): void;
  /** @param enabled - Present or hide whole tile; a disposed lease cannot be resurrected. */
  setEnabled(enabled: boolean): void;
  /** @param index - Babylon thin-instance index from either mesh. @returns Its original site key if live. */
  keyAt(index: number): string | undefined;
  /** @param mesh - Native pick candidate. @returns Whether this lease owns its prototype. */
  owns(mesh: AbstractMesh): boolean;
  /** @param mesh - Picked prototype. @param face - Mesh-local triangle. @param index - Actual thin-instance index.
   * @returns Visual feature identity, surface and rebased placement from the checked projection. */
  inspect(
    mesh: AbstractMesh,
    face: number,
    index: number,
  ):
    | {
        key: string;
        part: LocalId;
        material: LocalId;
        position: Vec3;
        cell: SurfaceCell;
        growth?: { species: string; vigour: number; maturity: number };
      }
    | undefined;
  /** Idempotently release prototypes, two instance buffers and both material owners. */
  dispose(): void;
}

const record = (v: unknown): v is Readonly<Record<string, unknown>> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const pin = (v: unknown): v is string =>
  typeof v === "string" && v.length === 64 && /^[a-f0-9]+$/u.test(v);
const integer = (v: unknown, min: number, max: number): v is number =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= min && v <= max;
/** @param input - Untrusted worker payload. @param expected - Independent approved projection.
 * @returns A detached, bounded copy with proven half-open ownership and unique ordered logical slots.
 * The decoder validates transport integrity, not server authority, procedural eligibility or terrain physics.
 */
export function decodeTreeTile(input: unknown, expected: TreeTileExpectation): VegetationTile {
  if (
    !isSurfaceCell(expected.owner) ||
    !pin(expected.groundDigest) ||
    !pin(expected.recipeDigest) ||
    !record(input) ||
    input.version !== vegetationVersion ||
    input.grid !== surfaceGridVersion ||
    input.frame !== expected.frame ||
    !record(input.owner) ||
    input.owner.x !== expected.owner.x ||
    input.owner.z !== expected.owner.z ||
    input.recipeDigest !== expected.recipeDigest ||
    input.groundDigest !== expected.groundDigest ||
    !Array.isArray(input.candidates) ||
    input.candidates.length > 64
  )
    throw new Error("Invalid or stale vegetation tile");
  const owner = Object.freeze({ x: expected.owner.x || 0, z: expected.owner.z || 0 }),
    sites: VegetationCandidate[] = [];
  const originX = owner.x * surfaceCellMetres,
    originZ = owner.z * surfaceCellMetres;
  let previous = -1,
    scope: string | undefined;
  for (const v of input.candidates as readonly unknown[]) {
    if (
      !record(v) ||
      !integer(v.ordinal, previous + 1, 63) ||
      !integer(v.xM, originX, originX + surfaceCellMetres - 1) ||
      !integer(v.zM, originZ, originZ + surfaceCellMetres - 1) ||
      !integer(v.heightMm, -4_000_000, 4_000_000) ||
      !integer(v.radiusMm, 1, 32_000) ||
      !integer(v.priority, 0, 0xffffffff) ||
      typeof v.key !== "string" ||
      v.key.length > 108
    )
      throw new Error("Invalid or unowned vegetation site");
    const prefix = v.key.slice(0, 64);
    if (
      !pin(prefix) ||
      (scope !== undefined && prefix !== scope) ||
      v.key !== [prefix, owner.x, owner.z, v.ordinal].join("/")
    )
      throw new Error("Invalid vegetation feature address");
    scope = prefix;
    previous = v.ordinal;
    sites.push(
      Object.freeze({
        ordinal: v.ordinal,
        xM: v.xM,
        zM: v.zM,
        heightMm: v.heightMm,
        radiusMm: v.radiusMm,
        priority: v.priority,
        key: v.key,
      }),
    );
  }
  return Object.freeze({
    version: vegetationVersion,
    grid: surfaceGridVersion,
    frame: expected.frame,
    owner,
    recipeDigest: expected.recipeDigest,
    groundDigest: expected.groundDigest,
    candidates: Object.freeze(sites),
  });
}

/** @param matrix - Target 16-float Babylon column-major instance matrix. @param offset - Float offset.
 * @param c - Site in logical frame metres. @param ox - Owner X origin (m). @param oz - Owner Z origin (m).
 * @param crown - Use wide canopy scale instead of the measured horizontal trunk radius.
 */
function writeMatrix(
  matrix: Float32Array,
  offset: number,
  c: VegetationCandidate,
  ox: number,
  oz: number,
  crown: boolean,
): void {
  const r = c.radiusMm / 1000,
    yaw = 2 * Math.PI * ((c.priority & 0xffff) / 65536);
  // The high priority bits provide cosmetic variation only. Neither changes the logical key,
  // accepted ground anchor, occupied trunk radius, nor the ecological spacing rule.
  const height = r * (12 + 4 * ((c.priority >>> 16) / 65536)),
    width = crown ? r * (3.2 + 1.2 * (((c.priority >>> 8) & 255) / 256)) : r;
  const x = Math.cos(yaw) * width,
    z = Math.sin(yaw) * width;
  matrix[offset] = x;
  matrix[offset + 2] = -z;
  matrix[offset + 5] = height;
  matrix[offset + 8] = z;
  matrix[offset + 10] = x;
  matrix[offset + 12] = c.xM - ox;
  matrix[offset + 13] = c.heightMm / 1000;
  matrix[offset + 14] = c.zM - oz;
  matrix[offset + 15] = 1;
}

/** @param scene - Existing Babylon scene. @param source - Typed or unknown structured-cloned site tile.
 * @param expected - Independently admitted owner, frame, recipe and complete ground pin.
 * @param options - Local device caps, floating origin and optional parented OpenTelemetry observation.
 * @returns A disabled, explicitly owned lease (including valid empty tiles). Preparing it changes no World facts.
 */
export function installTreeTile(
  scene: Scene,
  source: unknown,
  expected: TreeTileExpectation,
  options: TreeLeaseOptions = {},
): TreeTileLease {
  let span: Pick<OperationObservation, "finish"> | undefined;
  try {
    span = options.observe?.("nature.tree.install");
  } catch {
    /* An exporter cannot disable foliage. */
  }
  const meshes: Mesh[] = [],
    materials: PBRMaterial[] = [],
    prototypes = new Map<AbstractMesh, Pick<GeometryBatch, "id" | "surfaces">>();
  let sites: readonly VegetationCandidate[] = [];
  let success = false,
    disposed = false,
    count = 0,
    triangles = 0;
  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    sites = [];
    prototypes.clear();
    for (const mesh of meshes.splice(0)) mesh.dispose();
    for (const material of materials.splice(0)) material.dispose();
  };
  try {
    const tile = decodeTreeTile(source, expected),
      cell = tile.owner,
      origin = options.originCell ? { ...options.originCell } : { x: 0, z: 0 };
    count = tile.candidates.length;
    triangles = count * 128;
    const maxInstances = options.maxInstances ?? 64,
      maxTriangles = options.maxTriangles ?? 8192;
    if (
      !isSurfaceCell(origin) ||
      Math.abs(tile.owner.x - origin.x) > 128 ||
      Math.abs(tile.owner.z - origin.z) > 128
    )
      throw new Error("Rebase tree tile to a nearby presentation origin");
    if (
      !Number.isSafeInteger(maxInstances) ||
      maxInstances < 0 ||
      !Number.isSafeInteger(maxTriangles) ||
      maxTriangles < 0 ||
      count > maxInstances ||
      triangles > maxTriangles
    )
      throw new Error("Tree presentation budget exceeded");
    if (scene.isDisposed) throw new Error("Tree scene already disposed");
    if (count > 0) {
      if (!scene.getEngine().getCaps().instancedArrays)
        throw new Error("Tree presentation needs native instancing");
      const prototype = buildCoarseTreePrototype(),
        ox = tile.owner.x * surfaceCellMetres,
        oz = tile.owner.z * surfaceCellMetres;
      const part = (geometry: GeometryBatch, crown: boolean): void => {
        // Register each allocation with the cleanup ledger immediately, including partial uploads.
        // No individual TransformNode, Mesh or draw call is created for each plant.
        const name = ["tree", tile.owner.x, tile.owner.z, geometry.id].join(":");
        const mesh = new Mesh(name, scene);
        meshes.push(mesh);
        prototypes.set(mesh, { id: geometry.id, surfaces: geometry.surfaces });
        mesh.setEnabled(false);
        const material = new PBRMaterial(name + ":finish", scene);
        materials.push(material);
        if (options.horizon) new WindowHorizon(material, () => options.horizon);
        material.albedoColor = crown
          ? new Color3(0.105, 0.245, 0.115)
          : new Color3(0.165, 0.082, 0.04);
        material.roughness = crown ? 0.88 : 0.96;
        material.metallic = 0;
        const vertex = new VertexData();
        vertex.positions = geometry.positions;
        vertex.normals = geometry.normals;
        vertex.indices = geometry.indices;
        vertex.applyToMesh(mesh, false);
        mesh.sideOrientation = Material.CounterClockWiseSideOrientation;
        mesh.material = material;
        mesh.isPickable = true;
        mesh.thinInstanceEnablePicking = true;
        mesh.position.set(
          (tile.owner.x - origin.x) * surfaceCellMetres,
          0,
          (tile.owner.z - origin.z) * surfaceCellMetres,
        );
        const matrices = new Float32Array(16 * count);
        tile.candidates.forEach((site, i) => {
          writeMatrix(matrices, i * 16, site, ox, oz, crown);
        });
        mesh.thinInstanceSetBuffer("matrix", matrices, 16, true);
        mesh.computeWorldMatrix(true);
      };
      part(prototype.trunk, false);
      part(prototype.crown, true);
    }
    sites = tile.candidates;
    success = true;
    return Object.freeze({
      instanceCount: count,
      triangles,
      drawMeshes: meshes.length,
      activeMeshes: () => meshes,
      isReady(): boolean {
        if (disposed || scene.isDisposed) return false;
        // Start/advance compilation for both materials in one polling tick. A first false result
        // on bark must not defer even starting the needle shader on slow/budgeted devices.
        let ready = true;
        for (const mesh of meshes) ready = mesh.isReady(true, true) && ready;
        return ready;
      },
      rebase(next: SurfaceCell) {
        if (disposed) return;
        if (
          !isSurfaceCell(next) ||
          Math.abs(cell.x - next.x) > 128 ||
          Math.abs(cell.z - next.z) > 128
        )
          throw Error("Tree origin outside display precision envelope");
        origin.x = next.x;
        origin.z = next.z;
        for (const mesh of meshes) {
          mesh.position.set(
            (cell.x - origin.x) * surfaceCellMetres,
            0,
            (cell.z - origin.z) * surfaceCellMetres,
          );
          mesh.computeWorldMatrix(true);
        }
      },
      setEnabled(enabled: boolean) {
        if (!disposed) for (const mesh of meshes) mesh.setEnabled(enabled);
      },
      keyAt(i: number) {
        return Number.isInteger(i) ? sites[i]?.key : undefined;
      },
      owns: (mesh: AbstractMesh) => prototypes.has(mesh),
      inspect(mesh: AbstractMesh, face: number, index: number) {
        const prototype = prototypes.get(mesh),
          site = Number.isInteger(index) ? sites[index] : undefined;
        const surface = prototype && surfaceAtFace(prototype.surfaces, face);
        if (!site || !prototype || !surface) return undefined;
        const position: Vec3 = [
          site.xM - origin.x * surfaceCellMetres,
          site.heightMm / 1000,
          site.zM - origin.z * surfaceCellMetres,
        ];
        return { key: site.key, part: prototype.id, material: surface.slot, position, cell };
      },
      dispose,
    });
  } finally {
    if (!success) dispose();
    try {
      span?.finish(success ? "ok" : "error", success ? "Installed" : "Rejected", {
        "scenurgy.tree.instances": count,
        "scenurgy.tree.triangles": triangles,
        "scenurgy.tree.meshes": meshes.length,
      });
    } catch {
      /* A failing exporter cannot leak GPU buffers or convert rejection into success. */
    }
  }
}
