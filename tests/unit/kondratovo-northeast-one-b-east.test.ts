import {createHash} from "node:crypto";
import {describe,expect,it} from "vitest";
import {Survey,type LOD} from "../../asset-packs/real-cities/construction/observed-model";
import {houseOneBTerraces} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/surveyed-houses/one-b-terraces";
import {oneBEastSections,oneBEastShopEdges,oneBEastWitnesses,reviewOneBEastWall} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/surveyed-houses/one-b-east-front";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/surveyed-houses/one-b-terraces.json";

const main="1563118802",shop="1580617824";
function draw(lod:LOD="near",mode:"archive"|"panorama"="panorama"){
 const s=new Survey(lod),facts=houseOneBTerraces.place(s,mode),mod=s.model();
 const rows=mod.meshes.flatMap(m=>(m.surfaces??[]).map(r=>({...r,material:m.material,
  pts:()=>Array.from(m.indices.subarray(r.firstIndex,r.firstIndex+r.indexCount)).flatMap(i=>
   [m.positions[i*3]!,m.positions[i*3+1]!,m.positions[i*3+2]!]),
 })));
 return {rows,facts,mod};
}
type House=ReturnType<typeof draw>;
const on=(h:House,build:string,e:number,tag:string)=>h.rows.filter(r=>r.part.includes("."+build+".wall.0."+e+"."+tag));
const geo=(h:House,tag:string)=>h.rows.filter(r=>r.part.endsWith(tag)).map(r=>[r.part,r.pts()]);
const triangleCount=(h:House)=>h.rows.filter(r=>r.part.includes(".east")).reduce((n,r)=>n+r.indexCount/3,0);
describe("Kamskaya 1B retains its archive shell with a photo-based eastern front",()=>{
 it("keeps all seven original building parts including the cap footprints and the unlisted entrance record",()=>{
  expect(houseOneBTerraces.card.id).toBe("kondratovo-building-57228551");
  expect(createHash("sha256").update(JSON.stringify(source)).digest("hex")).toBe("337d5a727463fa7af7eb7edbeee4dba4f8d58f0166ef560f6758ffca33e8cfe7");
  const baseline=draw("near","archive");
  for(const l of ["near","mid","far"] as const){
   const variant=draw(l);
   expect(variant.facts).toMatchObject({sourceVolumes:7,anchoredDoors:0,sourceDoorAnchors:0,archiveRoofMaxM:33,renderedRoofMaxM:33});
   expect(geo(variant,".roof")).toEqual(geo(baseline,".roof"));
   expect(geo(variant,".base")).toEqual(geo(baseline,".base"));
  }
 });
 it("appoints only the visually measured sides, and keeps the shop podium distinct",()=>{
  const h=draw();
  expect(new Set(oneBEastWitnesses).size).toBe(6);
  const applied=h.rows.filter(r=>r.part.endsWith(".eastStreetBacking")).map(r=>Number(r.part.split(".").at(-2))).sort((a,b)=>a-b);
  expect(applied).toEqual(oneBEastSections);
  expect(applied).toHaveLength(17);
  expect(on(h,main,53,"jointedOchrePier").length).toBeGreaterThan(0);
  expect(on(h,main,31,"eastLoggia.0.cladding").some(r=>r.material?.endsWith("mustardPanel"))).toBe(true);
  expect(on(h,main,31,"eastLoggia.1.cladding")).toHaveLength(0);
  expect(on(h,main,31,"eastLoggia.1.light")).not.toHaveLength(0);
  expect(on(h,main,25,"eastObservedShadow")).toHaveLength(1);
  for(const e of oneBEastShopEdges){
   const base=h.rows.filter(r=>r.part.includes("."+shop+".wall.0."+e+".east"));
   expect(base.length).toBeGreaterThan(10);
   expect(base.every(r=>r.pts().filter((_,i)=>i%3===1).every(y=>y<2.8))).toBe(true);
  }
  expect(h.rows.some(r=>r.part.includes(".entry."))).toBe(false);
  expect(triangleCount(draw("far"))).toBeLessThan(triangleCount(h)*.60);
  expect(triangleCount(draw("mid"))).toBeLessThan(triangleCount(h));
 });
 it("puts glazed and mullion faces side by side rather than layering them in the same depth plane",()=>{
  for(const lod of ["near","mid","far"] as const){
   type Patch=readonly [string,number,number,number,number,number];
   const p:Patch[]=[];
   expect(reviewOneBEastWall({
    partId:main,length:14.94,h:30,archiveHeight:30,plinth:1.06,lod,edgeIndex:31,base:0,
    outward:[1,0],tangent:[0,1],northFrom:74.28,showAt:()=>true,box:()=>{},
    rect:(tag,_kind,_ink,l,r,b,t,d=0)=>p.push([tag,l,r,b,t,d]),
   })).toBeGreaterThan(15);
   expect(p.some(([x])=>x.endsWith(".pane.0"))).toBe(true);
   const fields=p.filter(x=>x[0].includes(".pane.")||x[0].includes(".frame.")||x[0].includes(".eastLoggia.")||x[0].startsWith("eastLoggia."));
   for(let i=0;i<fields.length;i++){
    const a=fields[i]!;
    for(const b of fields.slice(i+1)){
     if(a[5]!==b[5])continue;
     const overlap=Math.min(a[2],b[2])-Math.max(a[1],b[1]),height=Math.min(a[4],b[4])-Math.max(a[3],b[3]);
     if(overlap>1e-8&&height>1e-8)throw Error(a[0]+" overlaps "+b[0]);
    }
   }
  }
 });
});
