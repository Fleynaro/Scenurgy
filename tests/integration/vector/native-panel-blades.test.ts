import { expect, it } from "vitest";
import { openVectorGeneration, type Instance } from "@scenurgy/generation-pack";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { panelTiles, relative } from "@scenurgy/generation-pack/urban";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { bladeGeometry, bladeRoots, groundOwners, TILE, MAX_BLADES } from "../../../apps/client/generation/blade-plan";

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

// In the hillside preset the signed pavement belongs to a :terrace,
// not a :paving. The door path and below-grade footing are not grass.
// Sample the actual projected faces with the independent drive grid.
it("grounds sloping panel grass on the signed Kama terrace and nowhere across the entrance", async()=>{
  const map = russiaWorldExamples.find(e=>e.map.seed===30691 && e.map.features.some(f=>f.id==="Kama"))?.map;
  if(!map) throw Error("Missing hillside preset");
  const page = {x:1,z:1};
  const gen = openVectorGeneration(map);
  let signature: string | undefined;
  for (const lod of [1,0,2] as const) {
    const {instances,issues} = await gen.page({page,lod});
    expect(issues).toEqual([]);
    const pad = instances.find(i=>i.id.endsWith(":terrace") && i.params?.layout==="slab-court" &&
      Math.hypot(i.at.x-231.2696358,i.at.z-147.428398)<.002);
    if(!pad) throw Error("Sloped frontage missing");
    const owner=instances.find(i=>i.id+":terrace"===pad.id);
    if(!owner) throw Error("House missing");
    const sites=groundOwners(instances);
    const s=sites.find(b=>b.owner===pad);
    if(lod===2) {
      expect(s).toBeUndefined();
      continue;
    }
    if(!s || s.beds.some(b=>!b.slope?.length))throw Error("Missing signed grass course");
    const grid=new SurfaceGrid({min:{x:0,z:0},max:{x:384,z:384}});
    const pavement=new SurfaceGrid(grid.bounds);
    for (const mesh of pad.meshes) {
      const surface=mesh.material==="garden-soil"?grid:pavement;
      Array.from(surface.add(pad,mesh));
    }
    // A crop that retains both the house and the terrace keeps exactly
    // the same stems. Evicting just the dependency must keep none.
    const crop={min:{x:211,z:127},max:{x:251,z:168}};
    const cut=await gen.page({page,lod,crop});
    expect(cut.issues).toEqual([]);
    const partial=groundOwners(cut.instances);
    const missing=instances.filter(i=>i!==owner);
    const orphan=groundOwners(missing).filter(site=>site.owner===pad);
    const tiles=new Set<string>();
    const ids:string[]=[];
    let feet=0,sloped=0,error=0,peak=0,highest=0;
    let shot:{x:number;z:number;y:number;grade:number;count:number}|undefined;
    for(const b of s.beds){
      // Restrict work to occupied ground plus one tile on each side.
      const u=(b.minX+b.maxX)*.5,v=(b.minZ+b.maxZ)*.5;
      const c=Math.cos(pad.yaw),sn=Math.sin(pad.yaw);
      const col=Math.floor((pad.at.x+c*u+sn*v)/TILE),row=Math.floor((pad.at.z-sn*u+c*v)/TILE);
      for(let tx=col-1;tx<=col+1;tx++) for(let tz=row-1;tz<=row+1;tz++){
        const tag=tx+":"+tz;
        if(tiles.has(tag))continue;
        tiles.add(tag);
        if(bladeRoots(orphan,missing,map.seed,tx,tz).length)throw Error("Cropped house was replanted");
        const all=bladeRoots(sites,instances,map.seed,tx,tz);
        if(all.length*6>MAX_BLADES)throw Error("Active tile budget");
        const roots=all.filter(r=>r.owner===pad.id);
        const kept=bladeRoots(partial,cut.instances,map.seed,tx,tz).filter(r=>r.owner===pad.id);
        if(JSON.stringify(roots)!==JSON.stringify(kept))throw Error("Cropped turf drift");
        const g=bladeGeometry(roots,tx,tz);
        for(const [j,r]of roots.entries()){
          const grade=Math.hypot(r.gx??0,r.gz??0);
          ids.push(r.seed+":"+r.x+":"+r.z);
          if(grade>.005)sloped++;
          peak=Math.max(peak,grade);
          highest=Math.max(highest,r.height);
          if(!shot || (grade+.001)*roots.length>(shot.grade+.001)*shot.count)
            shot={x:r.x,z:r.z,y:r.y,grade,count:roots.length};
          const t=16*j;
          for(let k=0;k<g.positions.length;k+=3){
            const a=Number(g.positions[k]),h=Number(g.positions[k+1]),d=Number(g.positions[k+2]);
            const channel=(v:number)=>a*Number(g.transforms[t+v])+h*Number(g.transforms[t+4+v])+
              d*Number(g.transforms[t+8+v])+Number(g.transforms[t+12+v]);
            const x=tx*TILE+channel(0),z=tz*TILE+channel(2);
            const at=grid.sample(x,z);
            if(!at||pavement.sample(x,z))throw Error("Leaf crosses pavement or wall");
            if(h===0){
              error=Math.max(error,Math.abs(at.y-channel(1)-.002));
              feet++;
            }
          }
        }
      }
    }
    console.log("GradeShoots",JSON.stringify({lod,yaw:pad.yaw,owner:owner.id,beds:s.beds.length,tufts:ids.length,tiles:tiles.size,feet,sloped,peak,highest,error,shot}));
    expect(ids.length).toBeGreaterThan(70);
    expect(sloped).toBeGreaterThan(10);
    expect(feet).toBe(ids.length*12);
    expect(error).toBeLessThan(.00195);
    expect(highest).toBeLessThan(.15);
    if(signature) expect(ids.sort().join("|")===signature).toBe(true);
    else signature=ids.sort().join("|");
    for(const stop of [{winter:1},{snow:.2},{plantCover:0},{region:"american" as const}]){
      expect(groundOwners([{...pad,context:{...pad.context,...stop}}])).toEqual([]);
    }
  }
},31000);
