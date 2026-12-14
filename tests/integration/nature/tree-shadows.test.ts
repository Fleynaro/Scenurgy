import { NullEngine, NullEngineOptions } from "@babylonjs/core/Engines/nullEngine";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import { Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import "@babylonjs/core/Meshes/thinInstanceMesh";
import { Scene } from "@babylonjs/core/scene";
import { describe, expect, it, vi } from "vitest";
import { SolarLight } from "../../../apps/client/rendering/atmosphere/solar-light";
import { terrainShadows } from "../../../apps/client/terrain/rendering/tree-shadows";

/** @param width - Installation viewport.
 * @param capable - Allow the NullEngine's instance bookkeeping. The public
 * browser route checks the actual draws independently.
 * @returns A terrain-owned sun with a single depth target and real thin meshes. */
function rig(width: number, capable = true) {
  const options = new NullEngineOptions();
  options.renderWidth = width;
  const engine = new NullEngine(options);
  engine.getCaps().instancedArrays = capable;
  engine.getCaps().maxTextureSize = 2048;
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  const sun = new SolarLight("sun", new Vector3(0.45, -0.8, 0.2).normalize(), scene);
  const volume = { center: Vector3.Zero(), span: 64 };
  const display = terrainShadows(scene, sun, volume);
  /** @param x - Render-local cell offset.
   * @param faces - Number of actual submitted index triples per prototype.
   * @param count - Independent thin matrices. @returns One enabled page. */
  function grove(x: number, faces = 1, count = 1) {
    const mesh = new Mesh("stand", scene);
    const data = new VertexData();
    data.positions = [-1, 0, -1, 1, 0, 1, 0, 8, 0];
    data.indices = Uint16Array.from({ length: 3 * faces }, (_, i) => i % 3);
    data.applyToMesh(mesh);
    const matrices = new Float32Array(count * 16);
    for (let i = 0; i < count; i++) Matrix.Translation(i, 3, 11).copyToArray(matrices, 16 * i);
    mesh.thinInstanceSetBuffer("matrix", matrices, 16, true);
    mesh.position.x = x;
    mesh.computeWorldMatrix(true);
    return { mesh, activeMeshes: () => [mesh], drawMeshes: 1, triangles: faces * count };
  }
  return {
    scene,
    sun,
    volume,
    display,
    grove,
    dispose() {
      scene.dispose();
      engine.dispose();
    },
  };
}

describe("terrain's bounded solar tree pass", () => {
  it("borrows only the displayed stand set, moves on rebases and never resurrects retired owners", () => {
    const r = rig(880);
    try {
      const generator = r.sun.getShadowGenerator();
      const map = generator?.getShadowMap();
      if (!map) throw Error("Missing map");
      const textureCount = r.scene.textures.length;
      const west = r.grove(-64, 8, 3),
        east = r.grove(64, 4, 3);
      east.mesh.setEnabled(false);
      expect(r.display([west])).toBe("Ready");
      expect(map.renderList).toHaveLength(1);
      expect(map.renderList?.[0]).toBe(west.mesh);
      expect(r.volume.center.asArray()).toEqual([-63, 7, 11]);
      const reset = vi.spyOn(map, "resetRefreshCounter");
      east.mesh.setEnabled(true);
      expect(r.display([west, east])).toBe("Ready");
      expect(r.volume.center.asArray()).toEqual([1, 7, 11]);
      expect(r.volume.span).toBe(132);
      expect(reset).toHaveBeenCalledTimes(1);
      west.mesh.setEnabled(false);
      east.mesh.position.x = -64;
      east.mesh.computeWorldMatrix(true);
      expect(r.display([east])).toBe("Ready");
      expect(map.renderList).toHaveLength(1);
      expect(map.renderList?.[0]).toBe(east.mesh);
      expect(r.volume.center.asArray()).toEqual([-63, 7, 11]);
      expect(r.display([west, east])).toBe("Incomplete");
      expect(r.sun.shadowEnabled).toBe(false);
      expect(map.renderList).toHaveLength(0);
      expect(east.mesh.isEnabled()).toBe(true);
      expect(r.display([{ ...east, triangles: 4 }])).toBe("Incomplete");
      expect(r.display([east, east])).toBe("Incomplete");
      expect(r.display([east])).toBe("Ready");
      expect(r.sun.shadowEnabled).toBe(true);
      expect(r.scene.textures).toHaveLength(textureCount);
      expect(r.sun.getShadowGenerator()?.getShadowMap()).toBe(map);
      east.mesh.dispose();
      expect(r.display([east])).toBe("Incomplete");
      expect(r.display([])).toBe("Empty");
      expect(map.renderList).toHaveLength(0);
      r.scene.dispose();
      expect(r.display([])).toBe("Retired");
    } finally {
      r.dispose();
    }
  });
  it.each([
    [390, 512, 131072],
    [880, 1024, 262144],
  ] as const)("charges every native copy at %i pixels", (width, side, budget) => {
    const r = rig(width);
    try {
      const one = r.grove(3, budget / 256, 256);
      const extra = r.grove(4);
      const generator = r.sun.getShadowGenerator();
      if (!(generator instanceof ShadowGenerator)) throw Error("Expected a depth generator");
      expect(generator.mapSize).toBe(side);
      expect(r.display([one])).toBe("Ready");
      expect(r.display([one, extra])).toBe("OverBudget");
      expect(r.sun.shadowEnabled).toBe(false);
      expect(r.sun.getShadowGenerator()?.getShadowMap()?.renderList).toHaveLength(0);
      expect(r.display([extra])).toBe("Ready");
      expect(r.sun.shadowEnabled).toBe(true);
    } finally {
      r.dispose();
    }
  });
  it("limits the depth pass independently of visual ownership and mesh work", () => {
    const r = rig(880);
    try {
      const pages = Array.from({ length: 75 }, (_, i) => r.grove(i));
      expect(r.display(pages)).toBe("Ready");
      expect(r.display([...pages, r.grove(0)])).toBe("OverBudget");
      expect(pages.every((lease) => lease.mesh.isEnabled())).toBe(true);
      expect(r.scene.meshes).toHaveLength(76);
    } finally {
      r.dispose();
    }
  });
  it("leaves an unsupported host without extra resources", () => {
    const r = rig(880, false);
    try {
      expect(r.display([])).toBe("Unsupported");
      expect(r.sun.getShadowGenerator()).toBeNull();
      expect(r.scene.textures).toHaveLength(0);
    } finally {
      r.dispose();
    }
  });
});
