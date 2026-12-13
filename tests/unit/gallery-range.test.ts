import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { Scene } from "@babylonjs/core/scene";
import type { FractureDelta, FractureShard } from "@scenurgy/asset-runtime";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { expect, it } from "vitest";
import { fragments } from "../../apps/client/gallery/range/draws";

const source: GalleryMesh = {
  part: "coupon",
  material: "plate",
  color: [0.4, 0.4, 0.4],
  positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
  indices: new Uint16Array([0, 1, 2]),
};
const chip: FractureShard = {
  mesh: source,
  position: [0, 1, 0],
  velocity: [1, 0, 0],
  spin: [0, 1, 0],
  lifetime: 4,
};
const delta: FractureDelta = {
  changed: [{ index: 0, mesh: source }],
  debris: [chip],
  radius: 1,
  removed: 1,
};
function fixture() {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const parent = new Mesh("clean", scene);
  const lease = fragments(
    {
      scene,
      original: (index) => (index === 0 ? parent : undefined),
      wake: () => {},
      upload: (mesh, stock) => {
        const data = new VertexData();
        data.positions = stock.positions;
        data.indices = stock.indices;
        data.applyToMesh(mesh);
      },
    },
    100,
  );
  return {
    scene,
    lease,
    parent,
    dispose: () => {
      lease.dispose();
      scene.dispose();
      engine.dispose();
    },
  };
}

it("switches gravity on and off in mid-flight, preserves velocity and freezes the current pose", () => {
  const { lease, scene, dispose } = fixture();
  try {
    lease.apply(delta);
    const fragment = scene.getMeshByName("Flight · fragment");
    if (!fragment) throw Error("Missing ejected shard");
    lease.tick(0.5, false);
    expect(fragment.position.asArray()).toEqual([0.5, 1, 0]);
    expect(fragment.rotation.y).toBeCloseTo(0.5);
    lease.tick(0.5, true);
    const falling = fragment.position.clone();
    expect(falling.y).toBeLessThan(1);
    expect(falling.x).toBeCloseTo(1);
    lease.tick(0, true);
    expect(fragment.position.equals(falling)).toBe(true);
    lease.tick(0.5, false);
    // Removing acceleration does not cancel the downward velocity accumulated
    // during the previous interval. Equal time now covers twice the distance.
    expect(falling.y - fragment.position.y).toBeCloseTo(2 * (1 - falling.y));
    lease.tick(3, false);
    expect(lease.count).toBe(0);
    expect(fragment.isEnabled()).toBe(false);
  } finally {
    dispose();
  }
});

it("caps fragment geometry under repeated bursts and restores the untouched projection on release", () => {
  const { lease, scene, parent, dispose } = fixture();
  try {
    const burst = { ...delta, debris: Array.from({ length: 20 }, () => chip) };
    for (let i = 0; i < 10; i++) lease.apply(burst);
    expect(lease.count).toBe(40);
    expect(scene.meshes.length).toBe(42); // original, one replacement, 40 reusable slots
    expect(scene.geometries.length).toBe(41);
    expect(parent.isEnabled()).toBe(false);
    lease.tick(5, true);
    // Expiring debris may not restore the clean plate.
    expect(parent.isEnabled()).toBe(false);
    lease.dispose();
    expect(parent.isEnabled()).toBe(true);
    expect(scene.meshes).toEqual([parent]);
    expect(scene.geometries).toHaveLength(0);
  } finally {
    dispose();
  }
});
