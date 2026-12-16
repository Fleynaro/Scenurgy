import { createResolver, LIMITS, openVectorGeneration, type Instance } from "@scenurgy/generation-pack";
import { expect, it } from "vitest";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { offset, relative } from "../../../asset-packs/generation/urban/metric";
import { fuelContact } from "../../../apps/client/games/drive/fuel-contact";
import { BlockGrid, obstacles } from "../../../apps/client/games/drive/obstacles";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";

const bounds = { min: { x: -128, z: 0 }, max: { x: 256, z: 384 } };
const none = new Set<string>();
const owner = { x: -1, z: 1 };
const host = JSON.stringify(["streets","~auto:0:0:region","parcel",-1,2,"e",1]);
const connect = JSON.stringify(["streets",JSON.stringify(["streets","~auto:0:0:region","edge",0,2,"north"]),
  "-6956760:196806177","-9556418:265354263"]);

function loadContact(rows: readonly Instance[]) {
  const surface = new SurfaceGrid(bounds), solids = new BlockGrid(bounds), share = new WeakMap();
  for (const row of rows) {
    for (const part of row.meshes) Array.from(surface.add(row,part));
    for (const block of obstacles(row,share)) if (block) solids.add(block);
  }
  return {surface,solids};
}

/** Probe metre-space extents on the same collision partition that the
 * driving world installs. A conservative axis-aligned chassis square in
 * the station frame must remain clear even when partly in the next lane. */
function body(blocks: BlockGrid, row: Instance, x: number, z: number, y: number,
  w=0.98, len=2.25, height=1.75) {
  const at=offset(row.at,row.yaw,x,z);
  const hit: string[]=[];
  blocks.nearby(at.x,at.z,Math.hypot(w,len),none,b=>{
    const q=relative(row.at,row.yaw,b);
    if (Math.abs(Math.sin(b.yaw-row.yaw))>1e-5) return;
    if (b.yMin < y+height && b.yMax > y && Math.abs(q.x-x)<w+b.halfWidth && Math.abs(q.z-z)<len+b.halfLength)
      hit.push(b.id);
  });
  return hit;
}

it("connects the proven mouth to real pump flooring without an invisible canopy wall", async () => {
  const town = russiaWorldExamples.find(ex=>ex.map.seed===176);
  if(!town)throw Error("Missing real estate");
  for (const lod of [1,0,2] as const) {
    const result = await openVectorGeneration(town.map).page({page:owner,lod});
    expect(result.issues).toEqual([]);
    const stamp={page:owner,lod,epoch:1,revision:1};
    const bytes=packetBytes(readPacket({stamp,result,elapsedMs:0},stamp));
    expect(bytes).toBeLessThanOrEqual(LIMITS.pageBytes);
    const site=result.instances.find(i=>i.id===host);
    const table=result.instances.find(i=>i.id===host+":paving");
    const ramp=result.instances.find(i=>i.id===connect);
    if(!site||!table||!ramp)throw Error("Missing signed join");
    expect(table.params?.layout).toBe("fuel-crossing");
    const fit=fuelContact(site);
    if(!fit)throw Error("Unknown native station inventory: "+site.meshes.flatMap(
      m=>m.surfaces?.map(s=>s.part)??[]).filter(s=>/roof|floor|kerb|column|prices|cabinet|market.block|hood/.test(s)).join(","));
    expect(fuelContact(site)).toBe(fit);
    expect(fit.boxes).toHaveLength(15);
    const base=result.instances.find(i=>i.id===host+":court");
    if(!base)throw Error("Missing original yard");
    const {surface,solids}=loadContact([site,table,ramp,base]);
    const sample=(x:number,z:number)=>{
      const at=offset(site.at,site.yaw,x,z);
      return surface.sample(at.x,at.z);
    };
    const start=relative(site.at,site.yaw,offset(table.at,table.yaw,0,1.15)).z+2.2;
    for(let z=start;z>=-2.7;z-=0.08) {
      const bottom=Number(sample(3,z)?.y);
      expect(Number.isFinite(bottom)).toBe(true);
      for(const face of [-1,1])for(const d of [-0.87,0.87]) {
        const support=sample(3+d,z+face*1.06);
        expect(support).toBeDefined();
        expect(Math.abs(Number(support?.y)-bottom)).toBeLessThan(0.16);
      }
      expect(body(solids,site,3,z,bottom)).toEqual([]);
    }
    for (const x of [-9,-3,3,9]) {
      expect(sample(x,4)?.y).toBeCloseTo(site.at.y+0.12,5);
      expect(sample(x,4)?.kind).toBe("road");
    }
    expect(body(solids,site,0,1.6,5.245,0.08,0.08,4.5).some(id=>id.includes(":column"))).toBe(true);
    expect(body(solids,site,0,2.9,5.7,0.12,0.14,1.45).some(id=>id.includes(".pump.1"))).toBe(true);
    expect(body(solids,site,0,-8.2,5.245,0.8,0.6).some(id=>id.includes("kiosk"))).toBe(true);
    expect(body(solids,site,3,1.6,5.245,0.98,2.25,5.25).some(id=>id.includes("canopy"))).toBe(true);
    expect(body(solids,site,3,1.6,5.245,0.98,2.25,3.2)).toEqual([]);
    console.log("FuelDrive", lod, {bytes, blocks: solids.count, surfaceFaces:surface.faces, slabY:sample(3,4)?.y});
  }
}, 23_000);

it("also separates the original American station geometry and conserves unknown-provider proxies", async () => {
  const resolve=createResolver([],{domain:"exterior"});
  for (const [lod,islands,paired,pylon,kiosk] of [[0,1,false,false,false],[1,2,true,true,true],[2,4,true,true,false]] as const) {
    const id="independent-fuel-"+islands;
    const r=await resolve({id,classId:"filling-station",seed:11,lod,context:{region:"american"},
      params:{islands,paired,pylon,kiosk,pitch:5,clearance:4.3}});
    if(!r.asset)throw Error(JSON.stringify(r.issue));
    const built=r.asset;
    const site={...built,id,at:{x:20,y:5,z:20},yaw:0.617} as Instance;
    const fit=fuelContact(site);
    if(!fit)throw Error("Native variant lacks verified inventory");
    expect(fit.boxes).toHaveLength(1+islands*(paired?4:3)+Number(pylon)+Number(kiosk));
    const {surface,solids}=loadContact([site]);
    expect(surface.lanes).toEqual([]);
    // Interior lanes clear a 1.96m wide car at actual minimum 5m island pitch.
    for(let j=0;j<=islands;j++) {
      const x=(j-islands/2)*5, p=offset(site.at,site.yaw,x,3.8);
      expect(surface.sample(p.x,p.z)?.y).toBeCloseTo(5.12,5);
      expect(body(solids,site,x,3.8,5.12)).toEqual([]);
    }
    const identity={...site,providerId:"other-pack.filling-station"};
    const unsigned={...site,meshes:site.meshes.map(m=>({...m,surfaces:m.surfaces?.filter(s=>s.part!=="canopy.roof.soffit")??[]}))};
    for(const unknown of [identity,unsigned]) {
      expect(fuelContact(unknown)).toBeUndefined();
      const old=loadContact([unknown]);
      expect(old.solids.count).toBe(1);
      expect(body(old.solids,unknown,0,4,5.12)).toEqual([site.id]);
      expect(old.surface.sample(site.at.x,site.at.z)).toBeUndefined();
    }
    console.log("FuelDrive", "American", islands, {boxes:fit.boxes.length, floor:surface.faces, controls:[paired,pylon,kiosk]});
  }
},18000);
