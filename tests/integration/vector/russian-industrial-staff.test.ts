import { createResolver, openVectorGeneration, pageBounds,
  type Instance, type Resolve, type VectorMap } from "@scenurgy/generation-pack";
import { buildUrban, routeProviders } from "@scenurgy/generation-pack/urban";
import { caveReservations, surfaceFor } from "@scenurgy/generation-pack/terrain";
import { decodeIndustrial } from "@scenurgy/buildings-pack/industrial/parameters";
import { expect, it } from "vitest";
import { readPacket, streetFrontFits } from "../../../apps/client/generation/packet";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
// eslint-disable-next-line no-restricted-imports -- audit the actual admitted world plane and metres.
import { corners, offset } from "../../../asset-packs/generation/urban/metric";
// eslint-disable-next-line no-restricted-imports -- isolate one failing native supplier without replacing the map planner.
import { prepareMap } from "../../../asset-packs/generation/core/prepare";

const sites = [
  { seed: 162, page: { x: 0, z: -2 }, at: { x: 51.65577796721267, z: -212.54983661495206 },
    yaw: .25921583380322566, industrial: true, mostGates: 1, call: "workshop" },
  { seed: 194, page: { x: -1, z: -1 }, at: { x: -36.72584459426331, z: -52.51009276065837 },
    yaw: .2463900898400198, industrial: false, mostGates: 2, call: "maintenance" },
  { seed: 162, page: { x: 0, z: -2 }, at: { x: 51.65577796721267, z: -212.54983661495206 },
    yaw: .25921583380322566, industrial: false, mostGates: 2, call: "maintenance", reflected: true },
] as const;
type Site = (typeof sites)[number];
const crop = ({ at }: Site) => ({
  min: { x: at.x - 35, z: at.z - 35 }, max: { x: at.x + 35, z: at.z + 35 },
});
/** @param site - One deliberately drawn industrial or municipal frontage.
 * @returns A genuine native road/planning scenario with no placed stock. */
function drawing(site: Site): VectorMap {
  return { version: 1, mode: "exterior", seed: site.seed,
    context: { era: "modern", region: "russia", density: .71, cost: .42, urbanDetail: .85, warmth: .46 },
    features: [{ id: site.industrial ? "Painted-Workshop-Belt" : "Municipal-lease",
      kind: "area", role: "context", priority: 9, points: corners(site.at, site.yaw, 50, 52),
      context: { industry: 0, landUse: site.industrial ? "industrial" : "service" } }],
  };
}

/** @param stock - The actual native provider output.
 * @param suffix - Match named real triangle ranges, not requested dimensions.
 * @returns Coordinates in the stock's local physical chart. */
function physical(stock: Instance, suffix: string) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const mesh of stock.meshes) for (const range of mesh.surfaces?.length ? mesh.surfaces : [
    { part: mesh.part, firstIndex: 0, indexCount: mesh.indices.length },
  ]) {
    if (!range.part.endsWith(suffix)) continue;
    for (let k = range.firstIndex; k < range.firstIndex + range.indexCount; k++) {
      const vertex = Number(mesh.indices[k]) * 3;
      for (const axis of [0, 1, 2] as const) {
        const x = Number(mesh.positions[vertex + axis]);
        min[axis] = Math.min(min[axis] ?? Infinity, x);
        max[axis] = Math.max(max[axis] ?? -Infinity, x);
      }
    }
  }
  if (!min.every(Number.isFinite) || !max.every(Number.isFinite)) throw Error("Missing " + suffix);
  return { min, max };
}

/** @param items - Actual native world instances and public street stock.
 * @param site - Owning native signed page.
 * @returns The original yard slab and runtime face sampler. */
function witness(items: readonly Instance[], site: Site) {
  const apron = items.find(i => i.id.includes(site.industrial ? ":workyard:" : ":fleet-service:") &&
    i.id.endsWith(":approach"));
  const hall = items.find(i => i.id.endsWith(site.industrial ? ":workyard:workshop" : ":fleet-service:maintenance"));
  if (!hall || !apron) throw Error("Missing industrial pair " + site.seed);
  const grid = new SurfaceGrid(pageBounds(site.page));
  for (const i of items) if (i === apron || i.classId === "road" || i.classId === "junction")
    for (const m of i.meshes) for (const _ of grid.add(i,m)) { /* bounded native scan */ }
  const itemsAbove = new Set(hall.meshes.flatMap(m => (m.surfaces ?? []).map(s => s.part)));
  const gates = [...itemsAbove].filter(n => n.endsWith(".entry.jambA") && !n.includes(".staff."));
  return { hall, apron, grid, gates };
}

for (const site of sites) it("retains vehicle contact and a connected outer staff door in "+site.seed+" "+site.call, async () => {
  const app = openVectorGeneration(drawing(site));
  for (const lod of ("reflected" in site ? [1] as const : [0,1,2] as const)) {
    const stamp = { page: site.page, lod, epoch: 1, revision: 1 };
    const wrap = (result: Awaited<ReturnType<typeof app.page>>) => ({ result, stamp, elapsedMs: 0 });
    const native = readPacket(wrap(await app.page({
      ...stamp, crop: crop(site), admitStreetFront: (a,b) => streetFrontFits(wrap(a),wrap(b)),
    })),stamp).result;
    expect(native.issues).toEqual([]);
    const { hall, apron, grid, gates } = witness(native.instances,site);
    expect(gates).toHaveLength(site.mostGates);
    const x = Number(apron.params?.staffX), from = Number(apron.params?.staffStart),
      end = Number(apron.params?.depth) / 2;
    expect(Math.sign(x)).toBe("reflected" in site ? -1 : 1);
    expect(hall.params?.staffEntry).toBe(x < 0 ? "left" : "right");
    expect(hall.at.y).toBeCloseTo(apron.at.y + .23, 6);
    const l = physical(hall,".staff.entry.jambA"), r = physical(hall,".staff.entry.jambB");
    expect(Number(r.min[0]) - Number(l.max[0])).toBeCloseTo(1.61, 3);
    expect(Number(l.max[1])).toBeCloseTo(2.4, 3);
    const width = physical(apron,"staff-walk");
    expect(Number(width.max[0])-Number(width.min[0])).toBeCloseTo(1.72, 3);
    expect(Number(width.min[2])).toBeCloseTo(from, 4);
    expect(Number(width.max[2])).toBeCloseTo(end, 4);
    // Contact from the exact shaped sill through the former physical gap and
    // then across the retained public sidewalk seam, away from the driveway.
    for (const dx of [-.7,0,.7]) for (let d = 0; d <= 64; d++) {
      const z = d === 1 ? from + .005 : from + (end + .12 - from) * d / 64;
      const p = offset(apron.at,apron.yaw,x+dx,z);
      const face = grid.sample(p.x,p.z,5.35);
      // SurfaceGrid intentionally gives a road and walk at identical height
      // to the road. Only the shared threshold line may get that tie.
      if (!d) expect(["walk","road"]).toContain(face?.kind);
      else expect(face?.kind).toBe("walk");
      expect(face?.y).toBeCloseTo(hall.at.y, 5);
    }
    for (const gate of gates) {
      const left = physical(hall,gate);
      const right = physical(hall,gate.slice(0,-1)+"B");
      const gx = (Number(left.max[0])+Number(right.min[0]))/2;
      const gz = Math.max(Number(left.max[2]),Number(right.max[2]));
      expect(Number(right.min[0])-Number(left.max[0])).toBeCloseTo(3.81,3);
      for (const wheel of [-.85,0,.85]) for (const z of [.02,.48,1.95,4]) {
        const spot = offset(hall.at,hall.yaw,gx+wheel,gz+z);
        const tyre = grid.sample(spot.x,spot.z,5.35);
        expect(tyre?.kind).toBe("road");
        expect(tyre?.y).toBeCloseTo(hall.at.y,5);
      }
    }
  }
},45_000);

it("falls back to the complete original hall and slab if the optional staff surface cannot be resolved", async () => {
  const site = sites[0], map = drawing(site);
  const { prepared } = prepareMap(map);
  if (!prepared) throw Error("Invalid survey");
  const local = prepared.forPage(site.page), surface = surfaceFor(local);
  const native = createResolver(routeProviders);
  let refused = 0;
  const resolve: Resolve = async (request) => {
    if (request.params?.staffX === undefined) return native(request);
    refused++;
    return { issue: { code: "unsupported", source: request.id, message: "Optional route intentionally refused." } };
  };
  const result = await buildUrban({
    map: local, page: site.page, bounds: pageBounds(site.page), crop: crop(site), lod: 1,
    contextAt: prepared.contextAt, resolve, reservations: caveReservations(local,surface),
    ...(prepared.landUseCovers && { landUseCovers: prepared.landUseCovers }),
    ...(prepared.landUseOverlap && { landUseOverlap: prepared.landUseOverlap }),
  }, surface);
  expect(refused).toBe(1);
  expect(result.issues).toEqual([]);
  const { hall, apron, gates } = witness(result.instances,site);
  expect(gates).toHaveLength(1);
  expect(hall.params?.staffEntry).toBeUndefined();
  expect(apron.params?.staffX).toBeUndefined();
  expect(apron.meshes.some(m=>m.part==="staff-walk")).toBe(false);
  expect(result.instances.some(i => i.classId==="road" &&
    i.meshes.some(m => m.surfaces?.some(s => s.part.includes("drive-ramp"))))).toBe(true);
},30_000);

it("keeps prior saved params unchanged and refuses a fake staff portal on a nonstraight shell", () => {
  const { staffEntry, ...legacy } = decodeIndustrial({staffEntry:"none"});
  expect(staffEntry).toBe("none");
  expect(legacy).toEqual(decodeIndustrial({}));
  expect(decodeIndustrial({})).not.toHaveProperty("staffEntry");
  expect(() => decodeIndustrial({staffEntry:"left",profile:"chamfer"})).toThrow();
  expect(() => decodeIndustrial({staffEntry:"right",gates:0})).toThrow();
});
