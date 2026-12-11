import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import { Scene } from "@babylonjs/core/scene";
import HavokPhysics from "@babylonjs/havok";
import { describe, expect, it } from "vitest";
import { decodeTerrainContact, encodeTerrainContact } from "@scenurgy/asset-sdk";
import type { GeometryBatch, LocalPose } from "@scenurgy/asset-sdk";
import { parseLocalId, parseDurableId, parseSymbol, parseWorldSeed } from "@scenurgy/contracts";
import { ReliefSampler, TerrainTileBuilder } from "@scenurgy/nature-pack";
import { activateTerrainContact } from "../../../apps/client/terrain/physics/terrain-physics";
import type { TerrainContactResult } from "../../../apps/client/terrain/physics/terrain-physics";
import { activateSolidBody } from "../../../apps/client/physics/primitive-physics";
import type { PhysicalConstruction } from "../../../apps/client/physics/primitive-physics";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import type { SolidRayDomain } from "../../../apps/client/physics/physical-ray";

const limits = { bytes: 1_000_000, triangles: 10_000, localMetres: 128 };
const patch = {
  positions: new Float32Array([0, 1, 0, 0, 2, 4, 4, 3, 0]),
  indices: new Uint16Array([0, 1, 2]),
};
const pose: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };
const frame = parseDurableId("fixture:surface", "");

/** Supply the accepted SDK pin, not the renderer or material's current resource. */
function projection(digest: string): PhysicalConstruction {
  const part = parseLocalId("ground", "");
  return {
    body: { kind: "static" },
    parts: [{ id: part, type: parseSymbol("land:Surface", ""), pose }],
    colliders: [
      {
        id: parseLocalId("support", ""),
        part,
        pose,
        response: "solid",
        shape: { kind: "mesh", digest },
      },
    ],
  };
}

/** Independent arbitrary point sample of a known emitted triangle, not a call into Havok. */
function heightAt(mesh: GeometryBatch, x: number, z: number): number {
  const p = mesh.positions,
    ix = mesh.indices;
  for (let i = 0; i < ix.length; i += 3) {
    const [a, b, c] = [ix[i], ix[i + 1], ix[i + 2]].map((v) => (v ?? NaN) * 3);
    if (a === undefined || b === undefined || c === undefined) throw Error("Missing vertex");
    const ax = p[a] ?? NaN,
      az = p[a + 2] ?? NaN;
    const bx = (p[b] ?? NaN) - ax,
      bz = (p[b + 2] ?? NaN) - az,
      cx = (p[c] ?? NaN) - ax,
      cz = (p[c + 2] ?? NaN) - az;
    const det = bx * cz - bz * cx,
      dx = x - ax,
      dz = z - az;
    const u = (dx * cz - dz * cx) / det,
      v = (bx * dz - bz * dx) / det;
    if (u >= -1e-8 && v >= -1e-8 && u + v <= 1 + 1e-8)
      return (1 - u - v) * (p[a + 1] ?? NaN) + u * (p[b + 1] ?? NaN) + v * (p[c + 1] ?? NaN);
  }
  throw Error("Expected independently covered sample");
}

describe("pinned terrain contact", () => {
  it("keeps a stable portable resource and rejects independently re-pinned malformed payloads", async () => {
    const resource = await encodeTerrainContact(patch, limits);
    const sha = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
    expect(resource.shape.digest).toBe(sha(resource.bytes));
    // Changing the source index width is a transport detail, not new surface identity.
    const wide = await encodeTerrainContact(
      { ...patch, indices: new Uint32Array([0, 1, 2]) },
      limits,
    );
    expect(wide.bytes).toEqual(resource.bytes);
    const decoded = await decodeTerrainContact(resource.shape, resource.bytes, limits);
    expect([...decoded.positions]).toEqual([...patch.positions]);
    expect([...decoded.indices]).toEqual([0, 1, 2]);
    await expect(decodeTerrainContact(resource.shape, undefined, limits)).rejects.toMatchObject({
      code: "PackageUnavailable",
    });
    await expect(
      decodeTerrainContact(resource.shape, resource.bytes, { ...limits, triangles: 0 }),
    ).rejects.toMatchObject({ code: "BudgetExceeded" });
    const substituted = resource.bytes.slice();
    substituted[12] = (substituted[12] ?? 0) ^ 1;
    await expect(decodeTerrainContact(resource.shape, substituted, limits)).rejects.toMatchObject({
      code: "InvalidAsset",
    });
    for (const mutate of [
      (v: DataView) => {
        v.setUint32(0, 0, true);
      }, // unknown encoding
      (v: DataView) => {
        v.setUint32(4, 4, true);
      }, // truncated vertex section
      (v: DataView) => {
        v.setFloat32(12, NaN, true);
      },
      (v: DataView) => {
        v.setUint32(52, 99, true);
      }, // index outside the three positions
      (v: DataView) => {
        v.setUint32(52, 0, true);
      }, // repeated vertex collapses a triangle
      (v: DataView) => {
        v.setUint32(52, 2, true);
        v.setUint32(56, 1, true);
      }, // flipped face
    ]) {
      const bytes = resource.bytes.slice();
      mutate(new DataView(bytes.buffer));
      // A matching digest proves identity only: malformed geometry must still fail.
      await expect(
        decodeTerrainContact({ kind: "mesh", digest: sha(bytes) }, bytes, limits),
      ).rejects.toMatchObject({ code: "InvalidAsset" });
    }
  });

  it("installs physical triangles, preserves a hole, fences stale work and joins two real relief tiles", async () => {
    const wasm = await readFile(
      join(process.cwd(), "node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm"),
    );
    const backend = await HavokPhysics({ wasmBinary: new Uint8Array(wasm).buffer });
    const engine = new NullEngine(),
      scene = new Scene(engine);
    const leases: Extract<TerrainContactResult, { kind: "Activated" }>[] = [];
    try {
      scene.useRightHandedSystem = true;
      expect(scene.enablePhysics(new Vector3(0, -9.81, 0), new HavokPlugin(false, backend))).toBe(
        true,
      );
      const physics = scene.getPhysicsEngine();
      if (!physics) throw Error("Real Havok required");
      const root = new TransformNode("sloped-patch", scene);
      root.position.set(10, 2, 20);
      const resource = await encodeTerrainContact(patch, limits);
      const input = projection(resource.shape.digest);
      let current = true;
      // Invalidate before the awaited SHA completes. A late job must not resurrect a collider.
      const pending = activateTerrainContact(root, input, resource.bytes, limits, () => current);
      current = false;
      expect(await pending).toEqual({ kind: "Stale" });
      expect(root.physicsBody).toBeFalsy();
      await expect(
        activateTerrainContact(root, input, new Uint8Array(16), limits, () => true),
      ).rejects.toMatchObject({ code: "InvalidAsset" });
      expect(root.physicsBody).toBeFalsy();
      const active = await activateTerrainContact(root, input, resource.bytes, limits, () => true);
      if (active.kind !== "Activated") throw Error("Unchanged request must install");
      leases.push(active);
      expect(active.triangles).toBe(1);
      expect(scene.meshes).toHaveLength(0);
      const cast = (x: number, z: number) =>
        physics.raycast(new Vector3(x, 20, z), new Vector3(x, -20, z));
      // The incline has local Y=1+0.5X+0.25Z. The far corner, inside the
      // AABB but outside the triangle, must stay empty rather than filled.
      expect(cast(11, 21).hitPointWorld.y).toBeCloseTo(3.75, 4);
      expect(cast(13, 23).hasHit).toBe(false);
      active.dispose();
      active.dispose();
      expect(cast(11, 21).hasHit).toBe(false);
      // A query alone does not prove rigid-body support. Drop a separate
      // 25 cm sphere on a flat, translated, genuinely installed triangle.
      const plate = await encodeTerrainContact(
        { ...patch, positions: new Float32Array([0, 0, 0, 0, 0, 4, 4, 0, 0]) },
        limits,
      );
      const plateLease = await activateTerrainContact(
        root,
        projection(plate.shape.digest),
        plate.bytes,
        limits,
        () => true,
      );
      if (plateLease.kind !== "Activated") throw Error("Missing flat physical support");
      leases.push(plateLease);
      const falling = new TransformNode("test-ball", scene);
      falling.position.set(11, 4, 21);
      const ballRecipe: PhysicalConstruction = {
        ...input,
        body: { kind: "dynamic", mass: 1, centre: [0, 0, 0] },
        colliders: [
          {
            id: parseLocalId("solid", ""),
            part: parseLocalId("ground", ""),
            pose,
            response: "solid",
            shape: { kind: "sphere", radius: 0.25 },
          },
        ],
      };
      const ball = activateSolidBody(falling, ballRecipe, 2);
      try {
        for (let step = 0; step < 180; step++) physics._step(1 / 60);
        expect(falling.position.y).toBeCloseTo(2.25, 2);
      } finally {
        ball.dispose();
      }
      plateLease.dispose();
      const sampler = await ReliefSampler.prepare({
        frame,
        seed: parseWorldSeed(41017),
        featureKey: "fixture/hills",
        datumMm: 0,
        bands: [{ kind: "smooth", amplitudeMm: 4000, wavelengthM: 64 }],
      });
      const builder = new TerrainTileBuilder(sampler);
      const owners = new Map<
        NonNullable<typeof root.physicsBody>,
        ReturnType<typeof parseDurableId>
      >();
      for (const [cell, detail] of [
        [-1, 4],
        [0, 16],
      ] as const) {
        const tile = builder.build({ x: cell, z: 0 }, detail);
        const source = await encodeTerrainContact(tile.geometry, limits);
        const n = new TransformNode("physical-tile", scene);
        n.position.x = cell * 64;
        const ready = await activateTerrainContact(
          n,
          projection(source.shape.digest),
          source.bytes,
          limits,
          () => true,
        );
        if (ready.kind !== "Activated" || !n.physicsBody)
          throw Error("Expected installed terrain tile");
        leases.push(ready);
        owners.set(n.physicsBody, parseDurableId("fixture:tile" + String(cell + 1), ""));
        // Physical support must agree with barycentric interpolation on the exact
        // contact topology both inside the coarse interior and near the shared edge.
        for (const [x, z] of [
          [17.25, 23.4],
          [cell === -1 ? 63.985 : 0.015, 31.37],
        ] as const) {
          const hit = cast(n.position.x + x, z);
          expect(hit.hasHit).toBe(true);
          // Native compressed triangle meshes do not promise bitwise vertex
          // equality. This physical fixture allows at most 2 mm of vertical
          // error across a 64 m tile, independently of render precision.
          expect(Math.abs(hit.hitPointWorld.y - heightAt(tile.geometry, x, z))).toBeLessThan(0.002);
        }
      }
      // Adjacency is not a coverage certificate. Supply the known two-tile
      // domain explicitly; a dirty interval must be incomplete, not a miss.
      const stamp = { frame, epoch: 2, tick: 1 };
      let domain: SolidRayDomain = {
        ...stamp,
        covered: { min: [-64, -20, 0], max: [64, 20, 64] },
        owners,
      };
      const query = createSolidRayQuery(scene, () => domain, 50, 1e-4);
      const seam = { ...stamp, from: [0, 20, 31.37], to: [0, -20, 31.37] } as const;
      expect(query(seam).kind).toBe("Hit");
      domain = { ...domain, covered: undefined };
      expect(query(seam)).toEqual({ kind: "Incomplete", reason: "coverage" });
    } finally {
      for (const lease of leases) lease.dispose();
      scene.dispose();
      engine.dispose();
    }
  });
});
