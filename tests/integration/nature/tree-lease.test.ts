import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { Scene } from "@babylonjs/core/scene";
import { parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { VegetationDistribution } from "@scenurgy/nature-pack";
import { decodeTreeTile, installTreeTile } from "../../../apps/client/terrain/rendering/tree-lease";
import { expect, it, vi } from "vitest";

const frame = parseDurableId("fixture:trees", "/frame"),
  owner = { x: -1, z: 0 };
/** Real scatter proposal, not hand-built matrix buffers: a renderer cannot change the ground height or site radius. */
async function fixture() {
  const d = await VegetationDistribution.prepare({
    frame,
    featureKey: "upland/trees",
    seed: parseWorldSeed(41017),
    minRadiusMm: 420,
    maxRadiusMm: 780,
    minSpacingMm: 4000,
    maxSlopePermille: 450,
  });
  const groundDigest = "a".repeat(64),
    expected = { frame, owner, groundDigest, recipeDigest: d.digest, featureScope: d.featureScope };
  const ground = {
    frame,
    digest: groundDigest,
    attempts: () => 12,
    sample: (x: number, z: number) => ({
      kind: "Supported" as const,
      heightMm: 3200 + 25 * x - 40 * z,
      slopePermille: 48,
    }),
  };
  return {
    tile: d.distribute(owner, ground),
    east: d.distribute({ x: 0, z: 0 }, ground),
    expected,
  };
}
it("applies exact site transforms and keeps touching cells disjoint with bounded native owners", async () => {
  const { tile, east, expected } = await fixture();
  const e = new NullEngine(),
    s = new Scene(e);
  // NullEngine never creates real GL contexts; opt into its in-memory native-instance bookkeeping.
  // The browser test separately proves the geometry issues actual WebGL2 instanced draws.
  e.getCaps().instancedArrays = true;
  try {
    const west = installTreeTile(s, tile, expected, { originCell: owner }),
      next = installTreeTile(s, east, { ...expected, owner: east.owner }, { originCell: owner });
    expect(west.instanceCount).toBeGreaterThan(0);
    expect(next.instanceCount).toBeGreaterThan(0);
    expect(s.meshes).toHaveLength(4);
    expect(s.materials).toHaveLength(4);
    expect(s.meshes.every((m) => !m.isEnabled())).toBe(true);
    west.setEnabled(true);
    next.setEnabled(true);
    const keys = new Set<string>();
    for (const [logical, lease] of [
      [tile, west],
      [east, next],
    ] as const) {
      const m = s.getMeshByName(["tree", logical.owner.x, logical.owner.z, "trunk"].join(":"));
      if (!(m instanceof Mesh)) throw new Error("Expected a native thin-instance source");
      const copies = m.thinInstanceGetWorldMatrices();
      expect(copies).toHaveLength(lease.instanceCount);
      for (const [index, matrix] of copies.entries()) {
        const c = logical.candidates[index];
        if (!c) throw new Error("No logical candidate for native instance");
        expect(matrix.getTranslation().x + m.position.x).toBe(c.xM - owner.x * 64);
        expect(matrix.getTranslation().z + m.position.z).toBe(c.zM - owner.z * 64);
        expect(matrix.getTranslation().y).toBeCloseTo(c.heightMm / 1000, 5);
        // Read the physical horizontal scale off a real Babylon matrix rather than from descriptor metadata.
        expect(Math.hypot(matrix.m[0] ?? NaN, matrix.m[2] ?? NaN)).toBeCloseTo(
          c.radiusMm / 1000,
          5,
        );
        expect(lease.keyAt(index)).toBe(c.key);
        // A picking index repeats in the neighboring bank and on the crown prototype. Resolve it
        // through this particular native mesh and the actual uploaded frame origin.
        expect(lease.inspect(m, 0, index)).toEqual({
          key: c.key,
          part: "trunk",
          material: "bark",
          cell: logical.owner,
          position: [c.xM - owner.x * 64, c.heightMm / 1000, c.zM - owner.z * 64],
        });
        expect((lease === west ? next : west).inspect(m, 0, index)).toBeUndefined();
        keys.add(c.key);
      }
      expect(lease.triangles).toBe(lease.instanceCount * 128);
      expect(lease.drawMeshes).toBe(2);
      expect(lease.activeMeshes()).toHaveLength(lease.drawMeshes);
      expect(lease.activeMeshes().every((mesh) => lease.owns(mesh))).toBe(true);
      expect(lease.inspect(m, m.getTotalIndices() / 3, 0)).toBeUndefined();
      expect(lease.inspect(m, 0, lease.instanceCount)).toBeUndefined();
    }
    expect(keys.size).toBe(west.instanceCount + next.instanceCount);
    west.dispose();
    west.dispose();
    west.setEnabled(true);
    expect(west.keyAt(0)).toBeUndefined();
    expect(west.isReady()).toBe(false);
    expect(west.activeMeshes()).toHaveLength(0);
    expect(s.meshes).toHaveLength(2);
    next.dispose();
    expect(s.meshes).toHaveLength(0);
    expect(s.materials).toHaveLength(0);
  } finally {
    s.dispose();
    e.dispose();
  }
});
it("rejects stale or inflated input, duplicate and foreign owners before allocating; empty tiles allocate nothing", async () => {
  const { tile, expected } = await fixture(),
    first = tile.candidates[0];
  if (!first) throw new Error("Fixture needs a candidate");
  const engine = new NullEngine(),
    scene = new Scene(engine),
    finish = vi.fn();
  try {
    for (const source of [
      { ...tile, groundDigest: "b".repeat(64) },
      { ...tile, candidates: [{ ...first, xM: 0 }] },
      { ...tile, candidates: [{ ...first, key: first.key.replace("/-1/", "/0/") }] },
      { ...tile, candidates: [first, first] },
      { ...tile, candidates: [{ ...first, heightMm: Infinity }] },
      { ...tile, candidates: Array.from({ length: 65 }, () => first) },
    ])
      expect(() => decodeTreeTile(source, expected)).toThrow();
    expect(() =>
      installTreeTile(scene, tile, expected, {
        maxTriangles: tile.candidates.length * 128 - 1,
        observe: () => ({ finish }),
      }),
    ).toThrow("budget");
    expect(finish).toHaveBeenCalledWith("error", "Rejected", expect.any(Object));
    expect(() => installTreeTile(scene, tile, expected)).toThrow("native instancing");
    expect(() => installTreeTile(scene, tile, expected, { originCell: { x: 1000, z: 0 } })).toThrow(
      "Rebase",
    );
    const empty = installTreeTile(scene, { ...tile, candidates: [] }, expected, {
      maxInstances: 0,
      maxTriangles: 0,
    });
    expect(empty.drawMeshes).toBe(0);
    expect(empty.isReady()).toBe(true);
    expect(empty.triangles).toBe(0);
    expect(scene.meshes).toHaveLength(0);
    empty.dispose();
  } finally {
    scene.dispose();
    engine.dispose();
  }
});
