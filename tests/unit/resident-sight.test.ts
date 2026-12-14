import { expect, it } from "vitest";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import type { SiteBatch } from "@scenurgy/settlement-pack";
import { inspectResident } from "../../apps/client/rendering/site/resident-sight";

it("sees the nearest opaque signed face through non-opaque paint, not an old parked owner", () => {
  const engine = new NullEngine(),
    scene = new Scene(engine);
  const batches = new Map<Mesh, SiteBatch>();
  function upload(name: string, material: SiteBatch["material"], z: number, paint = false) {
    const mesh = new Mesh(name, scene),
      data = new VertexData();
    // Facing planes separated by one metre, in a single batch. A first-hit
    // predicate on the mesh cannot distinguish the two optical policies.
    const positions = Float32Array.from([
      -1,
      -1,
      z,
      1,
      -1,
      z,
      0,
      1,
      z,
      -1,
      -1,
      z + 1,
      1,
      -1,
      z + 1,
      0,
      1,
      z + 1,
    ]);
    const indices = Uint16Array.from([0, 1, 2, 3, 4, 5]);
    data.positions = positions;
    data.indices = indices;
    data.applyToMesh(mesh);
    batches.set(mesh, {
      material,
      positions,
      indices,
      normals: new Float32Array(18),
      colors: new Float32Array(24),
      parts: [
        { owner: name, part: paint ? "wheel-track" : "near", firstFace: 0, faceCount: 1 },
        { owner: name, part: "far", firstFace: 1, faceCount: 1 },
      ],
    });
    return mesh;
  }
  try {
    upload("behind", "wood", 7);
    const hidden = upload("parked", "stone", 1);
    hidden.setEnabled(false);
    upload("glazing", "glass", 2);
    const path = upload("signed", "earth", 4, true);
    for (const x of [0, -34.4, 19.35]) {
      for (const m of batches.keys()) {
        m.position.x = x;
        m.computeWorldMatrix(true);
      }
      expect(inspectResident(batches, [x, 0, 0], [0, 0, 1], 8)).toMatchObject({
        owner: "signed",
        part: "far",
      });
      expect(inspectResident(batches, [x, 0, 0], [0, 0, 1], 4.99)).toBeNull();
      expect(inspectResident(batches, [x + 2, 0, 0], [0, 0, 1], 8)).toBeNull();
      expect(inspectResident(batches, [x, 0, 0], [0, 0, 0], 8)).toBeNull();
    }
    path.setEnabled(false);
    expect(inspectResident(batches, [19.35, 0, 0], [0, 0, 1], 8)).toMatchObject({
      owner: "behind",
      part: "near",
    });
  } finally {
    scene.dispose();
    engine.dispose();
  }
});
