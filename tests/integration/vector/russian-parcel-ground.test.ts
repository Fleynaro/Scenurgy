import { createResolver, openVectorGeneration, owner, type Instance } from "@scenurgy/generation-pack";
import { relative, routeProviders } from "@scenurgy/generation-pack/urban";
import { expect, it } from "vitest";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
// eslint-disable-next-line no-restricted-imports -- Probe the private lease partition without exposing the renderer.
import { residentialGround } from "../../../asset-packs/generation/urban/parcel-ground";

const context = { region: "russia", era: "modern", density: 0.77 } as const;
const request = {
  id: "bar", classId: "apartment", providerId: "russia.stalinka", seed: 27, lod: 1, context,
} as const;
const lot = {
  id: "bar", source: "bank", at: { x: 31, z: 122 }, context, yaw: 0,
  width: 30, roadWidth: 8.8, depth: 28, verge: 4.1, kerbReach: 0.4, pavingWidth: 32,
  station: 1, count: 2, block: 1, corridor: "bank", returns: [], density: 0.77,
  centerScore: 0.5, urbanity: 1, bounds: { min: { x: 15, z: 108 }, max: { x: 47, z: 141 } },
  village: false, court: false, exposed: false,
} as const;

it("keeps a split sidewalk on its own page without granting an unrelated lease", () => {
  const slots = residentialGround(lot, request, 0.23);
  if (!slots?.[0] || !slots[1]) throw Error("Expected a level, serviced Russian residence");
  const [bed, walk] = slots;
  expect(owner(bed.at)).toEqual(owner(lot.at));
  expect(owner(walk.at)).not.toEqual(owner(lot.at));
  expect(walk.at.z - walk.depth / 2).toBeCloseTo(bed.at.z + bed.depth / 2);
  expect(walk.depth).toBeCloseTo(4.5);
  expect(residentialGround(lot, { ...request, lod: 2 }, 0.23)).toEqual(slots);
  for (const patch of [
    { region: "american" }, { era: "medieval" }, { era: "scifi" }, { urbanDetail: 0 },
  ] as const)
    expect(residentialGround({ ...lot, context: { ...context, ...patch } }, request, 0.23)).toBeUndefined();
  for (const classId of ["house", "commercial", "church", "park"])
    expect(residentialGround(lot, { ...request, classId }, 0.23)).toBeUndefined();
  expect(residentialGround({ ...lot, court: true }, request, 0.23)).toBeUndefined();
  expect(residentialGround(lot, { ...request, providerId: "russia.brezhnevka" }, 0.23)).toBeUndefined();
});

// Only indexed top triangles count, never a material name or the mesh bounds.
function measure(meshes: Instance["meshes"]) {
  const surfaces: ((x: number, z: number) => boolean)[] = [];
  let area = 0;
  for (const { positions: p, indices } of meshes) {
    for (let i = 0; i < indices.length; i += 3) {
      const a = 3 * Number(indices[i]), b = 3 * Number(indices[i + 1]), c = 3 * Number(indices[i + 2]);
      if ([a, b, c].some((j) => Math.abs(Number(p[j + 1]) - 0.23) > 0.0001)) continue;
      const x = Number(p[a]), z = Number(p[a + 2]);
      const u = Number(p[b]) - x, v = Number(p[b + 2]) - z;
      const e = Number(p[c]) - x, f = Number(p[c + 2]) - z;
      const det = u * f - v * e;
      if (Math.abs(det) < 1e-8) continue;
      area += Math.abs(det) / 2;
      surfaces.push((px, pz) => {
        const l = ((px - x) * f - (pz - z) * e) / det;
        const m = ((pz - z) * u - (px - x) * v) / det;
        return l >= -0.00001 && m >= -0.00001 && l + m <= 1.00001;
      });
    }
  }
  return { area, has: (x: number, z: number) => surfaces.some((test) => test(x, z)) };
}

it("leaves the actual return open and supports every indexed native foot on the marked block", async () => {
  const map = russiaWorldExamples.find((e) => e.map.seed === 138)?.map;
  if (!map) throw Error("Missing long avenue example");
  const result = await openVectorGeneration(map).page({ page: { x: 0, z: 0 }, lod: 1 });
  expect(result.issues).toEqual([]);
  const id = JSON.stringify(["streets", "~auto:0:0:region", "parcel", 0, 0, "n", 1]);
  const pick = (suffix: string) => result.instances.find((i) => i.id === id + suffix);
  const house = pick(""), bed = pick(":footing"), street = pick(":paving");
  if (!house || !bed?.params || !street?.params) throw Error("Missing housing, bearing, or walk");
  expect(house.providerId).toBe("russia.stalinka");
  const width = Number(bed.params.width), depth = Number(bed.params.depth);
  const support = measure(bed.meshes), axis = relative(bed.at, bed.yaw, house.at);
  expect(Math.abs(axis.x)).toBeGreaterThan(1);
  expect(support.area).toBeLessThan(width * depth * 0.8);
  expect(support.has(axis.x, -depth / 2 + 1)).toBe(false);
  expect(support.has(axis.x, depth / 2 - 0.02)).toBe(true);
  const seam = relative(bed.at, bed.yaw, street.at);
  expect(seam.z).toBeCloseTo((depth + Number(street.params.depth)) / 2, 5);
  expect(street.at.y).toBeCloseTo(bed.at.y, 5);
  expect(measure(street.meshes).has(axis.x, -Number(street.params.depth) / 2 + 0.02)).toBe(true);
  let contacts = 0;
  for (const { positions: p, indices } of house.meshes)
    for (const i of indices) {
      if (Math.abs(house.at.y + Number(p[3 * i + 1]) - bed.at.y - 0.23) > 0.0001) continue;
      contacts++;
      expect(support.has(axis.x + Number(p[3 * i]), axis.z + Number(p[3 * i + 2]))).toBe(true);
    }
  expect(contacts).toBeGreaterThan(0);
}, 30_000);

it("keeps an optional side passage opposite its return and rejects malformed requests", async () => {
  const resolve = createResolver(routeProviders, { domain: "exterior" });
  const base = { ...request, classId: "public-paving", providerId: "base.public-paving" };
  const params = {
    layout: "residential-footing", width: 27, depth: 29, rise: 0.23,
    span: 22, run: 10.5, wing: 6.4, leg: 9.6, facing: -1, accessSide: 1,
  };
  for (const facing of [-1, 1]) for (const lod of [0, 1, 2] as const) {
    const fit = await resolve({ ...base, lod, params: { ...params, facing, accessSide: -facing } });
    if (fit.issue) throw Error(fit.issue.message);
    const { has } = measure(fit.asset.meshes);
    expect(has(-facing * 13.49, -11.3)).toBe(true);
    expect(has(-facing * 13.49, -7)).toBe(false);
    expect(has(facing * 8, -7)).toBe(true);
  }
  for (const bad of [{ facing: 1 }, { wing: 26 }, { run: 20 }, { width: NaN }, { x: 9 }])
    expect((await resolve({ ...base, params: { ...params, ...bad } })).issue).toBeDefined();
  expect((await resolve({ ...base, params, context: { era: "medieval" } })).issue).toBeDefined();
});

it("keeps front paths intact at each tier and rejects mismatched rear / end releases", async () => {
  const resolve = createResolver(routeProviders, { domain: "exterior" });
  const base = { ...request, classId: "public-paving", providerId: "base.public-paving" };
  const params = { width: 30, depth: 32.5, rise: 0.23, layout: "slab-court", garden: 5.4,
    axes: 6.5, apron: 4.5 };
  for (const lod of [0, 1, 2] as const) {
    const original = await resolve({ ...base, lod, params });
    const fit = await resolve({ ...base, lod, params: { ...params, span: 27.9, rear: 6.1 } });
    if (original.issue || fit.issue) throw Error("Missing native panel court");
    const { has } = measure(fit.asset.meshes);
    expect(has(0, -15)).toBe(false);
    expect(has(14.5, 0)).toBe(false);
    expect(has(-13.9, -10.1)).toBe(true);
    for (const [i, mesh] of fit.asset.meshes.entries()) {
      if (mesh.part === "pad0") continue;
      expect(mesh.positions).toEqual(original.asset.meshes[i]?.positions);
      expect(mesh.indices).toEqual(original.asset.meshes[i]?.indices);
    }
  }
  for (const bad of [{ span: 20 }, { rear: 6 }, { span: 8, rear: 4 },
    { span: 24, rear: -0.1 }, { span: 33, rear: 6 }, { span: 22, rear: 24 }])
    expect((await resolve({ ...base, params: { ...params, ...bad } })).issue).toBeDefined();
});

it("retains real panel support and grows shrubs only on reclaimed rear soil", async () => {
  const map = russiaWorldExamples.find((e) => e.map.seed === 176)?.map;
  if (!map) throw Error("Missing panel estate map");
  const result = await openVectorGeneration(map).page({ page: { x: -1, z: -1 }, lod: 1 });
  expect(result.issues).toEqual([]);
  let released = 0, blades = 0, feet = 0;
  for (const pad of result.instances) {
    const p = pad.params;
    if (p?.layout !== "slab-court" || typeof p.rear !== "number") continue;
    const id = pad.id.slice(0, -":paving".length);
    const block = result.instances.find((i) => i.id === id);
    if (!block) throw Error("Do not estimate unsupported seats from remote addresses");
    const shift = relative(pad.at, pad.yaw, block.at), top = measure(pad.meshes);
    expect(["russia.khrushchyovka", "russia.brezhnevka"]).toContain(block.providerId);
    released += Number(p.width) * Number(p.depth) - top.area;
    for (const { indices, positions } of block.meshes) {
      for (const i of indices) {
        if (Math.abs(Number(positions[3 * i + 1]) + block.at.y - pad.at.y - 0.23) > 0.0001) continue;
        if (!top.has(shift.x + Number(positions[3 * i]), shift.z + Number(positions[3 * i + 2])))
          throw Error("Unseated native panel base");
        feet++;
      }
    }
    const growth = result.instances.find((i) => i.id === id + ":foundation-garden");
    if (!growth) continue;
    expect(growth.at).toEqual(pad.at);
    expect(growth.contact).toBeUndefined();
    const edge = -Number(p.depth) / 2;
    for (const { positions } of growth.meshes)
      for (let i = 0; i < positions.length; i += 3) {
        const x = Number(positions[i]), z = Number(positions[i + 2]);
        if (top.has(x, z) || z < edge || z > edge + p.rear)
          throw Error("Shrub in a raised court or outside its signed lot");
        blades++;
      }
  }
  expect(released).toBeGreaterThan(10);
  expect(blades).toBeGreaterThan(0);
  expect(feet).toBeGreaterThan(0);
}, 30_000);
