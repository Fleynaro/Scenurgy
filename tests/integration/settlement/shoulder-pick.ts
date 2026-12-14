import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { expect } from "vitest";
import { Ray } from "@babylonjs/core/Culling/ray";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import type { SiteGeometry, SiteBatch } from "@scenurgy/settlement-pack";
import { siteInspector } from "../../../apps/client/rendering/site/inspection";

/** @param geometry - Unmodified transferred resident optical packet.
 * @param key - An observed plant or precise optical leaf identity.
 * The real inspector, not a test-only part lookup, must identify the displaced
 * leaf where the output actually put it, on either optical tier. */
export function pickSkirt(geometry: SiteGeometry, key: string) {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    scene.useRightHandedSystem = true;
    // The foliage batch may have several named regions or straddle a page.
    // Choose the true low face, not whichever region was emitted first.
    let low = Infinity,
      chosen = -1,
      drawn: SiteBatch | undefined;
    const corner = (batch: SiteBatch, i: number) =>
      Vector3.FromArray(batch.positions, 3 * Number(batch.indices[i]));
    for (const batch of geometry.batches) {
      if (batch.material !== "leaf") continue;
      for (const part of batch.parts) {
        if (part.part !== key && !part.part.startsWith(key + ":")) continue;
        for (let f = part.firstFace; f < part.firstFace + part.faceCount; f++) {
          const h =
            corner(batch, 3 * f).y + corner(batch, 3 * f + 1).y + corner(batch, 3 * f + 2).y;
          if (h < low) {
            low = h;
            chosen = f;
            drawn = batch;
          }
        }
      }
    }
    if (!drawn) throw Error("Missing directed leaves");
    const batch = drawn;
    const part = batch.parts.find(
      (p) => chosen >= p.firstFace && chosen < p.firstFace + p.faceCount,
    );
    if (!part) throw Error("Missing directed leaf identity");
    const mesh = new Mesh("low-branch", scene);
    mesh.material = new PBRMaterial("display-leaf", scene);
    const data = new VertexData();
    data.positions = batch.positions;
    data.indices = batch.indices;
    data.normals = batch.normals;
    data.applyToMesh(mesh);
    mesh.computeWorldMatrix(true);
    const a = corner(batch, chosen * 3),
      b = corner(batch, chosen * 3 + 1),
      c = corner(batch, chosen * 3 + 2);
    const normal = Vector3.Cross(b.subtract(a), c.subtract(a)).normalize();
    const mid = a
      .add(b)
      .add(c)
      .scale(1 / 3);
    const ray = new Ray(mid.add(normal.scale(0.005)), normal.negate(), 0.01);
    const hit = mesh.intersects(ray);
    const inspected = siteInspector(new Map([[mesh, batch]]), geometry)(hit);
    expect(hit.faceId).toBe(chosen);
    expect(inspected?.value.title).toBe("Landscape · " + part.part);
    expect(inspected?.range?.firstIndex).toBe(part.firstFace * 3);
    expect(inspected?.range?.indexCount).toBe(part.faceCount * 3);
  } finally {
    scene.dispose();
    engine.dispose();
  }
}
