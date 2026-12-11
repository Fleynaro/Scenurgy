import { Material } from "@babylonjs/core/Materials/material";
import { MultiMaterial } from "@babylonjs/core/Materials/multiMaterial";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { SubMesh } from "@babylonjs/core/Meshes/subMesh";
import type { Scene } from "@babylonjs/core/scene";
import type { GeometryBatch } from "@scenurgy/asset-sdk";
import { surfaceCellMetres } from "@scenurgy/contracts";
import { pavement } from "./river-house-render-batches";
import { constructionReviewSlots, packMaterialSurfaces } from "../../rendering/material-batches";
import type { OperationObservation } from "@scenurgy/telemetry";
import type { restoreRiverHouseSite } from "../river-site-generation";

/** Only a cold, accepted projection is eligible. The adapter never generates or publishes a World. */
type HouseSite = NonNullable<Awaited<ReturnType<typeof restoreRiverHouseSite>>>;
type Buffers = Pick<GeometryBatch, "positions" | "normals" | "indices">;

/** Review colors are presentation-only, not an assertion about a substance or an optical response.
 * The key for each house finish is the provider's actual stable slot, never a guessed façade normal. */
const colors = {
  ground: "#9a9d6c",
  water: "#39829a",
  path: "#c4a781",
  stone: "#aba59a",
  plaster: "#e6d9b8",
  timber: "#73513a",
  slate: "#476071",
} as const;
type Finish = keyof typeof colors;

/** Explicitly own the GPU handles, not the World or the camera. Disposing twice is harmless. */
export interface RiverHouseRenderLease {
  /** Native scene meshes; a host can inspect exact uploaded triangles/picks or register shadows. */
  readonly shell: Mesh;
  readonly ground: Mesh;
  readonly river: Mesh;
  readonly path: Mesh;
  /** @param renderedFace - Babylon mesh-global triangle id.
   * @returns Original geometry face for semantic part lookup, or undefined after disposal/outside the batch. */
  sourceFaceAt(renderedFace: number): number | undefined;
  /** Release only this lease's geometries and materials, including any multi-material. */
  dispose(): void;
}

/**
 * Install a bounded, read-only composed site. No redraw of the shell footprint, manual adjustment
 * to the entrance height, new terrain sampler or duplicate water plane is involved. Rendering does
 * not certify movement, structural support or game readiness.
 * @param scene - Host-owned right-handed Babylon scene; camera, lights and paint scheduling remain with host.
 * @param site - Materialized result of restoring a committed five-role river house World.
 * @param observe - Optional OpenTelemetry observation factory; one aggregate per bounded installation.
 * @returns A lease over exactly four native meshes, or throws after cleanup on mismatched geometry.
 */
export function installRiverHouseRender(
  scene: Scene,
  site: HouseSite,
  observe?: (name: string) => Pick<OperationObservation, "finish">,
): RiverHouseRenderLease {
  const meshes: Mesh[] = [],
    materials = new Map<Finish, PBRMaterial>();
  let multi: MultiMaterial | undefined,
    success = false;
  let observation: Pick<OperationObservation, "finish"> | undefined;
  try {
    observation = observe?.("renderer.river_house.install");
  } catch {
    /* The exporter cannot own renderer readiness or allocation. */
  }
  const dispose = () => {
    for (const mesh of meshes.splice(0)) mesh.dispose(false, false);
    multi?.dispose(false, false);
    multi = undefined;
    for (const material of materials.values()) material.dispose(false, false);
    materials.clear();
  };
  try {
    const { tile, water, placement, house } = site;
    if (
      !scene.useRightHandedSystem ||
      water.frame !== tile.frame ||
      tile.frame !== house.siting.pose.frame ||
      water.cell.x !== tile.cell.x ||
      water.cell.z !== tile.cell.z
    )
      throw new Error("Mixed river house render frames");
    const floorM = house.siting.pose.floorMm / 1000;
    const surface = pavement(placement.footprints, floorM, house.siting.connector);
    const sources = [tile.geometry, water, house.shell.geometry, surface];
    // Refuse an oversized/empty upload before allocating any GPU resources. This is a scoped
    // site renderer, not an unbounded importer for arbitrary externally supplied assets.
    if (
      sources.some(
        (b) =>
          !b.positions.length ||
          b.positions.length % 3 ||
          b.normals.length !== b.positions.length ||
          !b.indices.length ||
          b.indices.length % 3 ||
          b.positions.length > 3 * 16_384 ||
          b.indices.length > 3 * 16_384,
      )
    )
      throw new RangeError("River house render budget exceeded or invalid buffers");
    const finish = (name: Finish) => {
      let m = materials.get(name);
      if (!m) {
        m = new PBRMaterial("river-house:" + name, scene);
        materials.set(name, m);
        m.albedoColor = Color3.FromHexString(colors[name]).toLinearSpace();
        m.metallic = 0;
        m.roughness = name === "water" ? 0.28 : name === "slate" ? 0.76 : 0.94;
        // The interior floor and paint touch the real terrain exactly. Bias only the ground's
        // depth comparison so neither floor nor path shimmers, without changing coordinates,
        // collider truth, charged clearance, or even the true door-to-path triangle picks.
        if (name === "ground") {
          m.zOffset = 1;
          m.zOffsetUnits = 2;
        }
      }
      return m;
    };
    const install = (name: string, data: Buffers): Mesh => {
      const mesh = new Mesh("river-house:" + name, scene);
      meshes.push(mesh); // Roll back even if sending a buffer to the GPU fails partway.
      const v = new VertexData();
      v.positions = data.positions;
      v.normals = data.normals;
      v.indices = data.indices;
      v.applyToMesh(mesh, false);
      mesh.sideOrientation = Material.CounterClockWiseSideOrientation;
      mesh.receiveShadows = true;
      return mesh;
    };
    const packed = packMaterialSurfaces(house.shell.geometry, constructionReviewSlots);
    const ground = install("terrain", tile.geometry),
      river = install("river", water),
      path = install("path", surface),
      shell = install("shell", { ...house.shell.geometry, indices: packed.indices });
    // Nature emits tile-local XZ. Siting and shell geometry are already frame-local; translating
    // them by the cell origin again would silently break picks as soon as another cell is used.
    ground.position.set(tile.cell.x * surfaceCellMetres, 0, tile.cell.z * surfaceCellMetres);
    river.position.copyFrom(ground.position);
    ground.material = finish("ground");
    river.material = finish("water");
    path.material = finish("path");
    // Ground holds the actual support; a coplanar surface marking must not intercept its picks.
    path.isPickable = false;
    multi = new MultiMaterial("river-house:bound-shell", scene);
    shell.material = multi;
    shell.releaseSubMeshes();
    for (const group of packed.groups) {
      const slotIndex = multi.subMaterials.length;
      multi.subMaterials.push(finish(group.slot));
      new SubMesh(
        slotIndex,
        0,
        shell.getTotalVertices(),
        group.firstIndex,
        group.indexCount,
        shell,
        shell,
        false,
      ).setBoundingInfo(shell.getBoundingInfo());
    }
    const sourceFaceAt = (face: number) =>
      meshes.length > 0 && Number.isSafeInteger(face) && face >= 0
        ? packed.sourceFaces[face]
        : undefined;
    success = true;
    return { ground, river, path, shell, sourceFaceAt, dispose };
  } finally {
    const triangleCount = meshes.reduce((sum, m) => sum + m.getTotalIndices() / 3, 0);
    if (!success) dispose();
    try {
      observation?.finish(success ? "ok" : "error", success ? "Installed" : "InstallFailed", {
        "scenurgy.renderer.triangles": triangleCount,
      });
    } catch {
      /* Failure to export is not failure to render. */
    }
  }
}
