import { expect, it } from "vitest";
import { openVectorGeneration, owner, type Instance, type Page, type VectorMap, type XZ } from "@scenurgy/generation-pack";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { offset } from "../../../asset-packs/generation/urban/metric";
import { boulevardFootLayout, footCourses, type FootCurve } from "../../../asset-packs/generation/urban/boulevard-foot/paving";

const left = { x: 0, z: 0 }, right = { x: 1, z: 0 };
const sample = russiaWorldExamples.find(e => e.name.endsWith("River town"));
if (!sample) throw new Error("Expected editable River town world");
const original = sample.map;

async function pages(map: VectorMap, order: readonly Page[], lod: 0 | 1 | 2) {
  const world = openVectorGeneration(map);
  const packets = [];
  for (const page of order) {
    const packet = await world.page({page,lod});
    expect(packet.issues).toEqual([]);
    packets.push(packet);
  }
  const rows = packets.flatMap(p => p.instances);
  expect(new Set(rows.map(i=>i.id)).size).toBe(rows.length);
  return { packets, rows };
}

/** @param i - Resolved foot connector with indexed, not sketched, support.
 * @returns World-space witness points on both native host mouths. */
function strip(i: Instance) {
  const recipe=i.params;
  if (!recipe) throw new Error("Missing admitted connector");
  const p=(key:string):XZ=>({x:Number(recipe[key+"x"]),z:Number(recipe[key+"z"])});
  const curve: FootCurve=[p("a"),p("b"),p("c"),p("d")], stations=footCourses(curve);
  expect(stations.length).toBeGreaterThan(40);
  const first=stations[0],last=stations.at(-1);
  if (!first || !last) throw new Error("Degenerate link");
  return { stations, first, last };
}

function contactBounds(a: XZ) {
  const x = Math.floor(a.x/8)*8-32, z=Math.floor(a.z/8)*8-32;
  return {min:{x,z},max:{x:x+72,z:z+72}};
}

/** @param rows - All native owners of this cross-page connection.
 * @param link - Exact resolved Pedestrian-only actor from the real worker.
 * @returns Source actor IDs after checking both old surfaces and the new path. */
function verify(rows: readonly Instance[], link: Instance) {
  const { stations,first,last }=strip(link);
  const ids: unknown = JSON.parse(link.id);
  if (!Array.isArray(ids) || typeof ids[3] !== "string" || typeof ids[5] !== "string")
    throw new Error("Expected stable physical address");
  const a=rows.find(i=>i.id===ids[3]), b=rows.find(i=>i.id===ids[5]+":width");
  if (!a || !b) throw new Error("Expected both actual receiving stocks");
  expect([a.classId,b.classId,link.classId]).toEqual(["road","public-paving","public-paving"]);
  const bounds=contactBounds(link.at), visible=new SurfaceGrid(bounds), original=new SurfaceGrid(bounds);
  for (const i of [a,b]) for (const m of i.meshes) {
    if (i!==b || m.material==="paving") {
      Array.from(original.add(i,m));
      Array.from(visible.add(i,m));
    }
  }
  for (const m of link.meshes) {
    expect(m.material).toBe("paving");
    Array.from(visible.add(link,m));
  }
  expect(original.lanes).toEqual(visible.lanes);
  const hit=(grid: SurfaceGrid,p:XZ) => {
    const w=offset(link.at,link.yaw,p.x,p.z);
    return grid.sample(w.x,w.z,link.at.y+.23);
  };
  for (const q of [first,last]) for (const width of [-.66,0,.66]) {
    const v={x:q.at.x+q.side.x*width,z:q.at.z+q.side.z*width};
    // These are sampled on the original surfaces with the connector removed.
    expect(hit(original,v)?.kind).toBe("walk");
    expect(hit(original,v)?.y).toBeCloseTo(link.at.y+.23,3);
  }
  for (const q of stations) for (const width of [-.66,-.33,0,.33,.66]) {
    const v={x:q.at.x+q.side.x*width,z:q.at.z+q.side.z*width};
    const got = hit(visible,v);
    expect(got?.kind).toBe("walk");
    expect(got?.y).toBeCloseTo(link.at.y+.23,3);
  }
  return [a,b] as const;
}

it("preserves the street and connects both real indexed walks in either page and LOD order", async () => {
  const seen: string[] = [];
  for (const lod of [1,0,2] as const) {
    const { rows,packets } = await pages(original,lod===0?[right,left]:[left,right],lod);
    const found = rows.filter(r=>r.params?.layout===boulevardFootLayout);
    const link = found.find(i => typeof i.id === "string" && owner(i.at).x === 1 &&
      i.at.z > 20 && i.at.z < 43 && i.at.x > 128 && i.at.x < 143);
    if (!link) throw new Error("Expected the surveyed open link in editable River town");
    const [street,promenade]=verify(rows,link);
    expect(owner(street.at)).toEqual(right);
    expect(owner(promenade.at)).toEqual(left);
    expect(packets.filter(p=>p.instances.some(i=>i.id===link.id))).toHaveLength(1);
    seen.push(JSON.stringify([link.id,link.at,link.yaw,link.params,street.id,promenade.id]));
  }
  expect(new Set(seen).size).toBe(1);
}, 35000);

it("omits the automatic link across an explicit no-path enclosure without erasing either host", async () => {
  const before=(await pages(original,[left,right],1)).rows;
  const link=before.find(i=>i.params?.layout===boulevardFootLayout&&owner(i.at).x===1&&
      i.at.x < 143 && i.at.z>20 && i.at.z<43);
  if (!link) throw new Error("Expected physically verified linked hosts first");
  const [a,b]=verify(before,link);
  const q=strip(link).stations[30];
  if (!q) throw new Error("Expected occupied midpoint");
  const {x,z}=offset(link.at,link.yaw,q.at.x,q.at.z);
  const restricted: VectorMap={...original,features:[...original.features,{
    id:"authored-quiet-corner",kind:"area",role:"context",context:{parkPaths:0},
    points:[{x:x-3,z:z-3},{x:x+3,z:z-3},{x:x+3,z:z+3},{x:x-3,z:z+3}],
  }]};
  const rows=(await pages(restricted,[left,right],1)).rows;
  for (const host of [a,b]) {
    const still=rows.find(i=>i.id===host.id);
    expect(still?.at).toEqual(host.at);
    expect(still?.meshes).toEqual(host.meshes);
  }
  expect(rows.some(i=>i.id===link.id)).toBe(false);
}, 25000);

it("does not mistake a small quiet settlement for a collector-to-neighbourhood connection", async () => {
  const map:VectorMap={version:1,mode:"exterior",seed:194,features:[],
    context:{region:"russia",era:"modern",density:.24,urbanDetail:.87}};
  const native=await pages(map,[left],1);
  expect(native.rows.some(i=>i.params?.layout===boulevardFootLayout)).toBe(false);
}, 12000);
