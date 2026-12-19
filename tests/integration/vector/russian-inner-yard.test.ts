import { legacyCourtFeatures } from "./estate-court-fixture";
import { LIMITS, openVectorGeneration, owner, pageBounds, type Instance, type Page } from "@scenurgy/generation-pack";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { obstacles } from "../../../apps/client/games/drive/obstacles";
import { expect, it } from "vitest";
// eslint-disable-next-line no-restricted-imports -- physical owner and actual projected face frame.
import { innerPlayStock } from "../../../asset-packs/generation/urban/inner-yard";
import { address, offset, relative } from "../../../asset-packs/generation/urban/metric";

const context = { era:"modern", region:"russia", density:0.71, cost:0.42, urbanDetail:0.85, warmth:0.46 } as const;
const plot = (x:number,z:number,side:string) => address("~auto:0:0:region","parcel",x,z,side,1) + ":inward-block:";
const roomy = [
  {seed:162, pages:[{x:0,z:-2}], key:plot(1,-1,"s")},
  {seed:237, pages:[{x:1,z:-2},{x:1,z:-1}], key:plot(1,-2,"n")},
  {seed:273, pages:[{x:0,z:-2}], key:plot(1,-2,"n")},
];
const cramped = {seed:194,pages:[{x:-1,z:-1}],key:plot(-1,-2,"s")};
type Site = { seed:number; pages:Page[]; key:string };

async function native(site: Site) {
  const world = openVectorGeneration({version:1,mode:"exterior",seed:site.seed,context,features:legacyCourtFeatures(site.seed)});
  const rows: Instance[] = [];
  const limits: number[] = [];
  for (const page of site.pages) {
    const result = await world.page({ page, lod:1 });
    expect(result.issues).toEqual([]);
    const stamp = {page,lod:1 as const,revision:1,epoch:1};
    const bytes = packetBytes(readPacket({stamp,result,elapsedMs:0},stamp));
    expect(bytes).toBeLessThanOrEqual(LIMITS.pageBytes);
    limits.push(bytes);
    rows.push(...result.instances);
  }
  return {rows, limits};
}

it("runs a signed shared lane and a separate two-metre pedestrian branch into a real interior play recess", async () => {
  let accepted = 0;
  const layouts = new Set<number>();
  for (const site of roomy) {
    const {rows,limits} = await native(site);
    const group = rows.filter(row => row.id.startsWith(site.key));
    const suffix = (s:string) => group.find(i=>i.id===site.key+s);
    expect(group.filter(i => i.classId === "apartment")).toHaveLength(3);
    expect(group.filter(i => i.id.startsWith(site.key+"spur"))).toHaveLength(4);
    const path=suffix("pocket:walk"), play=suffix("pocket:play-surface"), equipment=suffix("pocket:play-equipment"), seat=suffix("pocket:seat");
    if (!path) { expect([play,equipment,seat]).toEqual([undefined,undefined,undefined]); continue; }
    const cross=suffix("cross"), drive=suffix("drive");
    if (!play||!equipment||!seat||!cross||!drive) throw Error("Partial compound");
    accepted++;
    expect([play,equipment,seat].every(i=>i.meshes.some(m=>m.indices.length>0))).toBe(true);
    expect(path.params?.depth).toBe(2);
    expect(["climbing-frame","swing","sandpit","play-slide"]).toContain(equipment.classId);
    expect(group.some(i=>i.classId==="garage-row")).toBe(false);
    expect(drive.params).toMatchObject({layout:"service-drive",width:5.6,shortCourt:true});
    expect(group.filter(i=>i.id.endsWith(":drive"))).toHaveLength(1);
    expect(new Set(group.map(i=>i.id)).size).toBe(group.length);
    for(const i of [play,equipment,seat,path])expect(owner(i.at)).toEqual(owner(cross.at));

    const bounds = pageBounds(owner(path.at)), grid = new SurfaceGrid(bounds);
    for(const i of rows)if(i.classId==="public-paving"||i.classId==="road")
      for(const m of i.meshes)Array.from(grid.add(i,m));
    const cache = new WeakMap();
    const obstruction = rows.flatMap(i=>Array.from(obstacles(i,cache)))
      .filter(b=>b && b.yMin<7.03 && b.yMax>5.31);
    const z=Number(path.params?.depth)/2, x=Number(path.params?.width)/2;
    const hand=Math.sign(relative(cross.at,cross.yaw,path.at).x);
    let contacts=0;
    const contact=(p:{x:number;z:number})=>{
      const bearing=grid.sample(p.x,p.z,5.23);
      expect(bearing?.kind,JSON.stringify(p)).toBe("walk");
      expect(Math.abs(Number(bearing?.y)-5.23)).toBeLessThan(0.026);
      expect(obstruction.some(b=>{
        if(!b)return false;
        const q=relative(b,b.yaw,p);
        return Math.abs(q.x)<b.halfWidth+0.018&&Math.abs(q.z)<b.halfLength+0.018;
      }),JSON.stringify(p)).toBe(false);
      contacts++;
    };
    // Start on the older cross-walk and include both top edges and both
    // actual welds, without crediting the asphalt vehicle surface.
    for(const k of [-.84,0,.84])for(let p=-x-0.12;p<x-0.08;p+=0.12)
      contact(offset(path.at,path.yaw,hand*p,k));
    for(const dx of [-.78,0,.78])for(let q=-0.53;q<1.05;q+=0.1)
      contact(offset(play.at,play.yaw,dx,Number(play.params?.depth)/2-q));
    expect(Math.abs(relative(path.at,path.yaw,play.at).z)+z).toBeGreaterThan(2);
    expect(contacts).toBeGreaterThan(140);
    const beds = group.filter(i => i.id.includes(":resident-edge:"));
    expect(beds).toHaveLength(site.seed === 162 ? 3 : 2);
    layouts.add(beds.length);
    const outer = Math.sign(relative(play.at, play.yaw, beds[0]!.at).x);
    const span = Number(play.params?.width) / 2;
    const usable = span - 1.46;
    // Sample the continuous unplanted passage from actual triangles, both
    // flanks of its width, with the garden installed and the swing reserved.
    expect(usable).toBeGreaterThanOrEqual(1.30);
    for(const n of [.12,.42,.66,.98])for(let f=-1.85;f<=2.15;f+=.15)
      contact(offset(play.at,play.yaw,-outer*(1.46+usable*n),f));
    expect(new Set(beds.map(b => b.id)).size).toBe(beds.length);
    for(const bed of beds){
      expect(bed.providerId).toBe("streetscape.planter");
      expect(owner(bed.at)).toEqual(owner(play.at));
      let found = 0, floor = Infinity;
      for(const mesh of bed.meshes)for(let i=0;i<mesh.positions.length;i+=3){
        const p=relative(play.at,play.yaw,offset(bed.at,bed.yaw,mesh.positions[i]!,mesh.positions[i+2]!));
        expect(outer*p.x).toBeGreaterThan(1.46+.16);
        expect(Math.abs(p.x)).toBeLessThan(span);
        expect(Math.abs(p.z)).toBeLessThan(Number(play.params?.depth)/2);
        floor=Math.min(floor,mesh.positions[i+1]!+bed.at.y);
        found++;
      }
      expect(found).toBeGreaterThan(0);
      expect(floor).toBeCloseTo(play.at.y+.23,4);
    }
    console.log("INNER_YARD_NATIVE",JSON.stringify({seed:site.seed,owner:owner(path.at),contacts,
      drive:drive.at,width:path.params?.width,classId:equipment.classId,pad:[play.params?.width,play.params?.depth],limits}));
  }
  expect(accepted).toBe(roomy.length);
  expect(layouts).toEqual(new Set([2,3]));
},55000);

it("does not take the compact four-stair service yard merely to force an amenity",async()=>{
  const {rows}=await native(cramped);
  const group=rows.filter(i=>i.id.startsWith(cramped.key));
  expect(group.filter(i=>i.classId==="apartment")).toHaveLength(3);
  expect(group.filter(i=>i.id.startsWith(cramped.key+"spur"))).toHaveLength(4);
  expect(group.filter(i=>i.id.startsWith(cramped.key+"pocket:")||i.id.startsWith(cramped.key+"resident-edge:"))).toEqual([]);
  expect(group.find(i=>i.id===cramped.key+"drive")?.params?.width).toBe(5.6);
},26000);

it("selects different family activities from real available room without changing another region", () => {
  const see = (width: number, depth: number, region: "russia" | "american" = "russia") => Array.from({length:128},
    (_,seed)=>innerPlayStock({...context,region},seed,"generic-lot",width,depth).classId);
  const roomy = see(5.5, 9.5), restricted = see(4.5, 8.95);
  expect(new Set(roomy)).toEqual(new Set(["sandpit", "play-slide", "swing", "climbing-frame"]));
  expect(see(5.5,9.5)).toEqual(roomy);
  expect(restricted).not.toContain("play-slide");
  expect(restricted).toContain("sandpit");
  expect(new Set(see(5.5,9.5,"american"))).toEqual(new Set(["swing","climbing-frame"]));
});
