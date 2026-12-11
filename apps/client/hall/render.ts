import { Material } from "@babylonjs/core/Materials/material";
import { MultiMaterial } from "@babylonjs/core/Materials/multiMaterial";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { SubMesh } from "@babylonjs/core/Meshes/subMesh";
import type { Scene } from "@babylonjs/core/scene";
import type { GeometryBatch } from "@scenurgy/asset-sdk";
import type { OperationObservation } from "@scenurgy/telemetry";
import { constructionReviewSlots, packMaterialSurfaces } from "../rendering/material-batches";

/** The logical hall, physical staircase and exterior approach remain independently attributable.
 * This projection consumes geometry from a verified cold read, not a second generation request. */
export type HallRenderLayer = "shell" | "stair" | "exterior";
export type HallRenderSources = Readonly<Record<HallRenderLayer, GeometryBatch>>;

/** Native handles owned exclusively by one bounded hall upload. */
export interface HallRenderLease {
  readonly meshes: Readonly<Record<HallRenderLayer, Mesh>>;
  /** @param layer - Physical source of the pick. @param face - Babylon mesh-global triangle index.
   * @returns The original provider's triangle number for semantic attribution, or nothing after eviction. */
  sourceFaceAt(layer: HallRenderLayer, face: number): number | undefined;
  /** Release meshes, multi-materials, and shared slot materials once. The scene and camera belong to the host. */
  dispose(): void;
}

/** Constant-factor review swatches map stable provider slots, not inferred geometry or a proposed release palette. */
const palette = {
  stone: "#a49c87",
  plaster: "#eadac0",
  timber: "#925e37",
  slate: "#405868",
} as const;

/** @param batch - Frame-space render data, already admitted by its provider.
 * @returns The bounded, index-only slot permutation used for the upload.
 * A malformed upstream buffer should never become an unbounded GPU allocation or change a pick. */
function checkedBatch(batch: GeometryBatch) {
  const n = batch.positions.length;
  if (
    !n ||
    n % 3 ||
    n > 3 * 16384 ||
    batch.normals.length !== n ||
    !batch.positions.every(Number.isFinite) ||
    !batch.normals.every(Number.isFinite)
  )
    throw new RangeError("Invalid hall vertex stream");
  // Fine-grained window piers and rails are separate attributable source parts. The explicit
  // hall partition bound does not widen the cottage budget or the native four-draw palette.
  const packed = packMaterialSurfaces(batch, constructionReviewSlots, 256);
  if (packed.indices.some((i) => i >= n / 3))
    throw new RangeError("Hall index exceeds source vertices");
  return packed;
}

/**
 * Upload a recovered 16×14 m reference hall to Babylon's right-handed metre frame. Three native
 * meshes retain separate semantic owners; the floor shaft and genuinely stepped collision profiles
 * are never filled, translated or smoothed to make the view look plausible. Only render buffers
 * cross this boundary: successful installation is not a physics-readiness ticket.
 * @param scene - Existing right-handed scene. This lease does not create a camera or run a render loop.
 * @param sources - Exact verified shell, stair and apron render batches in the same frame.
 * @param observe - Optional telemetry facade; exporter failure must not change resource ownership.
 * @returns A disposable native projection, or throws after rolling back every partial allocation.
 */
export function installHallRender(
  scene: Scene,
  sources: HallRenderSources,
  observe?: (phase: string) => Pick<OperationObservation, "finish">,
): HallRenderLease {
  const meshes: Mesh[] = [],
    tables: MultiMaterial[] = [],
    finishes = new Map<keyof typeof palette, PBRMaterial>(),
    originals = new Map<HallRenderLayer, Uint16Array>();
  let operation: Pick<OperationObservation, "finish"> | undefined,
    installed = false,
    triangles = 0;
  try {
    operation = observe?.("renderer.hall.install");
  } catch {
    // The optional observer does not own or fence this scene.
  }
  const dispose = () => {
    originals.clear();
    for (const m of meshes.splice(0)) m.dispose(false, false);
    for (const m of tables.splice(0)) m.dispose(false, false);
    for (const m of finishes.values()) m.dispose(false, false);
    finishes.clear();
  };
  try {
    if (!scene.useRightHandedSystem) throw new Error("Hall geometry requires a right-handed scene");
    // Complete bounded admission before the first GPU handle is acquired.
    const packed = {
      shell: checkedBatch(sources.shell),
      stair: checkedBatch(sources.stair),
      exterior: checkedBatch(sources.exterior),
    };
    const finish = (slot: keyof typeof palette) => {
      let material = finishes.get(slot);
      if (!material) {
        material = new PBRMaterial("hall:" + slot, scene);
        finishes.set(slot, material);
        material.albedoColor = Color3.FromHexString(palette[slot]).toLinearSpace();
        material.metallic = 0;
        material.roughness = slot === "slate" ? 0.77 : 0.9;
      }
      return material;
    };
    const upload = (key: HallRenderLayer): Mesh => {
      const batch = sources[key],
        draw = packed[key];
      const mesh = new Mesh("hall:" + key, scene);
      meshes.push(mesh);
      const data = new VertexData();
      data.positions = batch.positions;
      data.normals = batch.normals;
      data.indices = draw.indices;
      data.applyToMesh(mesh, false);
      mesh.sideOrientation = Material.CounterClockWiseSideOrientation;
      mesh.receiveShadows = true;
      const table = new MultiMaterial("hall:" + key + ":slots", scene);
      tables.push(table);
      mesh.material = table;
      mesh.releaseSubMeshes();
      for (const group of draw.groups) {
        const slotIndex = table.subMaterials.length;
        table.subMaterials.push(finish(group.slot));
        new SubMesh(
          slotIndex,
          0,
          mesh.getTotalVertices(),
          group.firstIndex,
          group.indexCount,
          mesh,
          mesh,
          false,
        ).setBoundingInfo(mesh.getBoundingInfo());
      }
      originals.set(key, draw.sourceFaces);
      triangles += draw.indices.length / 3;
      return mesh;
    };
    const result = { shell: upload("shell"), stair: upload("stair"), exterior: upload("exterior") };
    installed = true;
    return {
      meshes: result,
      sourceFaceAt: (key, face) =>
        Number.isSafeInteger(face) && face >= 0 ? originals.get(key)?.[face] : undefined,
      dispose,
    };
  } finally {
    if (!installed) dispose();
    try {
      operation?.finish(installed ? "ok" : "error", installed ? "Installed" : "InstallFailed", {
        "scenurgy.renderer.triangles": triangles,
        "scenurgy.renderer.meshes": meshes.length,
      });
    } catch {
      // Neither the mutable scene nor its handles escape into the diagnostics channel.
    }
  }
}
