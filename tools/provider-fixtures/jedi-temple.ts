import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { EngineStore } from "@babylonjs/core/Engines/engineStore";
import { Plane } from "@babylonjs/core/Maths/math.plane";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { createViewer } from "../../apps/client/gallery/rendering/index";
import { applyPose, type LocalPose } from "@scenurgy/asset-sdk";
import {
  buildTempleAssembly,
  templeAssemblyCard,
} from "@scenurgy/star-wars-pack/levels/jedi-temple/assembly";

type View = {
  /** Keep eye and target relative to a named occurrence, or the whole assembly. */
  readonly from?: string;
  readonly cutaway?: boolean;
  readonly preset?: 0 | 1 | 2;
  /** Metres: eye, target, vertical FOV in radians. */
  readonly camera: readonly [number, number, number, number, number, number, number];
  readonly lod?: 0 | 1 | 2;
  /** Show only this vertical slice. Clipping is a camera aid, never a construction edit. */
  readonly above?: number;
  readonly below?: number;
  /** Facing the −Z end, cut the near wall to expose both floors. */
  readonly nearZ?: number;
  readonly intensity?: number;
  readonly light?: "studio" | "day" | "dusk" | "night";
};
const views: Readonly<Record<string, View>> = {
  temple: { camera: [60, 111, 154, 1.4, 6, -10, 0.68], lod: 1, cutaway: true },
  "upper-plan": { camera: [4, 168, 12, -4, 18, -45, 0.78], above: 15.94, below: 23, lod: 1 },
  "lower-plan": { camera: [-36, 126, 66, -2, 2, 12, 0.88], below: 10, lod: 1 },
  exterior: { camera: [-95, 82, -205, 17, 14, -45, 0.68], lod: 1 },
  stacked: { camera: [10, 23, 66, 0, 13, -7, 0.57], nearZ: 11, lod: 1 },
  bridge: { from: "procession", camera: [-1, 7.65, -18.4, 0.5, 8.15, 10, 0.97], lod: 1 },
  "archive-gallery": {
    from: "archives",
    camera: [2.42, 6.44, -16.2, -3.2, 6.5, 1.8, 0.93],
    lod: 1,
  },
  "hangar-approach": { from: "hangar", camera: [0.18, 1.52, 27.42, 0.1, 2.9, 0, 1.13], lod: 1 },
  "lift-lower": {
    from: "council-lift",
    camera: [0.8, 1.55, -5.67, 0, 1.4, -1.36, 1.15],
    lod: 1,
  },
  "lift-upper": {
    from: "council-lift",
    camera: [-0.78, 20.47, 5.62, 0, 20.32, 1.77, 1.12],
    lod: 1,
  },
  council: { from: "council", camera: [-0.72, 1.67, -1.93, 0.83, 2.35, -7.72, 1.23], lod: 1 },
  stack: { from: "stack", camera: [0.74, 1.81, -10.55, -0.81, 3.45, 5.84, 1.11], lod: 1 },
  "east-stair": { from: "east-upper", camera: [1.06, 1.68, 1.12, 0.2, 4.21, 13.9, 1.03], lod: 1 },
  "hall-entrance": { from: "aisle", camera: [0.6, 1.61, -12.86, -0.3, 3.42, -21.2, 1.14], lod: 1 },
  evening: { preset: 1, camera: [-89, 110, 157, -2.6, 11, -19, 0.71], lod: 1, cutaway: true },
  study: { preset: 2, camera: [77, 81, -178, -10, 2, -49, 0.71], lod: 1, cutaway: true },
  rotunda: { from: "rotunda", camera: [-0.58, 1.51, -1.69, 0.62, 2.32, -6.81, 1.08], lod: 1 },
};
export const names = Object.keys(views);
const canvas = document.querySelector("canvas");
if (!canvas) throw Error("Missing review canvas");
const viewer = createViewer(canvas, () => {});
const poses = new Map<string, LocalPose>();
let active = "";
let triangles = 0;
let draws = 0;
let totalTriangles = 0;
let totalBytes = 0;
let totalDraws = 0;

/** Render in the Models PBR viewer. All viewpoints within a projection
 * share one live assembly; no camera substitutes a standalone room. */
export async function capture(name: string) {
  const view = views[name];
  if (!view) throw Error("Unknown camera");
  const lod = view.lod ?? 0;
  const preset = view.preset ?? 0,
    cutaway = view.cutaway ?? false;
  const key = [preset, lod, cutaway].join("/");
  if (active !== key) {
    const example = templeAssemblyCard.presets[preset];
    if (!example) throw Error("Missing Temple preset");
    const room = await buildTempleAssembly(lod, { ...example.values, lod, cutaway });
    poses.clear();
    // Fail closed on a preview placeholder, stale import or incomplete plan.
    for (const source of room.occurrences) {
      if (
        !source.draws ||
        source.firstDraw + source.draws > room.complete.length ||
        poses.has(source.id)
      )
        throw Error("Invalid Temple occurrence: " + source.id);
      poses.set(source.id, source.pose);
    }
    for (const required of [
      "skylight",
      "procession",
      "archives",
      "stack",
      "hangar",
      "council",
      "council-lift",
      "rotunda",
    ]) {
      if (!poses.has(required)) throw Error("Unresolved Temple landmark: " + required);
    }
    viewer.setModel(room, true);
    draws = room.meshes.length;
    totalDraws = room.complete.length;
    totalTriangles = room.triangles;
    totalBytes = room.bytes;
    triangles = room.meshes.reduce((n, m) => n + m.indices.length / 3, 0);
    active = key;
  }
  const scene = EngineStore.LastCreatedScene,
    camera = scene?.activeCamera;
  if (!scene || !(camera instanceof ArcRotateCamera)) throw Error("No Models inspection camera");
  const [x, y, z, u, v, w, fov] = view.camera;
  const pose = view.from && poses.get(view.from);
  if (view.from && !pose) throw Error("Missing Temple module: " + view.from);
  function point(a: number, b: number, c: number) {
    return pose ? Vector3.FromArray(applyPose([a, b, c], pose)) : new Vector3(a, b, c);
  }
  const eye = point(x, y, z),
    target = point(u, v, w);
  scene.clipPlane = view.below === undefined ? null : new Plane(0, 1, 0, -view.below);
  scene.clipPlane2 = view.above === undefined ? null : new Plane(0, -1, 0, view.above);
  scene.clipPlane3 = view.nearZ === undefined ? null : new Plane(0, 0, 1, -view.nearZ);
  for (const light of scene.lights)
    light.getShadowGenerator()?.getShadowMap()?.resetRefreshCounter();
  viewer.setOptions({
    light: view.light ?? "studio",
    wireframe: false,
    rotate: false,
    grid: false,
    isolate: false,
    intensity: view.intensity ?? 1.35,
  });
  // Orbit defaults are scaled for the full plan. A two-metre inspection
  // inside a large building must not be clamped to a much wider orbit.
  camera.lowerRadiusLimit = 0.01;
  camera.minZ = 0.025;
  camera.fov = fov;
  camera.setTarget(target);
  camera.setPosition(eye);
  await viewer.draw();
  const frame = await viewer.draw();
  if (Vector3.Distance(camera.position, eye) > 0.001) throw Error("Orbit clamped");
  const sample = document.createElement("canvas");
  sample.width = 64;
  sample.height = 36;
  const ctx = sample.getContext("2d");
  if (!ctx) throw Error("Capture readback unavailable");
  ctx.drawImage(frame, 0, 0, sample.width, sample.height);
  const { data } = ctx.getImageData(0, 0, sample.width, sample.height);
  let min = 255,
    max = 0;
  for (let i = 0; i < data.length; i += 4) {
    const level = (data[i] ?? 0) * 0.21 + (data[i + 1] ?? 0) * 0.72 + (data[i + 2] ?? 0) * 0.07;
    min = Math.min(min, level);
    max = Math.max(max, level);
  }
  if (max - min < 12) throw Error("Near-uniform framebuffer: " + name);
  return {
    draws,
    triangles,
    lod,
    totalDraws,
    totalTriangles,
    totalBytes,
    modules: poses.size,
    jpeg: frame.toDataURL("image/jpeg", 0.92).slice("data:image/jpeg;base64,".length),
  };
}
