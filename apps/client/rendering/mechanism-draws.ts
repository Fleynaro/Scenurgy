import { Matrix } from "@babylonjs/core/Maths/math.vector";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Material } from "@babylonjs/core/Materials/material";
import type { Scene } from "@babylonjs/core/scene";
import type { GalleryModel } from "@scenurgy/asset-sdk";
import type { MechanismPose } from "@scenurgy/asset-runtime/mechanisms";
import { ClearFinish } from "../gallery/rendering/clear-finish";
import { Microstructure } from "../gallery/rendering/microstructure";
import { PanelPatina } from "../gallery/rendering/patina";
import { bindMechanisms } from "../gallery/interactions/partition";
import { AffineDraw, applyMechanismTransform, ownerOf } from "../gallery/interactions/player";

/** Static and moving render batches in the verifier's asset frame. The host
 * owns lifecycle and chooses authoritative poses; this adapter owns no clock. */
export function mountMechanismDraws(scene: Scene, model: GalleryModel) {
  const surfaces = new Map<string, PBRMaterial>();
  const moving = new Map<string, boolean>();
  const draws = new Map<string, Mesh[]>();
  for (const control of model.mechanisms?.controls ?? [])
    for (const output of control.outputs)
      moving.set(output.part, moving.get(output.part) === true || output.kind === "axialScale");
  for (const batch of bindMechanisms(model).meshes) {
    const owner = ownerOf(batch);
    const affine = moving.get(owner);
    const mesh = affine ? new AffineDraw(batch.part, scene) : new Mesh(batch.part, scene);
    const data = new VertexData();
    data.positions = batch.positions;
    data.indices = batch.indices;
    if (batch.normals) data.normals = batch.normals;
    if (batch.colors) data.colors = batch.colors;
    data.applyToMesh(mesh);
    // Object-space detail must travel with the wood grain on the moving
    // member rather than swim through the world as a drawer slides.
    if (batch.detail?.strength)
      mesh.setVerticesData("detailCoord", batch.flow ?? batch.positions, false, batch.flow ? 2 : 3);
    mesh.sideOrientation = Material.CounterClockWiseSideOrientation;
    if (affine === undefined) mesh.freezeWorldMatrix();
    else {
      const group = draws.get(owner);
      if (group) group.push(mesh);
      else draws.set(owner, [mesh]);
    }
    const key = JSON.stringify([
      batch.color,
      batch.opacity,
      batch.roughness,
      batch.metallic,
      batch.emission,
      batch.clearFinish,
      batch.detail,
      batch.weathering,
      batch.weatheringScale,
    ]);
    let mat = surfaces.get(key);
    if (!mat) {
      mat = new PBRMaterial(batch.material, scene);
      mat.backFaceCulling = false;
      mat.twoSidedLighting = true;
      mat.albedoColor = new Color3(...batch.color).toLinearSpace();
      mat.emissiveColor = mat.albedoColor.scale(batch.emission ?? 0);
      mat.roughness = batch.roughness ?? 0.5;
      mat.metallic = batch.metallic ?? 0.4;
      mat.alpha = batch.opacity ?? 1;
      mat.maxSimultaneousLights = 5;
      if (batch.detail?.strength) new Microstructure(mat, batch.detail);
      if (batch.clearFinish) new ClearFinish(mat, Math.min(1, batch.clearFinish));
      if (batch.weathering)
        new PanelPatina(mat, Math.min(1, batch.weathering), batch.weatheringScale);
      surfaces.set(key, mat);
    }
    mesh.material = mat;
  }
  // Only provider-controlled draws can animate; anchors, jambs and static triangles
  // stay in their original material batches. No build, GPU upload or re-emit per tick.
  const scratchMatrix = Matrix.Identity();
  const last = new Map<string, MechanismPose>();
  const equal = (a: readonly number[] | undefined, b: readonly number[] | undefined) =>
    a === b || (a !== undefined && b !== undefined && a.every((v, i) => v === b[i]));
  function project(poses: readonly MechanismPose[]) {
    for (const pose of poses) {
      const previous = last.get(pose.part);
      if (
        previous &&
        equal(previous.translation, pose.translation) &&
        equal(previous.rotation, pose.rotation) &&
        equal(previous.linear, pose.linear)
      )
        continue;
      last.set(pose.part, pose);
      for (const mesh of draws.get(pose.part) ?? [])
        applyMechanismTransform(mesh, pose, scratchMatrix);
    }
  }
  return project;
}
