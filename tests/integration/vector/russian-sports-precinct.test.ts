import { expect, it } from "vitest";
import {
  LIMITS, openVectorGeneration, owner,
  type Instance, type ProjectedMesh, type VectorMap, type XZ,
} from "@scenurgy/generation-pack";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import { offset, relative } from "../../../asset-packs/generation/urban/metric";
import { stadiumObligations } from "../../../asset-packs/generation/urban/venue-siting";

const scenarios = [
  { title: "District sports square", mouth: 12, depth: 12, area: 96 },
  { title: "Metropolitan sports esplanade", mouth: 16, depth: 16, area: 160 },
] as const;
type XYZ = Readonly<XZ & { y: number }>;
type Face = readonly [XYZ, XYZ, XYZ];

/** @param title - Editable example suffix, never a production site selector.
 * @returns The same reviewed vector drawing the editor offers. */
function drawing(title: string): VectorMap {
  const item = russiaWorldExamples.find(e => e.name.endsWith(title));
  if (!item) throw new Error("Missing editable sports example: " + title);
  return item.map;
}

/** @param map - Candidate raw author input.
 * @returns Geometry-independent proposals; native eligibility is proven separately. */
function proposals(map: VectorMap) {
  const { prepared, issues } = prepareMap(map);
  expect(issues).toEqual([]);
  if (!prepared) throw new Error("Invalid proof input");
  return stadiumObligations(prepared);
}

/** @param asset - Native instance in its own signed owner.
 * @param frame - Fitted common gate-to-road coordinates.
 * @param include - Walking faces only, not curb walls, grass or building roofs.
 * @returns Real exterior upward triangles in that common local frame. */
function triangles(asset: Instance, frame: Instance,
  include: (part: string, mesh: ProjectedMesh) => boolean): Face[] {
  return asset.meshes.flatMap(mesh => (mesh.surfaces ?? []).flatMap(slot => {
    if (!include(slot.part, mesh)) return [];
    function point(at: number): XYZ {
      const i = Number(mesh.indices[at]) * 3;
      const world = offset(asset.at, asset.yaw, Number(mesh.positions[i]), Number(mesh.positions[i + 2]));
      return { ...relative(frame.at,frame.yaw,world), y:asset.at.y+Number(mesh.positions[i+1]) };
    }
    const result: Face[]=[];
    for (let i=slot.firstIndex;i<slot.firstIndex+slot.indexCount;i+=3) {
      const a=point(i),b=point(i+1),c=point(i+2);
      if ((b.z-a.z)*(c.x-a.x)-(b.x-a.x)*(c.z-a.z)>1e-8) result.push([a,b,c]);
    }
    return result;
  }));
}

/** @param faces - Native plate triangles, ignoring interior and vertical faces.
 * @param p - XZ witness on a proposed public route.
 * @returns Independent barycentric height oracle, with boundary contact allowed. */
function height(faces: readonly Face[], p: XZ): number | undefined {
  for (const [a,b,c] of faces) {
    const bx=b.x-a.x,bz=b.z-a.z,cx=c.x-a.x,cz=c.z-a.z;
    const det=bx*cz-bz*cx;
    const x=p.x-a.x,z=p.z-a.z;
    const u=(x*cz-z*cx)/det,v=(bx*z-bz*x)/det;
    if (u>=-1e-6&&v>=-1e-6&&u+v<=1.000001) return a.y+u*(b.y-a.y)+v*(c.y-a.y);
  }
  return undefined;
}

/** @param faces - Native surface triangles, projected in approach-local coordinates.
 * @param x - Absolute local station across the lip in metres.
 * @param z - Nominal centre of the seam search band.
 * @param high - Whether the connecting inside is on the lower-Z side.
 * @returns The true traced lip XZ and Y, not the recipe's nominal setbacks. */
function lip(faces: readonly Face[], x: number, z: number, high: boolean): XYZ | undefined {
  const edges: XYZ[]=[];
  for(const [a,b,c] of faces){
    const cuts=[...[[a,b],[b,c],[c,a]] as const].flatMap(([v,w])=>{
      if(Math.abs(x-v.x)<1e-8) return [v];
      if((x-v.x)*(x-w.x)>=0) return [];
      const t=(x-v.x)/(w.x-v.x);
      return [{x,z:v.z+t*(w.z-v.z),y:v.y+t*(w.y-v.y)}];
    });
    if(cuts.length<2)continue;
    cuts.sort((p,q)=>p.z-q.z);
    const chosen=high?cuts.at(-1):cuts[0];
    if(chosen&&Math.abs(chosen.z-z)<0.20)edges.push(chosen);
  }
  edges.sort((a,b)=>high?b.z-a.z:a.z-b.z);
  return edges[0];
}

it.each(scenarios)("follows two true pedestrian courses at $title", async ({title,mouth,depth,area})=>{
  const map=drawing(title);
  const nomination=proposals(map).find(p=>p.approach?.precinct);
  if (!nomination?.points[0] || !nomination.approach?.stadiumStreet)
    throw new Error("Expected one collector-side civic precinct");
  const apron=nomination.approach, street=nomination.approach.stadiumStreet;
  const centre=offset(apron.at,apron.yaw,0,(apron.depth+street.width)/2);
  const city=openVectorGeneration(map), venuePage=owner(nomination.points[0]), roadPage=owner(centre);
  const emitted = new Map<string, Instance>();
  const loaded = new Set<string>();
  async function load(page: XZ) {
    const key=JSON.stringify(page);
    if(loaded.has(key)) return [];
    loaded.add(key);
    const result=await city.page({page,lod:1});
    expect(result.issues).toEqual([]);
    const stamp={page,lod:1 as const,epoch:1,revision:1};
    const bytes=packetBytes(readPacket({result,stamp,elapsedMs:0},stamp));
    expect(bytes).toBeLessThanOrEqual(LIMITS.pageBytes);
    for(const asset of result.instances) {
      expect(emitted.has(asset.id)).toBe(false);
      emitted.set(asset.id,asset);
    }
    return result.dependencies;
  }
  const peers=await load(roadPage);
  await load(venuePage);
  expect(roadPage).not.toEqual(venuePage);
  expect(peers).toContainEqual(venuePage);
  const venue=emitted.get(nomination.id), paving=emitted.get(nomination.id+":service");
  if(!venue||!paving)throw new Error("Expected one supported venue and one sole plaza");
  expect(paving.params).toMatchObject({width:4,depth,publicMouth:mouth,fittedVenue:true});
  const receivers=()=>[...emitted.values()].filter(i=>i.classId==="road"&&i.source===street.id)
    .flatMap(i=>triangles(i,paving,(part,m)=>m.material==="routes:walk"||
       m.material==="routes:kerb"&&part.endsWith(".street-lip")));
  let path=receivers();
  if(height(path,{x:0,z:depth/2+0.07})===undefined) {
    for(const dep of peers) {
      if(Math.abs(dep.x-roadPage.x)>1||Math.abs(dep.z-roadPage.z)>1) continue;
      await load(dep); path=receivers();
      if(height(path,{x:0,z:depth/2+0.07})!==undefined) break;
    }
  }
  const court=triangles(paving,paving,part=>part==="venue-entry.walk");
  const gate=triangles(venue,paving,part=>part.startsWith("access.walk."));
  const footprint=court.reduce((sum,[a,b,c])=>sum+((b.z-a.z)*(c.x-a.x)-(b.x-a.x)*(c.z-a.z))/2,0);
  // Either independently measured lip can differ from its nominal datum by
  // at most 12 cm. The two widths give an upper bound on the swept difference.
  expect(Math.abs(footprint-area)).toBeLessThan(0.12*(mouth+4));
  expect(court.length).toBeGreaterThanOrEqual(4);
  // Capture real section endpoints on each side of both joins. None of the
  // five stations can hide a visual overlap or a gap behind a height sample.
  for(const t of [-0.8,-0.4,0,0.4,0.8]){
    const gateEdge=lip(gate,t*2,-depth/2,true);
    const plateGate=lip(court,t*2,-depth/2,false);
    const streetEdge=lip(path,t*mouth/2,depth/2,false);
    const plateStreet=lip(court,t*mouth/2,depth/2,true);
    if(!gateEdge||!plateGate||!streetEdge||!plateStreet)throw new Error("Missing physical lip at "+t);
    for(const [receiving,plate] of [[gateEdge,plateGate],[streetEdge,plateStreet]] as const){
      expect(Math.abs(receiving.z-plate.z)).toBeLessThan(0.002);
      expect(Math.abs(receiving.y-plate.y)).toBeLessThan(0.002);
    }
    const traffic=[...emitted.values()].filter(i=>i.classId==="road"&&i.source===street.id)
      .flatMap(i=>triangles(i,paving,(_part,m)=>m.material==="routes:road"));
    expect(traffic.length).toBeGreaterThan(0);
    expect(height(traffic,{x:t*mouth/2,z:depth/2+street.width/2})).toBeDefined();
    expect(height(court,{x:t*mouth/2,z:depth/2+street.width/2})).toBeUndefined();
  }
  // Two independently walkable approaches fan out to opposite sides of the
  // public footway. The width is geometric, not just the edited parameter.
  for(const side of [-1,1]){
    let before=height(gate,{x:side*1.6,z:-depth/2-0.09});
    expect(before).toBeDefined();
    for(let i=0;i<=40;i++){
      const t=0.005+0.99*i/40, x=side*0.8*(2+(mouth/2-2)*t);
      const here=height(court,{x,z:-depth/2+depth*t});
      if(here===undefined||before===undefined)throw new Error("Public walk has a hole at "+JSON.stringify({x,t}));
      expect(Math.abs(here-before)).toBeLessThan(0.026);
      before=here;
    }
    const bank=height(path,{x:side*0.8*mouth/2,z:depth/2+0.12});
    expect(bank).toBeDefined();
    expect(Math.abs(Number(bank)-Number(before))).toBeLessThan(0.028);
    expect(height(court,{x:side*(mouth/2+0.12),z:depth/2-0.1})).toBeUndefined();
  }
  expect([...emitted.values()].some(i=>i.source===street.id&&i.classId==="road"&&i.params?.width===street.width)).toBe(true);
});

it("does not reserve a sports plaza in a small, American, or explicitly pinned settlement",()=>{
  const base=drawing(scenarios[0].title);
  const small=base.features.map(f=>f.kind==="area"?{...f,points:f.points.map(p=>({x:p.x*0.49,z:p.z*0.49}))}:f);
  expect(proposals({...base,features:small})).toEqual([]);
  const american=proposals({...base,context:{...base.context,region:"american"}});
  expect(american.some(p=>p.approach?.precinct)).toBe(false);
  expect(american.some(p=>p.need.classId==="stadium")).toBe(true);
  const pin={id:"Director-arena",kind:"point",role:"object",at:{x:166,z:-91},
    need:{classId:"stadium",providerId:"buildings.stadium"}} as const;
  expect(proposals({...base,features:[...base.features,pin]})).toEqual([]);
});
