import { expect, it } from "vitest";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Ray } from "@babylonjs/core/Culling/ray";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { MultiMaterial } from "@babylonjs/core/Materials/multiMaterial";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Scene } from "@babylonjs/core/scene";
import { parseLocalId, parseSymbol } from "@scenurgy/contracts";
import { installPreviewSurfaces, surfaceAtFace } from "../../../apps/client/rendering/preview-surfaces";
import type { PreviewSurface } from "../../../apps/client/assets/preview/asset-preview-protocol";

/**
 * A three-panel calibration strip has disjoint x intervals. The left and
 * right panels share one finish but must retain different picks. The expected
 * slot follows from the ray's physical origin, never from a tags-only lookup.
 */
it("picks the installed Babylon material and stable slot from one indexed buffer", () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    const mesh = new Mesh("strip", scene);
    const data = new VertexData();
    data.positions = [
      0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 2, 0, 0, 1, 1, 0, 2, 0, 0, 3, 0, 0, 2, 1, 0,
    ];
    data.indices = [0, 1, 2, 3, 4, 5, 6, 7, 8];
    data.applyToMesh(mesh);
    const geometry = mesh.geometry;
    const slots = ["left.face", "middle.face", "right.face"];
    const ranges: PreviewSurface[] = slots.map((slot, i) => ({
      firstIndex: i * 3,
      indexCount: 3,
      slot: parseLocalId(slot, ""),
      part: parseLocalId("board", ""),
      appearance: parseSymbol(i === 1 ? "fixture:steel" : "fixture:oak", ""),
    }));
    const oak = new PBRMaterial("oak", scene);
    const steel = new PBRMaterial("steel", scene);
    installPreviewSurfaces(mesh, ranges, (id) => (id === "fixture:oak" ? oak : steel));
    expect(mesh.geometry).toBe(geometry); // No per-slot copy of the CPU or GPU vertices.
    expect(mesh.material).toBeInstanceOf(MultiMaterial);
    const bound = scene.multiMaterials[0]?.subMaterials;
    expect(bound).toHaveLength(2);
    expect(bound?.[0]).toBe(oak);
    expect(bound?.[1]).toBe(steel);
    expect(mesh.subMeshes).toHaveLength(3);
    mesh.computeWorldMatrix(true);
    for (const [i, slot] of slots.entries()) {
      const ray = new Ray(new Vector3(i + 0.2, 0.2, -1), new Vector3(0, 0, 1));
      const hit = mesh.intersects(ray);
      expect(hit.hit).toBe(true);
      expect(surfaceAtFace(ranges, hit.faceId)?.slot).toBe(slot);
      expect(mesh.subMeshes[hit.subMeshId]?.getMaterial(false)).toBe(i === 1 ? steel : oak);
    }
    for (const invalid of [-1, 3, Number.NaN, 0.5])
      expect(surfaceAtFace(ranges, invalid)).toBeUndefined();
  } finally {
    // NullEngine exercises Babylon picking/material ownership without
    // claiming shader compilation, pixel output or physical-device evidence.
    scene.dispose();
    engine.dispose();
  }
});
