import { Engine } from "@babylonjs/core/Engines/engine";
import { Scene } from "@babylonjs/core/scene";
import { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { PointLight } from "@babylonjs/core/Lights/pointLight";
import { Material } from "@babylonjs/core/Materials/material";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { Ray } from "@babylonjs/core/Culling/ray";
import { fixture, build } from "../integration/nature/volume-fixture";
import { verifyTerrainPortal } from "@scenurgy/nature-pack";

/** Fixed site and portal views; this test-only venue never modifies the game shell or makes a
 * production registration claim. The neutral rock material is for inspecting submitted faces. */
const views = {
  overview: [
    [-11, 8, -3],
    [2.2, 1.5, 10.3],
  ],
  mouth: [
    [-4, 1.7, 10.5],
    [5, 1.4, 10.5],
  ],
  inside: [
    [5.9, 1.25, 11.5],
    [-2, 1.45, 9.3],
  ],
  west: [
    [-13, 2, 11],
    [1.5, 2, 11],
  ],
  east: [
    [24, 2, 11],
    [2, 2, 11],
  ],
  north: [
    [3, 2, 31],
    [3, 2, 11],
  ],
  south: [
    [3, 2, -9],
    [3, 2, 11],
  ],
} as const;
export type PortalView = keyof typeof views;

/** @returns Derived source fixture, Babylon triangle picks and a deterministic screenshot interface.
 * No input devices or native-path side effects; NullEngine is not used for this rendering check. */
async function open() {
  const canvas = document.querySelector("canvas");
  if (!canvas) throw Error("Missing canvas");
  const { q, p } = fixture(),
    volume = build(q),
    verified = verifyTerrainPortal(q, p, volume);
  if (verified.kind !== "Verified") throw Error("Refusing to display an unverified aperture");
  const engine = new Engine(canvas, true, { preserveDrawingBuffer: true }),
    scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  scene.clearColor = new Color4(0.5, 0.66, 0.76, 1);
  const camera = new TargetCamera("fixed", new Vector3(-7, 2, 10), scene);
  camera.minZ = 0.08;
  camera.maxZ = 100;
  const sky = new HemisphericLight("sky", new Vector3(-0.5, 1, 0.25), scene);
  sky.intensity = 0.9;
  sky.groundColor = new Color3(0.15, 0.16, 0.17);
  const point = new PointLight("entrance-side inspection light", new Vector3(-1, 2.65, 10), scene);
  point.intensity = 0.45;
  const raw = volume.geometry,
    mesh = new Mesh("actual-rock", scene),
    data = new VertexData();
  // Match the real client adapters: the SDK emits outward counterclockwise faces, whereas
  // Babylon defaults this right-handed mesh to clockwise. Rendering the reverse side can make
  // an opaque back wall look like the entrance even when a geometric raycast is still correct.
  mesh.sideOrientation = Material.CounterClockWiseSideOrientation;
  data.positions = raw.positions;
  data.normals = raw.normals;
  data.indices = raw.indices;
  data.applyToMesh(mesh);
  const material = new StandardMaterial("neutral-inspection-stone", scene);
  material.diffuseColor = new Color3(0.65, 0.55, 0.44);
  material.specularColor = Color3.Black();
  mesh.material = material;
  camera.setTarget(new Vector3(2, 1.5, 10));
  await scene.whenReadyAsync();
  scene.render();
  // Ray from the open approach reaches the back of the true void, not the nominal gate at X=2.
  const back = scene.pickWithRay(new Ray(new Vector3(0, 1.4, 10.5), new Vector3(1, 0, 0), 10));
  const roof = scene.pickWithRay(new Ray(new Vector3(5, 1, 10.5), new Vector3(0, 1, 0), 8));
  return {
    report: {
      backX: back?.pickedPoint?.x,
      roofY: roof?.pickedPoint?.y,
      faces: verified.boundaryFaces,
      indices: mesh.getTotalIndices(),
    },
    paint: (view: PortalView) => {
      const [eye, target] = views[view];
      camera.position = Vector3.FromArray(eye);
      camera.setTarget(Vector3.FromArray(target));
      const ortho = ["west", "east", "north", "south"].includes(view);
      camera.mode = ortho ? 1 : 0;
      camera.orthoLeft = -8;
      camera.orthoRight = 8;
      camera.orthoTop = 4.8;
      camera.orthoBottom = -4.8;
      scene.render();
    },
    close: () => {
      scene.dispose();
      engine.dispose();
    },
  };
}
declare global {
  interface Window {
    volumeInspection: ReturnType<typeof open>;
  }
}
window.volumeInspection = open();
