import { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { impactResidue } from "../../apps/client/games/impact-residue";

const origin = { x: 2 ** 26, y: 30, z: -10 };
const cue = {
  position: { ...origin, x: origin.x + 0.25 },
  direction: { x: 0, y: 0, z: 2 },
  velocity: { x: 0.5, y: -1, z: 0 },
  size: 2,
};
describe("Simulation-clock impact residue", () => {
  let engine: NullEngine;
  let scene: Scene;
  let camera: TargetCamera;
  beforeEach(() => {
    engine = new NullEngine();
    scene = new Scene(engine);
    camera = new TargetCamera("Camera", new Vector3(0, 0, 10), scene);
    camera.maxZ = 1000;
  });
  afterEach(() => {
    vi.restoreAllMocks();
    engine.dispose();
  });
  it("keeps one fixed draw for rapid contacts, retains a major burst and releases every owned resource", () => {
    const counts = () => [
      scene.meshes.length,
      scene.materials.length,
      scene.textures.length,
      scene.lights.length,
    ];
    const before = counts();
    const smoke = impactResidue(scene);
    const mesh = scene.meshes[0];
    expect(mesh?.isEnabled()).toBe(false);
    expect(mesh?.isPickable).toBe(false);
    expect(mesh?.material?.disableDepthWrite).toBe(true);
    expect(mesh?.getTotalIndices()).toBe(8 * 12 * 6);
    const allocated = counts();
    expect(allocated).toEqual(before.map((n, i) => n + Number(i < 3)));
    smoke.emit({ ...cue, burst: true });
    for (let i = 0; i < 1000; i++) smoke.emit(cue);
    smoke.frame(camera, origin, 2.3);
    expect(smoke.active).toBe(8);
    expect(mesh?.isEnabled()).toBe(true);
    expect(counts()).toEqual(allocated);
    smoke.frame(camera, origin, 2.6);
    expect(smoke.active).toBe(1);
    smoke.frame(camera, origin, 2.8);
    expect(mesh?.isEnabled()).toBe(false);
    smoke.dispose();
    smoke.dispose();
    smoke.reset();
    smoke.emit(cue);
    expect(smoke.active).toBe(0);
    expect(counts()).toEqual(before);
  });
  it("preserves sub-metre source drift across origin jumps, pause, resize and deterministic replay", () => {
    const set = vi.spyOn(ShaderMaterial.prototype, "setArray4");
    const smoke = impactResidue(scene);
    const read = (name: string) => set.mock.calls.find(([key]) => key === name)?.[1].slice(0, 4);
    const v = { ...cue.velocity };
    smoke.emit({ ...cue, velocity: v });
    v.x = 0;
    smoke.frame(camera, origin, 0.5);
    expect(read("centres")).toEqual([0.5, -0.5, 0, 2]);
    const pattern = read("flows");
    const clock = read("ages");
    expect(pattern?.slice(0, 3)).toEqual([0, 0, 1]);
    engine.resize();
    smoke.frame(camera, { ...origin, x: origin.x + 1 }, 0);
    expect(read("centres")).toEqual([-0.5, -0.5, 0, 2]);
    expect(read("ages")).toEqual(clock);
    smoke.reset();
    expect(scene.meshes[0]?.isEnabled()).toBe(false);
    smoke.emit(cue);
    smoke.frame(camera, origin, 0.5);
    expect(read("flows")).toEqual(pattern);
    expect(read("ages")).toEqual(clock);
    smoke.dispose();
  });
  it("expires invisible residue without spending slots on malformed data", () => {
    const smoke = impactResidue(scene);
    smoke.emit({ ...cue, direction: Vector3.Zero() });
    smoke.emit({ ...cue, position: { ...origin, x: Infinity } });
    smoke.emit({ ...cue, velocity: { ...origin, y: NaN } });
    smoke.emit({ ...cue, size: 0 });
    expect(smoke.active).toBe(0);
    smoke.emit(cue);
    smoke.frame(camera, Vector3.Zero(), 4);
    expect(scene.meshes[0]?.isEnabled()).toBe(false);
    smoke.frame(camera, origin, NaN);
    expect(scene.meshes[0]?.isEnabled()).toBe(true);
    smoke.frame(camera, Vector3.Zero(), 1);
    expect(smoke.active).toBe(0);
    smoke.dispose();
  });
});
