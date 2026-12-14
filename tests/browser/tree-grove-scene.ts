import { Engine } from "@babylonjs/core/Engines/engine";
import { Scene } from "@babylonjs/core/scene";
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Material } from "@babylonjs/core/Materials/material";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import "@babylonjs/core/Meshes/instancedMesh";
import "@babylonjs/core/Meshes/thinInstanceMesh";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";
import { matureGrove } from "../integration/nature/tree-grove-fixture";
import { treeCutoff } from "@scenurgy/nature-pack/trees";
import type { GeometryBatch } from "@scenurgy/asset-sdk";
/** Test-only WebGL consumer of the same raw geometry and atlas as the
 * scatter audit. The kernel owns every trunk and leaf; this script only
 * binds the completed stock to real thin-instance buffers and lights. */
async function openGrove() {
  const canvas = document.querySelector("canvas");
  if (!canvas) throw Error("Missing grove surface");
  const engine = new Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true });
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  const camera = new FreeCamera("eye", new Vector3(32, 10, 32), scene);
  camera.minZ = 0.14;
  camera.maxZ = 500;
  camera.fov = 0.72;
  const sky = new HemisphericLight("sky", new Vector3(0, 1, 0), scene);
  sky.intensity = 1.03;
  sky.diffuse = new Color3(0.88, 0.93, 1);
  sky.groundColor = new Color3(0.48, 0.48, 0.43);
  const sun = new DirectionalLight("key", new Vector3(0.65, -0.68, 0.35).normalize(), scene);
  sun.position = new Vector3(-32, 75, -3);
  sun.intensity = 3.27;
  sun.diffuse = new Color3(1, 0.89, 0.71);
  scene.clearColor = Color4.FromHexString("#cde2edff");
  scene.fogMode = Scene.FOGMODE_LINEAR;
  scene.fogStart = 25;
  scene.fogEnd = 164;
  scene.fogColor = Color3.FromHexString("#cde2ed");
  const shadow = new ShadowGenerator(1024, sun);
  shadow.usePercentageCloserFiltering = true;
  shadow.bias = 0.0006;
  shadow.setDarkness(0.16);
  sun.autoUpdateExtends = false;
  sun.shadowFrustumSize = 91;
  const ground = new PBRMaterial("forest floor", scene);
  ground.metallic = 0;
  ground.roughness = 0.93;
  ground.albedoColor = new Color3(0.17, 0.195, 0.058);
  const { tiles, families } = await matureGrove(9571);
  const gl = canvas.getContext("webgl2");
  if (!gl) throw Error("WebGL2 required for the grove check");
  // Count actual instanced calls, including drawn shadow maps. Do not
  // present theoretical groups as a GPU timing or draw-call observation.
  const native = gl.drawElementsInstanced.bind(gl);
  let submitted = 0,
    instancedTriangles = 0;
  gl.drawElementsInstanced = (mode, n, type, offset, copies) => {
    if (mode === gl.TRIANGLES) {
      submitted++;
      instancedTriangles += (copies * n) / 3;
    }
    native(mode, n, type, offset, copies);
  };
  const install = (g: GeometryBatch, material: PBRMaterial) => {
    const mesh = new Mesh(g.id, scene);
    const v = new VertexData();
    v.positions = g.positions;
    v.normals = g.normals;
    v.indices = g.indices;
    if (g.colors) v.colors = g.colors;
    if (g.mapping.kind === "uv0") v.uvs = g.mapping.uv;
    v.applyToMesh(mesh, false);
    mesh.sideOrientation = Material.CounterClockWiseSideOrientation;
    mesh.material = material;
    mesh.receiveShadows = true;
    return mesh;
  };
  for (const { ground: tile } of tiles) {
    const m = install(tile.geometry, ground);
    m.position.set(tile.cell.x * 64, 0, tile.cell.z * 64);
  }
  let draws = 0,
    count = 0,
    triangles = 0,
    geometry = 0,
    atlasBytes = 0;
  for (const { recipe, atlas, batches } of families) {
    const m = new PBRMaterial(recipe.digest, scene);
    m.roughness = 0.91;
    m.metallic = 0;
    const a = RawTexture.CreateRGBATexture(
      atlas.pixels,
      atlas.side,
      atlas.side,
      scene,
      true,
      false,
      Texture.TRILINEAR_SAMPLINGMODE,
    );
    a.gammaSpace = true;
    a.hasAlpha = true;
    a.wrapU = Texture.WRAP_ADDRESSMODE;
    a.wrapV = Texture.CLAMP_ADDRESSMODE;
    m.albedoTexture = a;
    m.useAlphaFromAlbedoTexture = true;
    m.alphaCutOff = treeCutoff;
    m.transparencyMode = Material.MATERIAL_ALPHATEST;
    m.backFaceCulling = false;
    m.twoSidedLighting = true;
    atlasBytes += atlas.pixels.byteLength;
    for (const { g, matrices, colors, report } of batches) {
      const mesh = install(g, m);
      mesh.thinInstanceSetBuffer("matrix", matrices, 16, true);
      mesh.thinInstanceSetBuffer("color", colors, 4, true);
      shadow.addShadowCaster(mesh);
      triangles += (mesh.thinInstanceCount * mesh.getTotalIndices()) / 3;
      count += mesh.thinInstanceCount;
      draws++;
      geometry += report.bytes;
    }
  }

  const poses = {
    treeLine: [2, 13, -6, 0.76],
    understory: [-46, 5, 1, 0.78],
    overview: [-152, 33, -47, 0.87],
  } as const;
  // Fixed XZ origin: changing the focal angle must not change a binding,
  // recipe or tier. The survey deliberately uses *horizontal* distance.
  const pose = (key: keyof typeof poses) => {
    const [angle, elev, dir, fov] = poses[key],
      a = (angle * Math.PI) / 180;
    camera.position.set(32, elev, 32);
    camera.setTarget(new Vector3(32 + 32 * Math.sin(a), elev + dir, 32 + 32 * Math.cos(a)));
    camera.fov = fov;
  };
  pose("treeLine");
  scene.render();
  await scene.whenReadyAsync();
  return {
    stock: { draws, count, triangles, geometry, atlasBytes },
    capture(key: keyof typeof poses) {
      pose(key);
      submitted = instancedTriangles = 0;
      scene.render();
      return { submitted, instancedTriangles, png: canvas.toDataURL("image/png") };
    },
    close() {
      scene.dispose();
      engine.dispose();
    },
  };
}
declare global {
  interface Window {
    treeGrove: ReturnType<typeof openGrove>;
  }
}
window.treeGrove = openGrove();
