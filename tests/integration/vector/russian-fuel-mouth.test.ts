import { LIMITS, openVectorGeneration, type Instance, type Page, type VectorMap } from "@scenurgy/generation-pack";
import { expect, it } from "vitest";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { fuelContact } from "../../../apps/client/games/drive/fuel-contact";
import { offset, relative } from "../../../asset-packs/generation/urban/metric";

const urban = russiaWorldExamples.find(ex => ex.map.seed === 176);
if (!urban) throw Error("Missing signed panel estate");
const town = urban.map;
const owner = { x: -1, z: 1 };
const host = JSON.stringify(["streets", "~auto:0:0:region", "parcel", -1, 2, "e", 1]);
const street = JSON.stringify(["streets", JSON.stringify(["streets", "~auto:0:0:region", "edge", 0, 2, "north"]),
  "-6956760:196806177", "-9556418:265354263"]);
const protectedOwners = [
  { x: 1, z: 1, bytes: 9412906, id: JSON.stringify(["streets", "~auto:0:0:region", "parcel", 1, 1, "e", 0]) },
  { x: 0, z: 0, bytes: 7447854, id: JSON.stringify(["streets", "~auto:0:0:region", "parcel", 0, 0, "s", 1]) },
] as const;

async function load(world: ReturnType<typeof openVectorGeneration>, page: Page, lod: 0 | 1 | 2) {
  const result = await world.page({ page, lod });
  expect(result.issues).toEqual([]);
  const stamp = { page, lod, epoch: 1, revision: 1 };
  const bytes = packetBytes(readPacket({ stamp, result, elapsedMs: 0 }, stamp));
  expect(bytes).toBeLessThanOrEqual(LIMITS.pageBytes);
  expect(new Set(result.instances.map(s => s.id)).size).toBe(result.instances.length);
  return { rows: result.instances, bytes };
}
function routeLand(road: Instance, table: Instance) {
  const grid = new SurfaceGrid({ min: { x: -128, z: 0 }, max: { x: 256, z: 384 } });
  for (const item of [road, table]) for (const mesh of item.meshes) Array.from(grid.add(item, mesh));
  return grid;
}
function area(i: Instance) {
  let sum = 0;
  for (const m of i.meshes) for (let j = 0; j < m.indices.length; j += 3) {
    const a = Number(m.indices[j])*3, b = Number(m.indices[j+1])*3, c = Number(m.indices[j+2])*3;
    const diff = (x: number, y: number) => Number(m.positions[x])-Number(m.positions[y]);
    const top = Number(m.positions[b+1]);
    if (Math.abs(top-0.23) < 0.0001)
      sum += Math.max(0, diff(b+2,a+2) * diff(c,a) - diff(b,a) * diff(c+2,a+2)) * 0.5;
  }
  return sum;
}

it("installs the ordinary road mouth at all three native tiers and its complete native segment inventory", async () => {
  const world = openVectorGeneration(town);
  const survey: unknown[] = [];
  for (const lod of [1,0,2] as const) {
    const { rows, bytes } = await load(world, owner, lod);
    const fuel = rows.filter(i => i.classId === "filling-station");
    const tables = rows.filter(i => i.params?.layout === "fuel-crossing");
    console.log("FuelFit", lod, "site-list", fuel.map(i=>i.id), "tables", tables.map(i=>i.id), bytes);
    expect(fuel).toHaveLength(1);
    expect(tables).toHaveLength(1);
    const site = fuel[0], table = tables[0], road = rows.find(i => i.id === street);
    if (!site || !table?.params || !road) throw Error("Missing real owner/road/table");
    expect(site.id).toBe(host);
    expect(table.id).toBe(host + ":paving");
    expect(road.classId).toBe("road");
    expect(site.at.x).toBeCloseTo(-34.233, 2);
    expect(site.at.z).toBeCloseTo(248.442, 2);
    expect(site.at.y).toBeCloseTo(5.125, 5);
    expect(site.params?.islands).toBe(3);
    expect(table.params.aisle).toBe(3);
    expect(table.params.depth).toBe(2.3);
    expect(table.params.width).toBe(33);
    expect(area(table)).toBeCloseTo(33 * 2.3, 4);
    const ground = routeLand(road, table);
    const worldPoint = (x: number, z: number) => offset(table.at, table.yaw, x, z);
    const contact = (x: number, z: number) => {
      const point = worldPoint(x, z);
      return ground.sample(point.x, point.z);
    };
    for (let x = -16.49; x < 16.5; x += 0.37) for (const along of [-1.149, 0, 1.149]) {
      expect(contact(x, along)?.kind).toBe("walk");
      expect(contact(x, along)?.y).toBeCloseTo(5.23, 4);
    }
    for (const x of [1.19, 3, 4.81]) for (let z = 0; z < 6; z += 0.03125) {
      const grade = Math.min(1, Math.max(0, (z - 1.15) / 1.85));
      expect(contact(x, z)?.y).toBeCloseTo(5.23 - 0.15 * grade, 4);
      if (z > 3.05) expect(contact(x, z)?.kind).toBe("road");
    }
    // Full-profile pedestrian kerbs outside the splayed opening. Moving
    // the road or cutting a far longer road-side ditch fails this check.
    for (const x of [-1, 7]) {
      expect(contact(x, 1.2)?.y).toBeCloseTo(5.23, 4);
      expect(contact(x, 2.95)?.y).toBeCloseTo(5.23, 4);
      expect(contact(x, 3.04)?.y).toBeCloseTo(5.08, 4);
    }
    const start = worldPoint(3, 1.15);
    expect(relative(road.at, road.yaw, start).x).toBeCloseTo(-5.3, 4);
    const ramp: {x: number; z: number; y: number}[] = [];
    for (const m of road.meshes) for (const s of m.surfaces ?? []) if(s.part.includes("drive-ramp")) {
      for (let i = s.firstIndex; i < s.firstIndex + s.indexCount; i++) {
        const k = Number(m.indices[i]) * 3;
        const w = offset(road.at, road.yaw, Number(m.positions[k]), Number(m.positions[k+2]));
        const q = relative(start, table.yaw, w);
        if (Math.abs(q.z) < 2.2 && Math.abs(q.x) < 2)
          ramp.push({...q,y: road.at.y + Number(m.positions[k+1])});
      }
    }
    for (const side of [-1, 1]) {
      const edge = ramp.filter(p => Math.abs(p.x - side * 1.9) < 0.0001);
      expect(edge.some(p=>Math.abs(p.z) < 0.0001&&Math.abs(p.y-5.23)<0.0001)).toBe(true);
      expect(edge.some(p=>Math.abs(p.z-1.85) < 0.0001&&Math.abs(p.y-5.08)<0.0001)).toBe(true);
    }
    // Check the physical envelope next to the sampled 3.8 m crossing.
    // The further chassis sweep and unknown-provider fallback are distinct.
    const contactPlan = fuelContact(site);
    if (!contactPlan) throw Error("Missing reviewed contact inventory");
    expect(contactPlan.boxes).toHaveLength(15);
    const obstacles = contactPlan.boxes.filter(b =>
      b.min[1] < 1.87 && b.max[1] > 0.12 && b.min[2] < 10.7 && b.max[2] > -2.7);
    expect(obstacles.some(b => b.key.includes("column"))).toBe(true);
    for (const b of obstacles)
      expect(b.min[0] >= 3.98 || b.max[0] <= 2.02).toBe(true);
    const measured = [site.id,site.at,site.yaw,table.at,table.yaw,table.params];
    if (survey.length) expect(measured).toEqual(survey[0]);
    survey.push(measured);
    console.log("FuelFit", lod, {bytes, mouth:3.8, walk:1.85, table:2.3, area:area(table)});
  }
}, 26000);

it("does not reroute the two unserved stations or fabricate stock in a context override", async () => {
  const world = openVectorGeneration(town);
  for (const {x,z,id,bytes} of protectedOwners) {
    const p = await load(world, {x,z}, 1);
    expect(p.bytes).toBe(bytes);
    expect(p.rows.filter(s=>s.classId==="filling-station").map(s=>s.id)).toEqual([id]);
    expect(p.rows.some(s=>s.params?.layout==="fuel-crossing")).toBe(false);
  }
  const marker = { id:"independent", at:{x:-34.233,z:248.442}, kind:"point",role:"object",
    yaw:0.6,need:{classId:"filling-station",params:{islands:1,kiosk:false,paired:false}} } as const;
  for (const region of ["russia","american"] as const) {
    // Use the already surveyed compact flat footprint of the ordinary
    // station, not an arbitrary rural coordinate across a contour.
    const pin = { ...marker, need: { ...marker.need, context: { region } } };
    const map: VectorMap = { ...town, features: [...town.features, pin] };
    const page = await load(openVectorGeneration(map), owner, 1);
    const key = "pin:" + marker.id;
    expect(page.rows.some(i=>i.id.startsWith(key+":")&&i.params?.layout==="fuel-crossing")).toBe(false);
    const pinned = page.rows.filter(i=>i.id===key&&i.source===marker.id);
    expect(pinned).toHaveLength(1);
    const station = pinned[0];
    expect(station?.classId).toBe("filling-station");
    expect(station?.at.x).toBeCloseTo(marker.at.x, 4);
    expect(station?.at.z).toBeCloseTo(marker.at.z, 4);
    expect(station?.context?.region).toBe(region);
    expect(station?.yaw).toBeCloseTo(0.6);
    console.log("FuelFit", region, key, station?.at);
    expect(station?.params?.islands).toBe(1);
    expect(station?.params?.kiosk).toBe(false);
  }
}, 18000);
