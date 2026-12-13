import type { Vec3 } from "@scenurgy/contracts";
import { contactGuide } from "../../apps/client/gallery/range/contact";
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

it("reuses the non-pickable contact aid, even for a pole-on pass, and leaves no flare at freeze", () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const lease = contactGuide({
    scene,
    group: 1,
    upload(mesh, source) {
      const geometry = new VertexData();
      geometry.positions = source.positions;
      geometry.indices = source.indices;
      geometry.applyToMesh(mesh);
    },
  });
  try {
    const body = scene.getMeshByName("Flight · survey tug"),
      ring = scene.getMeshByName("Flight · footprint");
    if (!body || !ring) throw Error("No contact aids");
    expect(
      scene.meshes.every(
        (mesh) => !mesh.isEnabled() && !mesh.isPickable && mesh.renderingGroupId === 1,
      ),
    ).toBe(true);
    for (let i = 0; i < 100; i++) {
      const target: Vec3 = [i - 52, 0, 20];
      const radius = 1 + i * 0.1;
      lease.approach([i - 52, 150, 20], target, [0, 1, 0], radius);
      expect(body.position.x !== target[0] || body.position.z !== target[2]).toBe(true);
      expect(ring.scaling.x).toBeCloseTo(radius);
      lease.show(1);
      expect(body.position.asArray()).toEqual(target);
      lease.hide();
      lease.mark(target, [0, -1, 0], radius);
      expect(body.isEnabled()).toBe(false);
      expect(lease.tick(0.17)).toBe(true);
      expect(lease.tick(0)).toBe(true);
      expect(lease.tick(0.23)).toBe(false);
      expect(ring.isEnabled()).toBe(false);
    }
    lease.approach([0, 10, 0], [0, -3, 0], undefined, 1);
    expect(ring.isEnabled()).toBe(false);
    expect(scene.meshes.length).toBe(2);
    lease.dispose();
    expect(scene.meshes).toHaveLength(0);
    expect(scene.geometries).toHaveLength(0);
    expect(scene.getMaterialByName("Flight · survey edge")).toBeNull();
  } finally {
    scene.dispose();
    engine.dispose();
  }
});
