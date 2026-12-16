import { openVectorGeneration, LIMITS, pageBounds, type VectorMap } from "@scenurgy/generation-pack";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { bladeRoots, bladeGeometry, groundOwners, MAX_BLADES, TILE } from "../../../apps/client/generation/blade-plan";
import { expect, it } from "vitest";
const loop = (a: number, b: number, c: number, d: number) =>
  [{ x: a, z: b }, { x: c, z: b }, { x: c, z: d }, { x: a, z: d }];

/** A dense residential overlay above a hand-drawn Russian foothill town;
 * no artificial terrain sampler or per-address provider overrides. */
function hillside(seed: number, relief = 1, width = 15): VectorMap {
  return {
    seed, version: 1, mode: "exterior",
    context: { region: "russia", era: "modern", urbanDetail: 0.85, warmth: 0.46,
      cost: 0.39, density: 0.42, urbanRelief: relief },
    features: [
      { id: "Kama", kind: "area", role: "city", points: loop(-322, -317, 337, 345) },
      { id: "Hill-district", kind: "area", role: "context", points: loop(-272, -275, 291, 294),
        context: { density: 0.73, centrality: 0.44 } },
      { id: "North-road", kind: "line", role: "road", width,
        points: [{ x: -317, z: 41 }, { x: 312, z: 41 }] },
    ],
  };
}

const page={x:2,z:1};
const map=hillside(30691,1,18);

// The normal 92 m suburban overrun keeps this page mostly graded.
// With an authored compact edge (9.2 m), the same street leads onto
// the natural hillside. Use the terrain as generated in both cases.
for (const compact of [false, true]) it("grounds every shoot on native urban fringe; compact=" + String(compact), async()=>{
  const gen=openVectorGeneration(compact ? {...map,context:{...map.context,urbanSpread:.08}} : map);
  const ids:string[]=[];
  for (const lod of [1,0,2] as const){
    const result=await gen.page({page,lod});
    expect(result.issues).toEqual([]);
    const stamp={page,lod,epoch:1,revision:1};
    const packet={stamp,result,elapsedMs:0};
    const bytes=packetBytes(readPacket(packet,stamp));
    const instances=result.instances;
    const sites=groundOwners(instances);
    const spots=sites.filter(s=>s.field);
    if(lod===2){
      expect(spots.length).toBe(0);
      continue;
    }
    const cut=instances.map(item=>{
      if(item.params?.shoots===undefined)return item;
      const params={...item.params};
      delete params.shoots;
      return {...item,params};
    });
    const prior=packetBytes(readPacket({...packet,result:{...result,instances:cut}},stamp));
    expect(bytes).toBeLessThan(LIMITS.pageBytes);
    expect(bytes-prior).toBe(spots.length*20);
    const grid=new SurfaceGrid(pageBounds(page));
    for (const occ of instances)if(occ.classId==="terrain")
      for(const mesh of occ.meshes) Array.from(grid.add(occ,mesh));
    let max=0,count=0,feet=0,residual=0,nonflat=0;
    const visits=new Set<string>();
    const signature:string[]=[];
    let shot: {x:number;z:number;y:number;count:number;grade:number} | undefined;
    for(const s of spots){
      const tx=Math.floor(s.owner.at.x/TILE),tz=Math.floor(s.owner.at.z/TILE);
      if(visits.has(tx+":"+tz))continue;
      visits.add(tx+":"+tz);
      const roots=bladeRoots(sites,instances,map.seed,tx,tz);
      expect(roots.length*6).toBeLessThanOrEqual(MAX_BLADES);
      const g=bladeGeometry(roots,tx,tz);
      for(const [j,r] of roots.entries()){
        if(r.gx===undefined || r.gz===undefined)continue;
        const anchor=spots.find(a=>a.owner.id===r.owner);
        if(!anchor || anchor.owner.params?.brush || Math.hypot(anchor.owner.at.x-r.x,anchor.owner.at.z-r.z)>1.87)
          throw Error("No permission for grass");
        signature.push(r.owner+":"+r.seed);
        count++;
        const slope=Math.hypot(r.gx,r.gz);
        max=Math.max(slope,max);
        if(slope>.016)nonflat++;
        if(!shot || Math.min(.1,slope)*roots.length>Math.min(.1,shot.grade)*shot.count)
          shot={x:r.x,z:r.z,y:r.y,count:roots.length,grade:slope};
        const t=16*j;
        for(let k=0;k<g.positions.length;k+=3){
          if(g.positions[k+1]!==0)continue;
          const a=Number(g.positions[k]),c=Number(g.positions[k+2]);
          const channel=(v:number)=>a*Number(g.transforms[t+v])+c*Number(g.transforms[t+8+v])+Number(g.transforms[t+12+v]);
          const x=tx*TILE+channel(0),z=tz*TILE+channel(2);
          const at=grid.sample(x,z);
          if(!at)throw Error("No actual support");
          residual=Math.max(residual,Math.abs(at.y-channel(1)-.002));
          feet++;
        }
      }
    }
    console.log("VergeGrass",JSON.stringify({compact,lod,bytes,prior,anchors:spots.length,tiles:visits.size,count,max,feet,residual,nonflat,shot}));
    expect(count).toBeGreaterThan(100);
    if(compact) expect(nonflat).toBeGreaterThan(10);
    expect(feet).toBe(count*12);
    expect(residual).toBeLessThan(.00195);
    ids.push(signature.sort().join("|"));
  }
  expect(ids[0]===ids[1]).toBe(true);
},31000);

it("withholds the permit in winter, snow, low detail, and foreign styles",async()=>{
  for(const patch of [{winter:1},{snow:.21},{plantCover:0},{urbanDetail:0},{region:"american" as const}]){
    const gen=openVectorGeneration({...map,context:{...map.context,...patch}});
    const result=await gen.page({page,lod:1});
    expect(result.issues).toEqual([]);
    expect(result.instances.some(s=>s.params?.shoots!==undefined)).toBe(false);
  }
},31000);
