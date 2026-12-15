import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Material } from "@babylonjs/core/Materials/material";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import type { Scene } from "@babylonjs/core/scene";
import { stageProp } from "@scenurgy/animations-clips";
import { RigPlayer } from "../../gallery/rendering/rig";
import type { Performer } from "../performer";

/** The walking skin has the same mesh, body material and rig as the driver
 * already used by Test drive. Keep the whole actor under a single locator. */
export function cityAvatar(scene: Scene, actor: Performer) {
  const root = new TransformNode("City walker", scene);
  const mesh = new Mesh("City walker skin", scene);
  const finish = new PBRMaterial("City walker clothing and skin", scene);
  try {
    const source = actor.mesh;
    mesh.parent = root;
    mesh.renderingGroupId = 1;
    mesh.sideOrientation = Material.CounterClockWiseSideOrientation;
    mesh.isPickable = false;
    const geometry = new VertexData();
    geometry.positions = source.positions;
    geometry.indices = source.indices;
    if (source.normals) geometry.normals = source.normals;
    if (source.colors) geometry.colors = source.colors;
    geometry.applyToMesh(mesh);
    finish.albedoColor = Color3.FromArray(source.color).toLinearSpace();
    finish.metallic = source.metallic ?? 0;
    finish.roughness = source.roughness ?? 0.7;
    finish.backFaceCulling = false;
    finish.twoSidedLighting = true;
    mesh.material = finish;
    const prop = stageProp(actor.rig).map((source) => {
      const mesh = new Mesh(source.part + ":" + source.material, scene);
      mesh.parent = root;
      mesh.isPickable = false;
      mesh.renderingGroupId = 1;
      mesh.sideOrientation = Material.CounterClockWiseSideOrientation;
      const shape = new VertexData();
      shape.positions = source.positions;
      shape.indices = source.indices;
      shape.normals = [];
      VertexData.ComputeNormals(source.positions, source.indices, shape.normals, {
        useRightHandedSystem: true,
      });
      shape.applyToMesh(mesh);
      const material = new PBRMaterial(source.material, scene);
      material.albedoColor = Color3.FromArray(source.color).toLinearSpace();
      material.metallic = 0;
      material.roughness = source.roughness ?? 0.65;
      mesh.material = material;
      mesh.setEnabled(false);
      return { mesh, source, material };
    });
    const player = new RigPlayer(scene, actor.rig, [{ mesh, source }, ...prop], () => {});
    return {
      root,
      solve: (frame: Parameters<RigPlayer["solve"]>[0]) => player.solve(frame),
      prop(visible: boolean, glow = 0) {
        for (const { mesh, source, material } of prop) {
          mesh.setEnabled(visible);
          if (source.material === "stage-light-cap")
            material.albedoColor.scaleToRef(0.24 + glow * 2.8, material.emissiveColor);
        }
      },
      dispose() {
        player.dispose();
        for (const { material } of prop) material.dispose();
        root.dispose();
        finish.dispose();
      },
    };
  } catch (error) {
    root.dispose();
    finish.dispose();
    throw error;
  }
}
