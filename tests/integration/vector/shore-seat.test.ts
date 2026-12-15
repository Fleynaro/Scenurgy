import { expect, it } from "vitest";
import { openVectorGeneration, pageBounds, type XZ } from "@scenurgy/generation-pack";
import { surfaceFor, approaches } from "@scenurgy/generation-pack/terrain";
import { cove } from "./shore-survey";
type PageInput = Parameters<typeof approaches>[0];
function scene(x: number, z: number) {
  const page = { x, z };
  const field = surfaceFor(cove);
  const input: PageInput = {
    map: cove,
    page,
    bounds: pageBounds(page),
    lod: 0,
    reservations: [],
    contextAt: () => cove.context ?? {},
    resolve: () => Promise.reject(new Error("Unexpected fitting")),
  };
  const route = approaches(input, field);
  return { page, input, field, route };
}
it("backs a seaside seat with planting, keeping the signed through path open in Near and Far", async () => {
  const world = openVectorGeneration(cove);
  // A short, skew plateau crossing the x=0 ownership seam. Its public
  // route carries the same upstream spine whether or not the kerb fits.
  const check = async (lod: 0 | 2) => {
    const ids = [];
    for (const x of [-1, 0]) {
      const { page, route } = scene(x, 0);
      const run = route.runs.find(
        (r) => r.frame.index === 14 && r.frame.k === 0 && r.a.spine !== undefined,
      );
      if (!run || run.a.spine === undefined) throw Error("Missing cove shoulder");
      const { frame } = run;
      const along = (p: XZ) => (p.x - frame.x) * frame.u + (p.z - frame.z) * frame.v;
      const packet = await world.page({ page, lod });
      expect(packet.issues).toEqual([]);
      const gear = packet.instances.filter((i) => i.id.startsWith('["lido","Central",14,0,'));
      for (const item of gear) {
        const c = Math.cos(item.yaw),
          s = Math.sin(item.yaw);
        let bottom = Infinity,
          clearance = Infinity,
          limit = -Infinity;
        for (const mesh of item.meshes) {
          for (const i of mesh.indices) {
            const a = Number(mesh.positions[3 * i]),
              b = Number(mesh.positions[3 * i + 2]);
            const p = { x: item.at.x + c * a + s * b, z: item.at.z - s * a + c * b };
            const x = along(p);
            clearance = Math.min(clearance, Math.abs(x - run.a.spine));
            limit = Math.max(limit, Math.abs(x - run.a.side));
            bottom = Math.min(bottom, item.at.y + Number(mesh.positions[3 * i + 1]));
          }
        }
        expect(clearance).toBeGreaterThan(1.27);
        expect(limit).toBeLessThan(run.a.width);
        expect(bottom).toBeCloseTo(5.025, 3);
        ids.push({ id: item.id, classId: item.classId, x, yaw: item.yaw });
      }
    }
    return ids;
  };
  const near = await check(0);
  expect(near.map((i) => [i.classId, i.x])).toEqual([
    ["bench", -1],
    ["planter", -1],
    ["litter-bin", 0],
  ]);
  expect(await check(2)).toEqual(near);
}, 45000);
it("admits different shoulders but never furnishes a private or undeveloped site", () => {
  const { input, route, field } = scene(-1, 0);
  const widths = new Set(route.runs.filter((r) => r.a.spine !== undefined).map((r) => r.a.width));
  expect(widths.size).toBeGreaterThan(1);
  const lease = {
    id: "private",
    bounds: { min: { x: -2000, z: -2000 }, max: { x: 2000, z: 2000 } },
  };
  expect(approaches({ ...input, reservations: [lease] }, field).runs).toEqual([]);
  const barren = { ...input, contextAt: () => ({ density: 0 }) };
  expect(approaches(barren, field).runs).toEqual([]);
  expect(approaches({ ...input, contextAt: () => ({ urbanDetail: 0 }) }, field).runs).toEqual([]);
});
