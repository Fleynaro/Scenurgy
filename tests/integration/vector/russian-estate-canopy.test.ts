import {
  createResolver, LIMITS, openVectorGeneration,
  type Instance, type Lod, type ProjectedMesh,
} from "@scenurgy/generation-pack";
import { relative, routeProviders } from "@scenurgy/generation-pack/urban";
import { expect, it } from "vitest";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";

const page = { x: -1, z: -1 };
const area = [
  { x: -64.5585787, z: -86.6494822 }, { x: 20.6905248, z: -72.8343126 },
  { x: 19.1115, z: 15.5245 }, { x: -77.9859415, z: -1.9654170 },
] as const;
const inner = (p: Instance["at"]) => area.every((a, i) => {
  const b = area[(i + 1) % area.length];
  return !!b && (b.x - a.x) * (p.z - a.z) > (b.z - a.z) * (p.x - a.x);
});
const select = (list: readonly Instance[]) => list.filter((i) => i.id.includes('"estate-garden"') && inner(i.at));
const base = (i: Instance) => i.id.slice(0, i.id.lastIndexOf(":"));

function relativeVertex(m: ProjectedMesh, at: number, item: Instance, reference: Instance) {
  const a = Math.cos(item.yaw), b = Math.sin(item.yaw);
  const x = Number(m.positions[at]), z = Number(m.positions[at + 2]);
  return relative(reference.at, reference.yaw,
    { x: item.at.x + a * x + b * z, z: item.at.z - b * x + a * z });
}

function nativeBounds(item: Instance, reference: Instance) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const m of item.meshes) for (let p = 0; p < m.positions.length; p += 3) {
    const q = relativeVertex(m, p, item, reference);
    x0 = Math.min(x0, q.x);
    x1 = Math.max(x1, q.x);
    z0 = Math.min(z0, q.z);
    z1 = Math.max(z1, q.z);
  }
  return { x0, x1, z0, z1 };
}

function overlaps(a: ReturnType<typeof nativeBounds>, b: ReturnType<typeof nativeBounds>) {
  return a.x0 < b.x1 - 1e-5 && a.x1 > b.x0 + 1e-5 && a.z0 < b.z1 - 1e-5 && a.z1 > b.z0 + 1e-5;
}

/** Base-alpha silhouette of the actual indexed leaf surfaces, not the
 * area of transparent triangles. Uniform local grid in two axis views;
 * this CPU witness is deliberately not a claim about browser mip/shadow. */
function leafPixels(meshes: readonly ProjectedMesh[], direction: number) {
  const n = 76, salt = n / 15, mask = new Uint8Array(n * n);
  for (const m of meshes) {
    const tex = m.surfaceMap;
    if (!tex) continue;
    const pixel = (p: number) => [
      (direction === 0 ? Number(m.positions[p * 3]) : Number(m.positions[p * 3 + 2])) * salt + n / 2,
      Number(m.positions[p * 3 + 1]) * salt,
    ] as const;
    const uv = (p: number) => [Number(tex.uv[p * 2]), Number(tex.uv[p * 2 + 1])] as const;
    const alpha = (u: number, v: number) => {
      const x = Math.min(tex.width - 1, Math.max(0, Math.floor(u * tex.width)));
      const y = Math.min(tex.height - 1, Math.max(0, Math.floor(v * tex.height)));
      return Number(tex.rgba[(y * tex.width + x) * 4 + 3]) / 255;
    };
    for (const r of m.surfaces ?? []) {
      if (!r.part.endsWith("-fan")) continue;
      for (let p = r.firstIndex; p < r.firstIndex + r.indexCount; p += 3) {
        const i = Number(m.indices[p]), j = Number(m.indices[p + 1]), k = Number(m.indices[p + 2]);
        const [a, b, c] = [pixel(i), pixel(j), pixel(k)];
        const [s, t, q] = [uv(i), uv(j), uv(k)];
        const det = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
        if (Math.abs(det) < 1e-7) continue;
        const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
        const x1 = Math.min(n - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
        const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
        const y1 = Math.min(n - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
        for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
          const point = y * n + x;
          if (mask[point]) continue;
          const dx = x + 0.5 - a[0], dy = y + 0.5 - a[1];
          const f = (dx * (c[1] - a[1]) - dy * (c[0] - a[0])) / det;
          const g = ((b[0] - a[0]) * dy - (b[1] - a[1]) * dx) / det;
          if (f < 0 || g < 0 || f + g > 1) continue;
          const h = 1 - f - g;
          if (alpha(s[0] * h + t[0] * f + q[0] * g, s[1] * h + t[1] * f + q[1] * g) >=
              (tex.alphaCutoff ?? 0.34)) mask[point] = 1;
        }
      }
    }
  }
  return mask.reduce((a, b) => a + b, 0);
}

const triangleCount = (m: readonly ProjectedMesh[]) => m.reduce((n, p) => n + p.indices.length / 3, 0);
const livePreset = russiaWorldExamples.find((p) => p.map.seed === 176)?.map;
if (!livePreset) throw Error("Missing native estate preset");
const common = livePreset;

it("keeps both real asymmetric shade pairs native, walkable, and within transfer budget at all three tiers", async () => {
  const live = openVectorGeneration(common);
  const choose = createResolver(routeProviders, { domain: "exterior" });
  let roots: Map<string, Instance["at"]> | undefined;
  for (const lod of [1, 0, 2] satisfies Lod[]) {
    const result = await live.page({ page, lod });
    const stamp = { page, lod, revision: 1, epoch: 1 } as const;
    expect(result.issues).toEqual([]);
    const bytes = packetBytes(readPacket({ result, stamp, elapsedMs: 0 }, stamp));
    expect(bytes).toBeLessThanOrEqual(LIMITS.pageBytes);
    const garden = select(result.instances), trees = garden.filter((i) => i.classId === "tree");
    const footpaths = garden.filter((i) => i.id.endsWith(":footpath"));
    expect(footpaths).toHaveLength(2);
    expect(trees).toHaveLength(4);
    const current = new Map(trees.map((i) => [i.id, i.at]));
    if (roots) expect(current).toEqual(roots);
    else roots = current;
    const evidence = [];
    for (const path of footpaths) {
      const pair = trees.filter((i) => base(i) === base(path));
      const seat = garden.find((i) => i.id === base(path) + ":seat");
      if (!seat) throw Error("Missing native seating");
      expect(pair).toHaveLength(2);
      const clusters = pair.map((i) => Number(i.params?.cluster)).sort();
      expect(clusters).toEqual([0.57, 0.76]);
      const left = pair.map((i) => relative(path.at, path.yaw, i.at).x);
      expect(Number(left[0]) * Number(left[1])).toBeLessThan(-9);
      for (const tree of pair) {
        expect(tree.providerId).toBe("nature.branching-tree");
        expect(tree.contact).toBeUndefined();
        const bounds = nativeBounds(tree, path);
        expect(overlaps(bounds, nativeBounds(path, path))).toBe(false);
        expect(overlaps(bounds, nativeBounds(seat, path))).toBe(false);
        const stems = tree.params;
        if (!stems) throw Error("Missing actual native parameters");
        expect(stems.trunkRadius).toBe(stems.height === 10.5 ? 0.29 : 0.19);
        if (lod !== 1 || stems.cluster !== 0.76) continue;
        const p = await choose({ id: tree.id, classId: tree.classId, providerId: tree.providerId,
          seed: 417, params: { ...stems, cluster: 0.48 },
          ...(tree.context && { context: tree.context }), lod });
        if (p.issue) throw Error(p.issue.message);
        expect(triangleCount(tree.meshes)).toBe(triangleCount(p.asset.meshes));
        const before = [0, 1].map((view) => leafPixels(p.asset.meshes, view));
        const after = [0, 1].map((view) => leafPixels(tree.meshes, view));
        for (const value of before) expect(value).toBeGreaterThan(10);
        expect(after.reduce((sum, x) => sum + x, 0)).toBeGreaterThan(1.16 * before.reduce((sum, x) => sum + x, 0));
        evidence.push({ at: tree.at, before, after, triangles: triangleCount(tree.meshes) });
      }
    }
    if (evidence.length) console.log("EstateCanopyAlpha", JSON.stringify({ lod, bytes, evidence }));
  }
  const winter = openVectorGeneration({ ...common, context: { ...common.context, winter: 1, snow: 0 } });
  const cold = await winter.page({ page, lod: 1 });
  expect(cold.issues).toEqual([]);
  const trees = select(cold.instances).filter((i) => i.classId === "tree");
  expect(new Map(trees.map((i) => [i.id, i.at]))).toEqual(roots);
  for (const tree of trees) {
    expect(tree.meshes.some((m) => m.surfaces?.some((r) => r.part === "stem"))).toBe(true);
    expect(tree.meshes.some((m) => m.surfaces?.some((r) => r.part.endsWith("-fan")))).toBe(false);
  }
}, 44_000);
