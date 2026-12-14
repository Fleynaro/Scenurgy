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
  it("seats roadside and wild portraits on their native sockets without a draw per tree", async () => {
    let street = 0,
      wild = 0;
    for (const map of [examples[0]?.map, examples[1]?.map]) {
      if (!map) throw Error("Missing exterior map");
      const session = openVectorGeneration(map);
      const page = { x: 0, z: 0 };
      const batch = await distant(session, page);
      const native = await session.page({ page, lod: 2 });
      expect(native.issues).toEqual([]);
      const cell = batch.instances.find((i) => i.at.x === 0 && i.at.z === 0);
      const draw = cell?.meshes.find((m) => m.part === "horizon");
      if (!cell || !draw?.surfaces || !draw.normals) throw Error("No skyline batch");
      expect(cell.meshes.filter((m) => m.part === "horizon")).toHaveLength(1);
      for (const tree of native.instances.filter((i) => i.classId === "tree")) {
        if (tree.source) street++;
        else wild++;
        const runs = draw.surfaces.filter((s) => s.part === tree.id);
        expect(runs).toHaveLength(1);
        const run = runs[0];
        if (!run) throw Error("Missing crown");
        expect(run.indexCount / 3).toBeLessThanOrEqual(36);
        const v = new Set(draw.indices.subarray(run.firstIndex, run.firstIndex + run.indexCount));
        expect(v.size).toBeLessThanOrEqual(33);
        const c = Math.cos(tree.yaw),
          s = Math.sin(tree.yaw);
        let top = -Infinity,
          width = 0,
          depth = 0;
        const stem = [...v].sort((a, b) => a - b).slice(0, 3);
        for (const index of v) {
          const j = index * 3;
          const y = cell.at.y + Number(draw.positions[j + 1]);
          top = Math.max(y, top);
          // An offset lobe must not protrude beyond a surveyed tree's
          // local half-extents, even on non-axis-aligned streets.
          const x = cell.at.x + Number(draw.positions[j]) - tree.at.x;
          const z = cell.at.z + Number(draw.positions[j + 2]) - tree.at.z;
          width = Math.max(width, Math.abs(c * x - s * z));
          depth = Math.max(depth, Math.abs(s * x + c * z));
          expect(Math.hypot(...draw.normals.subarray(j, j + 3))).toBeCloseTo(1, 5);
        }
        // The first three vertices make a triangular stem ring. With
        // lean its plane is tilted but its centre is still the soil socket.
        const centre = (axis: number) =>
          stem.reduce((sum, i) => sum + Number(draw.positions[i * 3 + axis]), 0) / 3;
        expect(cell.at.x + centre(0)).toBeCloseTo(tree.at.x, 4);
        expect(cell.at.y + centre(1)).toBeCloseTo(tree.at.y, 4);
        expect(cell.at.z + centre(2)).toBeCloseTo(tree.at.z, 4);
        let tip = 0,
          spanX = 0,
          spanZ = 0;
        for (const m of tree.meshes)
          for (let i = 1; i < m.positions.length; i += 3) {
            tip = Math.max(tip, Number(m.positions[i]));
            spanX = Math.max(spanX, Math.abs(Number(m.positions[i - 1])));
            spanZ = Math.max(spanZ, Math.abs(Number(m.positions[i + 1])));
          }
        expect(width).toBeLessThanOrEqual(spanX + 0.0001);
        expect(depth).toBeLessThanOrEqual(spanZ + 0.0001);
        expect(top - tree.at.y).toBeCloseTo(tip, 4);
        const rest = displace(draw, new Set([tree.id]));
        expect(rest?.surfaces?.some((s) => s.part === tree.id)).toBe(false);
      }
    }
    expect(street).toBeGreaterThan(0);
    expect(wild).toBeGreaterThan(0);
  }, 20000);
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
