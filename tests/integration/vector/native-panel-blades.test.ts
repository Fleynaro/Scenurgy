import { expect, it } from "vitest";
import { openVectorGeneration, type Instance } from "@scenurgy/generation-pack";
import { panelTiles, relative } from "@scenurgy/generation-pack/urban";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { bladeGeometry, bladeRoots, groundOwners, TILE } from "../../../apps/client/generation/blade-plan";

// All three cameras are on native apartment courses, never on a duplicated
// grass object. One landing, paired landings, four-to-nine floors, and
// yaw values on both sides of the river-town junction.
const courts = [
  { addr: [2,-3,"e",1], building:"russia.khrushchyovka", eyes:[253.115,-21.969] },
  { addr: [2,-3,"w",1], building:"russia.brezhnevka", eyes:[213.397,-76.999] },
  { addr: [2,-2,"n",0], building:"russia.khrushchyovka", eyes:[182.,50.007] },
] as const;
for(const winter of [false,true])it("roots shorter grass only on real apartment beds, winter: "+String(winter),async()=>{
  const map=russiaWorldExamples.find(m=>m.map.seed===23041 && !!m.map.context?.winter===winter)?.map;
  if(!map) throw Error("Missing river control");
  const world=openVectorGeneration(map);
  const signature=new Map<string,string>();
  for (const lod of [1,0,2] as const) {
    const items: Instance[]=[];
    for (const z of [-1,0]) {
      const page=await world.page({page:{x:1,z},lod});
      expect(page.issues).toEqual([]);
      items.push(...page.instances);
    }
    const sites=groundOwners(items);
    for(const {addr,building,eyes} of courts) {
      const id=JSON.stringify(["streets","River-town","parcel",...addr]);
      const house=items.find(i=>i.id===id), pad=items.find(i=>i.id===id+":paving");
      if(!house||!pad?.params)throw Error("Missing installed panel: "+id);
      expect(house.providerId).toBe(building);
      const p=pad.params;
      const courses=panelTiles(Number(p.width),Number(p.depth),Number(p.apron),Number(p.garden),Number(p.axes));
      if(!courses)throw Error("No signed courses");
      const beds=courses.filter(c=>c.use==="grass");
      const lights=items.filter(i=>i.classId==="entry-path-light");
      const site=sites.find(s=>s.owner.id===pad.id);
      if(winter||lod===2) {
        expect(site).toBeUndefined();
        continue;
      }
      if(!site)throw Error("No panel site: "+id);
      expect(site.beds.length).toBe(beds.length);
      let count=0, triangles=0, nearest=Infinity;
      const samples:string[]=[];
      const col=Math.floor(eyes[0]/TILE), row=Math.floor(eyes[1]/TILE);
      for(let tx=col-1;tx<=col+1;tx++)for(let tz=row-1;tz<=row+1;tz++){
        const roots=bladeRoots(sites,items,map.seed,tx,tz).filter(r=>r.owner===pad.id);
        const g=bladeGeometry(roots,tx,tz);
        triangles+=roots.length*g.indices.length/3;
        for(const [n,r] of roots.entries()) {
          const local=relative(pad.at,pad.yaw,r);
          const bed=beds.find(b=>Math.abs(b.x-local.x)<b.width/2 && Math.abs(b.z-local.z)<b.depth/2);
          if(!bed || Math.abs(r.y-pad.at.y-Number(p.rise))>.00001)throw Error("Root escaped its signed course");
          if(r.height>.164)throw Error("Uncut grass on apartment bed");
          samples.push(String(r.seed));
          for(const lamp of lights)
            nearest=Math.min(nearest,Math.hypot(lamp.at.x-r.x,lamp.at.z-r.z));
          // Independently reconstruct all thirty tip and root positions;
          // the complete leaf envelope must miss every entrance and kerb.
          const t=16*n;
          for(let k=0;k<g.positions.length;k+=3){
            const a=Number(g.positions[k]),b=Number(g.positions[k+1]),c=Number(g.positions[k+2]);
            const channel=(axis:number)=>Number(g.transforms[t+axis])*a+Number(g.transforms[t+axis+4])*b+
              Number(g.transforms[t+axis+8])*c+Number(g.transforms[t+axis+12]);
            const v=relative(pad.at,pad.yaw,{x:channel(0)+tx*TILE,z:channel(2)+tz*TILE});
            if(Math.abs(v.x-bed.x)>bed.width/2 || Math.abs(v.z-bed.z)>bed.depth/2)
              throw Error("Entrance walk or kerb intrusion");
          }
          count++;
        }
      }
      expect(nearest).toBeGreaterThan(.36);
      expect(count).toBeGreaterThan(120);
      if(lod===1) signature.set(id,samples.join(","));
      else expect(samples.join(",")).toBe(signature.get(id));
      console.log("PanelGrass",JSON.stringify({id,lod,triangles,count,beds:beds.length,nearest}));
    }
  }
},30000);

it("admits distinct panel positions in automatic estate 176 but not off-season or mixed opt-outs", async()=>{
  const map=russiaWorldExamples.find(m=>m.map.seed===176)?.map;
  if(!map)throw Error("Missing automatic estate");
  const full=await openVectorGeneration(map).page({page:{x:-1,z:-1},lod:1});
  expect(full.issues).toEqual([]);
  const sites=groundOwners(full.instances);
  const panel=sites.filter(s=>s.owner.params?.layout==="slab-court");
  expect(panel.length).toBeGreaterThan(0);
  let roots=0;
  for(const {owner} of panel) {
    for(const stop of [
      {region:"american" as const},{era:"medieval"},{urbanDetail:0},
      {plantCover:0},{density:0},{snow:.25},{winter:1},
    ])expect(groundOwners([{...owner,context:{...owner.context,...stop}}])).toEqual([]);
    const tx=Math.floor(owner.at.x/TILE),tz=Math.floor(owner.at.z/TILE);
    for(let i=tx-3;i<=tx+3;i++) for(let j=tz-3;j<=tz+3;j++)
      roots+=bladeRoots(sites,full.instances,map.seed,i,j).filter(r=>r.owner===owner.id).length;
  }
  expect(roots).toBeGreaterThan(100);
  console.log("PanelGrass",JSON.stringify({seed:map.seed,sites:panel.length,roots}));
});
