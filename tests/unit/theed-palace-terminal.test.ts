import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { rotateVector, validateBuiltAsset } from "@scenurgy/asset-sdk";
import { parseLocalId, parseSymbol } from "@scenurgy/contracts";
import type { Socket } from "@scenurgy/levels-pack";
import { closeMouth } from "@scenurgy/star-wars-pack/levels/theed-palace";

type Door = Awaited<ReturnType<typeof closeMouth>>;
const bronze = 0x9d6a3b,
  stone = 0xe2c5a4;
const small: Socket = {
  via: "hall",
  at: [0, 0, 0],
  yaw: 0,
  width: 2,
  height: 2.3,
  profile: "square",
};
const oblique: Socket = {
  ...small,
  at: [8.491, 5.72, -12.84],
  yaw: 0.735,
  width: 4.25,
  height: 3.8,
};
const broad: Socket = { ...small, at: [-36, 1.5, 29], yaw: -1.374, width: 9, height: 7 };

/** @param s - Independently supplied mouth. @param positions - Packed triangle vertices.
 * @param indices - If absent the collider is raw triangle soup.
 * @returns A lateral/elevation ray test with front and rear depths. This
 * never reads the builder's bounds, part poses or precomputed normal stream. */
function probe(s: Socket, positions: Float32Array, indices?: Uint16Array | Uint32Array) {
  const c = Math.cos(s.yaw),
    d = Math.sin(s.yaw);
  const point = (i: number) => {
    const base = 3 * (indices?.[i] ?? i);
    const x = (positions[base] ?? NaN) - s.at[0],
      z = (positions[base + 2] ?? NaN) - s.at[2];
    return { u: c * z - d * x, y: (positions[base + 1] ?? NaN) - s.at[1], depth: c * x + d * z };
  };
  type Corner = ReturnType<typeof point>;
  const triangles: {
    a: Corner;
    b: Corner;
    e: Corner;
    bx: number;
    by: number;
    ex: number;
    ey: number;
    determinant: number;
  }[] = [];
  for (let i = 0; i < (indices?.length ?? positions.length / 3); i += 3) {
    const a = point(i),
      b = point(i + 1),
      e = point(i + 2);
    const bx = b.u - a.u,
      by = b.y - a.y,
      ex = e.u - a.u,
      ey = e.y - a.y;
    const determinant = bx * ey - by * ex;
    if (Math.abs(determinant) < 1e-9) continue;
    triangles.push({ a, b, e, bx, by, ex, ey, determinant });
  }
  return (u: number, y: number) => {
    let front = Infinity,
      rear = -Infinity;
    for (const { a, b, e, bx, by, ex, ey, determinant } of triangles) {
      const x = u - a.u,
        h = y - a.y;
      const k = (x * ey - h * ex) / determinant,
        j = (h * bx - x * by) / determinant;
      if (k < -1e-7 || j < -1e-7 || j + k > 1.0000001) continue;
      const depth = a.depth + k * (b.depth - a.depth) + j * (e.depth - a.depth);
      // The positive lateral/up winding faces the inside of the room.
      if (determinant > 0) front = Math.min(front, depth);
      else rear = Math.max(rear, depth);
    }
    return { front, rear };
  };
}
/** @param door - Real visual batches rewrapped in the common SDK envelope.
 * @param level - Requested level. @returns Observed triangle and storage use. */
function validate(door: Door, level: number) {
  const digest = "d".repeat(64);
  return validateBuiltAsset(
    {
      provider: parseSymbol("star-wars:terminal.fixture", ""),
      digest,
      recipeVersion: 1,
      catalog: digest,
      packageDigest: digest,
      dependencyFingerprint: digest,
      construction: door.construction,
    },
    {
      recipe: digest,
      level,
      schemaVersion: 1,
      geometry: door.meshes.map((m, i) => {
        if (!m.normals || !m.surfaces) throw new Error("Incomplete terminal mesh");
        return {
          id: parseLocalId("draw." + String(i), ""),
          positions: m.positions,
          indices: m.indices,
          normals: m.normals,
          mapping: { kind: "triplanar", metresPerUnit: 1 },
          surfaces: m.surfaces,
        };
      }),
    },
  );
}
for (const [i, socket] of [small, oblique, broad].entries()) {
  it("seals the full rectangular opening at every LOD: pose " + String(i), async () => {
    let triangles = Infinity,
      bytes = Infinity;
    const root = await closeMouth(socket, "door", 0, bronze, stone);
    expect(root.port).toMatchObject({
      contract: "levels:Passage",
      version: 1,
      part: "door",
      id: "door.socket",
      required: true,
      pose: { position: socket.at },
    });
    const axis = rotateVector([1, 0, 0], root.port.pose.rotation);
    expect(axis[0]).toBeCloseTo(-Math.cos(socket.yaw), 10);
    expect(axis[2]).toBeCloseTo(-Math.sin(socket.yaw), 10);
    expect(root.construction.attachments).toEqual([root.port]);
    expect(root.contact.length).toBe(12 * 9);
    expect(root.construction.colliders).toMatchObject([
      {
        response: "solid",
        part: "door",
        shape: { kind: "mesh", digest: createHash("sha256").update(root.contact).digest("hex") },
      },
    ]);
    const collision = probe(socket, root.contact);
    for (const level of [0, 1, 2] as const) {
      const door = level === 0 ? root : await closeMouth(socket, "door", level, bronze, stone);
      expect(door.contact).toEqual(root.contact);
      expect(door.construction).toEqual(root.construction);
      const stats = validate(door, level);
      expect(stats.triangles).toBeLessThan(triangles);
      expect(stats.bytes).toBeLessThan(bytes);
      ({ triangles, bytes } = stats);
      expect(door.meshes.length).toBeLessThanOrEqual(6);
      const hits = new Set(door.meshes.flatMap((m) => m.surfaces?.map((r) => r.part) ?? []));
      expect(hits).toEqual(new Set(door.construction.parts.map((p) => p.id)));
      expect(hits.has("door.joint")).toBe(true);
      expect(hits.has("door.right.stripe")).toBe(true);
      expect(door.construction.slots.every((slot) => slot.optical.kind === "opaque")).toBe(true);
      const visual = door.meshes.map((m) => probe(socket, m.positions, m.indices));
      const half = socket.width / 2,
        h = socket.height;
      // Sample both jambs, the centre joint, and the two leaves. Verify first
      // hits, since the unbroken rear face alone could hide a missing leaf.
      for (const u of [-half + 0.001, -half * 0.73, -0.018, 0, 0.018, half * 0.36, half - 0.001])
        for (const y of [0.001, h * 0.18, h * 0.36, h * 0.66, h * 0.85, h - 0.001]) {
          const physical = collision(u, y),
            drawn = visual.map((ray) => ray(u, y));
          expect(physical.front).toBeCloseTo(0, 5);
          expect(physical.rear).toBeCloseTo(0.16, 5);
          const depth = Math.min(...drawn.map((hit) => hit.front));
          expect(depth).toBeGreaterThanOrEqual(-0.00001);
          expect(depth).toBeLessThanOrEqual(0.01401);
          expect(Math.max(...drawn.map((hit) => hit.rear))).toBeCloseTo(physical.rear, 5);
        }
      for (const [u, y] of [
        [-half - 0.01, h / 2],
        [half + 0.01, h / 2],
        [0, -0.01],
        [0, h + 0.01],
      ] as const) {
        for (const ray of [collision, ...visual])
          expect(ray(u, y)).toEqual({ front: Infinity, rear: -Infinity });
      }
    }
  });
}

it("uses independently editable finishes and owner identities without changing the solid", async () => {
  const a = await closeMouth(oblique, "a", 0, bronze, stone);
  const b = await closeMouth(oblique, "b", 0, 0xc29365, 0xc4bdad);
  expect(a.meshes.find((m) => m.material.endsWith(".stone"))?.color).not.toEqual(
    b.meshes.find((m) => m.material.endsWith(".stone"))?.color,
  );
  expect(a.meshes.find((m) => m.material.endsWith(".bronze"))?.color).not.toEqual(
    b.meshes.find((m) => m.material.endsWith(".bronze"))?.color,
  );
  expect(a.contact).toEqual(b.contact);
  expect(b.port.id).toBe("b.socket");
  expect(b.construction.slots.every((s) => s.id.startsWith("b."))).toBe(true);
  expect(b.meshes.every((m) => m.surfaces?.every((r) => r.slot.startsWith("b.")))).toBe(true);
});

it("requires an adapter for other profiles and rejects invalid dimensions and poses", async () => {
  for (const profile of ["round", "arch", "vault", "chamfer"] as const) {
    await expect(closeMouth({ ...small, profile }, "door", 0, bronze, stone)).rejects.toThrow(
      /adapter/,
    );
  }
  for (const change of [
    { width: 1.99 },
    { width: 9.01 },
    { height: 7.01 },
    { height: 0 },
    { yaw: NaN },
    { at: [1, Infinity, 0] as const },
  ])
    await expect(closeMouth({ ...small, ...change }, "door", 0, bronze, stone)).rejects.toThrow();
  await expect(closeMouth(small, "door", 0, -1, stone)).rejects.toThrow();
  await expect(closeMouth(small, "door", 0, bronze, 0x1000000)).rejects.toThrow();
});

it("keeps the individual optical hits on a translated, turned door across rebuilds and LOD swaps", async () => {
  for (const lod of [0, 1, 2] as const) {
    const rebuilt = await closeMouth(oblique, "gate", lod, bronze, stone);
    const twin = await closeMouth(oblique, "gate", lod, bronze, stone);
    expect(rebuilt.meshes).toEqual(twin.meshes);
    expect(rebuilt.contact).toEqual(twin.contact);
    const ranges = rebuilt.meshes.flatMap((m) =>
      (m.surfaces ?? []).map((r) => ({
        part: r.part,
        ray: probe(
          oblique,
          m.positions,
          m.indices.subarray(r.firstIndex, r.firstIndex + r.indexCount),
        ),
      })),
    );
    // Fixed points in the director's local aperture, not derived from a part
    // bound. Ignore the exterior backing plate and require a unique front hit.
    for (const [x, y, expected] of [
      [0, 0.7, "joint"],
      [-0.02, 0.56, "left.stripe"],
      [0.02, 1.63, "right.stripe"],
      [-2.087, 0.25, "left.post"],
      [2.094, 3.5, "right.post"],
      [0.52, 3.78, "head"],
      [-0.8, 0.52, "left.lower"],
      [0.8, 2.57, "right.upper"],
    ] as const) {
      expect(ranges.filter((r) => Number.isFinite(r.ray(x, y).front)).map((r) => r.part)).toEqual([
        "gate." + expected,
      ]);
    }
  }
});
