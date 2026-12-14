import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  LIMITS,
  openVectorGeneration,
  PAGE_SIZE,
  type Instance,
  type Page,
  type PageGeneration,
  type PageResult,
  type VectorMap,
} from "@scenurgy/generation-pack";
import { examples } from "../../../apps/client/generation/examples";
import { displace, sectors } from "../../../apps/client/generation/horizon";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";

async function distant(session: PageGeneration, page: Page) {
  const stamp = { page, epoch: 1, revision: 1, lod: 2, horizon: true } as const;
  const result = await session.page(stamp);
  expect(result.issues).toEqual([]);
  const packet = readPacket({ stamp, elapsedMs: 1, result }, stamp);
  expect(packetBytes(packet)).toBeLessThan(1.5 * 1024 * 1024);
  return result;
}
function digest(result: PageResult) {
  const hash = createHash("sha256");
  for (const item of result.instances) {
    hash.update(item.id);
    for (const m of item.meshes) {
      hash.update(JSON.stringify(m.surfaces ?? []));
      for (const data of [
        m.positions,
        m.indices,
        m.normals,
        m.colors,
        m.surfaceMap?.uv,
        m.courseWidth,
      ])
        if (data) hash.update(data);
    }
  }
  return hash.digest("hex");
}
function seam(item: Instance | undefined, localX: number) {
  const land = item?.meshes.find((m) => m.part === "terrain");
  if (!land || !land.normals || !land.colors) throw Error("No ground");
  const values = [];
  for (let i = 0; i < land.positions.length; i += 3)
    if (land.positions[i] === localX) {
      const color = (4 * i) / 3;
      values.push([
        ...land.positions.subarray(i + 1, i + 3),
        ...land.normals.subarray(i, i + 3),
        ...land.colors.subarray(color, color + 4),
      ]);
    }
  return values.sort((a, b) => (a[1] ?? 0) - (b[1] ?? 0));
}
describe("Two-scale exterior projections", () => {
  it("replays identical sector batches in reverse order and shares terrain seams with the native lattice", async () => {
    const remote: VectorMap = { version: 1, mode: "exterior", seed: 93846, features: [] };
    for (const [map, x, z] of [
      [examples[1]?.map, 0, 0],
      [remote, 4544, 3504],
    ] as const) {
      if (!map) throw Error("Expected exterior drawing");
      const east = { x, z },
        west = { x: x - 2, z };
      const forward = openVectorGeneration(map),
        reverse = openVectorGeneration(map);
      const left = await distant(forward, west),
        right = await distant(forward, east);
      expect(digest(await distant(reverse, east))).toBe(digest(right));
      expect(digest(await distant(reverse, west))).toBe(digest(left));
      const primary = await forward.page({ page: east, lod: 2 });
      expect(primary.issues).toEqual([]);
      const e = seam(
        right.instances.find((i) => i.at.x === x * PAGE_SIZE && i.at.z === z * PAGE_SIZE),
        0,
      );
      expect(e).toHaveLength(33);
      expect(
        seam(
          left.instances.find((i) => i.at.x === (x - 1) * PAGE_SIZE && i.at.z === z * PAGE_SIZE),
          PAGE_SIZE,
        ),
      ).toEqual(e);
      expect(
        seam(
          primary.instances.find((i) => i.classId === "terrain"),
          0,
        ),
      ).toEqual(e);
    }
  }, 30_000);
  it("preserves the IDs of native major structures and excludes a foreground crossing by run, without mutating its source", async () => {
    const session = openVectorGeneration(examples[0]?.map);
    const page = { x: 0, z: 0 };
    const batch = await distant(session, page);
    const native = await session.page({ page, lod: 2 });
    expect(native.issues).toEqual([]);
    const draw = batch.instances[0]?.meshes.find((m) => m.part === "horizon");
    if (!draw?.surfaces) throw Error("Expected massing");
    const major = native.instances.filter((i) =>
      ["interchange", "apartment", "commercial", "house"].includes(i.classId),
    );
    expect(major.length).toBeGreaterThanOrEqual(4);
    const ids = new Set(draw.surfaces.map((s) => s.part));
    for (const i of major) expect(ids.has(i.id)).toBe(true);
    const crossing = major.find((i) => i.classId === "interchange");
    if (!crossing) throw Error("Expected crossing");
    expect(draw.courseWidth?.some((weight) => weight < 1)).toBe(true);
    expect(major.every((i) => i.meshes.every((m) => !m.courseWidth))).toBe(true);
    const before = digest(batch);
    const trimmed = displace(draw, new Set([crossing.id]));
    expect(trimmed?.positions).toBe(draw.positions);
    expect(trimmed?.courseWidth).toBe(draw.courseWidth);
    expect(trimmed?.surfaces?.some((r) => r.part === crossing.id)).toBe(false);
    expect(trimmed?.surfaces?.length).toBe(draw.surfaces.length - 1);
    expect(trimmed?.surfaces?.[0]?.firstIndex).toBe(0);
    expect(trimmed?.indices.length).toBeLessThan(draw.indices.length);
    expect(displace(draw, ids)).toBeUndefined();
    expect(displace(draw, new Set())).toBe(draw);
    expect(digest(batch)).toBe(before);
  }, 15_000);
  it("stitches the coarse terrain to every sample at the populated edge and keeps the centre empty", async () => {
    const session = openVectorGeneration({
      version: 1,
      mode: "exterior",
      seed: 93846,
      features: [],
    });
    const stamp = { page: { x: 4544, z: 3504 }, epoch: 1, revision: 1, apron: 5, lod: 2 } as const;
    const result = await session.page(stamp);
    expect(result.issues).toEqual([]);
    const packet = readPacket({ stamp, elapsedMs: 1, result }, stamp);
    expect(packetBytes(packet)).toBeLessThan(1024 * 1024);
    const outer = result.instances[0];
    if (!outer) throw Error("No apron");
    const { x, z } = stamp.page;
    const inner = await distant(session, { x: x + 4, z });
    const active = inner.instances.find(
      (i) => i.at.x === (x + 5) * PAGE_SIZE && i.at.z === z * PAGE_SIZE,
    );
    const offset = z * PAGE_SIZE - outer.at.z;
    const line = seam(outer, (x + 6) * PAGE_SIZE - outer.at.x)
      .filter(([, p]) => p !== undefined && p >= offset && p <= offset + PAGE_SIZE)
      .map(([y, p, ...rest]) => [y, Number(p) - offset, ...rest]);
    expect(line).toHaveLength(33);
    expect(line).toEqual(seam(active, PAGE_SIZE));
    const ground = outer.meshes[0];
    if (!ground) throw Error("Missing apron terrain");
    const centerX = (x + 0.5) * PAGE_SIZE - outer.at.x,
      centerZ = offset + 0.5 * PAGE_SIZE;
    const a = ground.positions;
    let nearest = Infinity;
    for (let i = 0; i < a.length; i += 3)
      nearest = Math.min(
        nearest,
        Math.max(Math.abs(Number(a[i]) - centerX), Math.abs(Number(a[i + 2]) - centerZ)),
      );
    expect(nearest).toBe(5.5 * PAGE_SIZE);
    expect(ground.indices.length / 3).toBeLessThan(14000);
  }, 15000);
  it("clamps at the signed world boundary and fences malformed or cancelled requests", async () => {
    const session = openVectorGeneration({
      version: 1,
      mode: "exterior",
      seed: 4242,
      features: [],
    });
    const edge = { x: LIMITS.pageIndex, z: LIMITS.pageIndex };
    expect((await distant(session, edge)).instances).toHaveLength(1);
    expect(sectors(edge, 5).every((p) => p.x <= edge.x && p.z <= edge.z)).toBe(true);
    expect(
      (await session.page({ page: { x: 1, z: 0 }, lod: 2, horizon: true })).issues[0]?.code,
    ).toBe("invalid");
    expect((await session.page({ page: edge, lod: 0, horizon: true })).issues[0]?.code).toBe(
      "invalid",
    );
    expect(
      (await session.page({ page: edge, lod: 2, horizon: true }, AbortSignal.abort())).issues[0]
        ?.code,
    ).toBe("cancelled");
  });
});
