import { Engine } from "@babylonjs/core/Engines/engine";
import { Scene } from "@babylonjs/core/scene";
import { Camera } from "@babylonjs/core/Cameras/camera";
import { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { Material } from "@babylonjs/core/Materials/material";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { Ray } from "@babylonjs/core/Culling/ray";
import { parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { VegetationDistribution } from "@scenurgy/nature-pack";
import { installTreeTile } from "../../apps/client/terrain/rendering/tree-lease";

/** This camera is not part of the game and never reads input devices. It renders deterministic
 * close and location views of the real client lease while counting actual WebGL2 instanced calls. */
async function openReview() {
  const canvas = document.querySelector("canvas");
  if (!canvas) throw new Error("Missing review canvas");
  const engine = new Engine(canvas, true, { preserveDrawingBuffer: true }),
    scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  scene.clearColor = new Color4(0.67, 0.76, 0.8, 1);
  const camera = new TargetCamera("fixed-tree-review", new Vector3(0, 14, -25), scene);
  camera.minZ = 0.1;
  camera.maxZ = 250;
  const skylight = new HemisphericLight("sky", new Vector3(0, 1, 0), scene);
  skylight.intensity = 0.85;
  const sun = new DirectionalLight("sun", new Vector3(0.5, -0.75, 0.35), scene);
  sun.intensity = 1.55;
  const gl = canvas.getContext("webgl2");
  if (!gl) throw new Error("WebGL2 required for instanced draw evidence");
  const native = gl.drawElementsInstanced.bind(gl);
  const draws: { indices: number; instances: number }[] = [];
  gl.drawElementsInstanced = (mode, count, type, offset, instanceCount) => {
    if (mode === gl.TRIANGLES) draws.push({ indices: count, instances: instanceCount });
    native(mode, count, type, offset, instanceCount);
  };
  const frame = parseDurableId("fixture:review", "/frame"),
    seed = parseWorldSeed(41017),
    owner = { x: 0, z: 0 };
  const dist = await VegetationDistribution.prepare({
    frame,
    seed,
    featureKey: "review/evergreens",
    minRadiusMm: 500,
    maxRadiusMm: 760,
    minSpacingMm: 6500,
    maxSlopePermille: 150,
  });
  const groundDigest = "a".repeat(64),
    ground = {
      frame,
      digest: groundDigest,
      attempts: (cell: { x: number; z: number }) => (cell.x === 0 && cell.z === 0 ? 12 : 0),
      sample: (x: number, z: number) => ({
        kind: "Supported" as const,
        heightMm: 20 * x + 30 * z,
        slopePermille: 37,
      }),
    };
  const binding = { frame, owner, recipeDigest: dist.digest, featureScope: dist.featureScope };
  const tile = dist.distribute(owner, ground),
    lease = installTreeTile(scene, tile, { ...binding, groundDigest });
  // A separate one-attempt projection supplies an unobstructed subject for each orthographic
  // view. Never compare a silhouette against foreground branches from other members of the grove.
  const heroGround = {
    ...ground,
    digest: "b".repeat(64),
    attempts: (c: { x: number; z: number }) => (c.x === 0 && c.z === 0 ? 1 : 0),
  };
  const hero = dist.distribute(owner, heroGround),
    heroLease = installTreeTile(scene, hero, {
      ...binding,
      groundDigest: heroGround.digest,
    });
  // Give the contact location a visible horizon and a physical surface. This inclined plane uses
  // the exact analytic support function also passed to the placement kernel; it owns no tree draws.
  const earth = new Mesh("inspection-slope", scene),
    soil = new PBRMaterial("soil", scene);
  soil.albedoColor = new Color3(0.285, 0.292, 0.205);
  soil.metallic = 0;
  soil.roughness = 1;
  earth.material = soil;
  earth.sideOrientation = Material.CounterClockWiseSideOrientation;
  const shape = new VertexData(),
    floorPoints = [
      [-60, -60],
      [-60, 124],
      [124, 124],
      [124, -60],
    ] as const;
  shape.positions = floorPoints.flatMap(([x, z]) => [x, 0.02 * x + 0.03 * z, z]);
  shape.indices = [0, 1, 2, 0, 2, 3];
  const up = new Vector3(-0.02, 1, -0.03).normalize();
  shape.normals = floorPoints.flatMap(() => [up.x, up.y, up.z]);
  shape.applyToMesh(earth);
  scene.render();
  const deadline = performance.now() + 12000;
  while (!lease.isReady() || !heroLease.isReady()) {
    if (performance.now() >= deadline)
      throw new Error("Staged instanced shader readiness timed out");
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => {
        resolve();
      }),
    );
  }
  const selected = hero.candidates[0];
  if (!selected) throw new Error("Rendered reference needs a tree");

  const root = new Vector3(selected.xM, selected.heightMm / 1000, selected.zM),
    focus = root.add(new Vector3(0, 4, 0));
  const views = {
    Front: new Vector3(0, 0, -17),
    Back: new Vector3(0, 0, 17),
    Left: new Vector3(-17, 0, 0),
    Right: new Vector3(17, 0, 0),
    Perspective: new Vector3(8, 3, -14),
  };
  const review = (name: keyof typeof views | "Grove") => {
    const wide = name === "Grove";
    // Close orthographic silhouettes use a neutral backdrop. A shallow support plane seen edge-on
    // would otherwise turn into a distracting finite strip on uphill views and disappear downhill.
    earth.setEnabled(wide || name === "Perspective");
    lease.setEnabled(wide);
    heroLease.setEnabled(!wide);
    const subject = wide ? tile.candidates[0] : selected;
    if (!subject) throw new Error("Expected a grove subject");
    const pickRoot = new Vector3(subject.xM, subject.heightMm / 1000, subject.zM);
    const target = wide ? new Vector3(32, 4, 32) : focus;
    const vector = wide ? new Vector3(-47, 43, -55) : views[name];
    camera.mode =
      wide || name === "Perspective" ? Camera.PERSPECTIVE_CAMERA : Camera.ORTHOGRAPHIC_CAMERA;
    camera.orthoBottom = -6;
    camera.orthoTop = 6;
    camera.orthoLeft = -9;
    camera.orthoRight = 9;
    camera.position.copyFrom(target.add(vector));
    camera.setTarget(target);
    draws.length = 0;
    scene.render();
    const hit = scene.pickWithRay(
      new Ray(pickRoot.add(new Vector3(0.02, 22, 0.01)), new Vector3(0, -1, 0), 35),
    );
    return {
      sites: wide ? tile.candidates.length : hero.candidates.length,
      draws: [...draws],
      hit: hit?.hit,
      hitPart: hit?.pickedMesh?.name,
      keyMatches:
        hit !== null &&
        hit.thinInstanceIndex >= 0 &&
        (wide ? lease : heroLease).keyAt(hit.thinInstanceIndex) === subject.key,
    };
  };
  review("Grove");
  await scene.whenReadyAsync();
  review("Grove");
  return {
    review,
    close() {
      lease.dispose();
      heroLease.dispose();
      earth.dispose();
      soil.dispose();
      const result = { meshes: scene.meshes.length, materials: scene.materials.length };
      scene.dispose();
      engine.dispose();
      return result;
    },
  };
}
export type TreeReview = Awaited<ReturnType<typeof openReview>>;
declare global {
  interface Window {
    treeReview: Promise<TreeReview>;
  }
}
window.treeReview = openReview();
