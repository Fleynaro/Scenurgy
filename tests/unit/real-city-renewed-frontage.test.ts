import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {sourcePoint} from "../../asset-packs/real-cities/perm/kondratovo/coords";
import {drawRenewedHousing,renewedHousingByGroup,renewedHousingCards,renewedHousingSourceIds}
  from "../../asset-packs/real-cities/perm/kondratovo/chunks/area-renewed-housing";
import terraces from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/surveyed-houses/one-b-terraces.json";
import crossroads from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/two-crossroads.json";
import painted from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/surveyed-houses/one-painted-east.json";
import three from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/surveyed-houses/three-continuous-east.json";
import four from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/surveyed-houses/four-loggias-east.json";
import redBase from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/surveyed-houses/two-red-base-east.json";

const owners=[terraces,crossroads,painted,three,four,redBase] as const;
const lods=["near","mid","far"] as const;
const surfaces=(m:ReturnType<Survey["model"]>)=>m.meshes.flatMap(x=>x.surfaces??[]).map(s=>s.part);
function yRange(m:ReturnType<Survey["model"]>,key:string){
 const out:number[]=[];
 for(const mesh of m.meshes)for(const s of mesh.surfaces??[]){
  if(s.part!==key)continue;
  for(let i=s.firstIndex;i<s.firstIndex+s.indexCount;i++)out.push(mesh.positions[mesh.indices[i]!*3+1]!);
 }
 return [Math.min(...out),Math.max(...out)];
}

describe("renewed Kondratovo house frontages",()=>{
 it("uses six distinct group exports for exact owners, not one recipe per address number",()=>{
   expect(renewedHousingSourceIds).toEqual(owners.map(x=>x.group));
   expect(Object.keys(renewedHousingByGroup)).toHaveLength(6);
   expect(new Set(renewedHousingCards.map(c=>c.id)).size).toBe(6);
   expect(crossroads.number).toBe(redBase.number);
   expect(crossroads.group).not.toBe(redBase.group);
   expect(renewedHousingByGroup["1580618124"]).toBeUndefined();
   expect(renewedHousingCards.map(c=>c.build({lod:"far"}).facts?.sourceGroup)).toEqual(renewedHousingSourceIds);
 });
 it("keeps exact envelope dimensions and correct 3D composition at every LOD",()=>{
   const sums=[];
   const expectedStations=renewedHousingCards.reduce((sum,c)=>sum+Number(c.build({lod:"far"}).facts?.facadeObservations??0),0);
   for(const lod of lods){
     const d=new Survey(lod),data=drawRenewedHousing(d),m=d.model();
     expect(data).toEqual({renewedBuildings:6,renewedVolumes:16,renewedFacadeStations:expectedStations,renewedResidentialDoors:18});
     expect(m.meshes.every(x=>x.positions.every(Number.isFinite)&&x.indices.every(i=>3*i<x.positions.length))).toBe(true);
     sums.push(m.meshes.reduce((a,x)=>a+x.indices.length/3,0));
   }
   expect(sums[2]).toBeLessThan(sums[1]!);
   expect(sums[2]).toBeLessThan(sums[0]!);
 });
 it("keeps each source roof point and elevation across both versions",()=>{
   const d=new Survey("mid");drawRenewedHousing(d,"archive");
   const a=d.model(),fresh=new Survey("mid");drawRenewedHousing(fresh,"panorama");const b=fresh.model();
   for(const owner of owners){
     for(const p of owner.parts){
       const key="kondratovo."+owner.group+"."+p.id+".roof";
       const raw=p.rings.flat().map(([u,v])=>sourcePoint(owner.anchorTile[1]!,u!/owner.units,v!/owner.units,owner.anchorTile[0]!));
       const marks=a.meshes.flatMap(m=>(m.surfaces??[]).filter(s=>s.part===key).flatMap(s=>
          Array.from({length:s.indexCount},(_,i)=>{const at=m.indices[s.firstIndex+i]!*3;
            return [m.positions[at]!,m.positions[at+1]!,m.positions[at+2]!] as const;})));
       expect(marks.length).toBeGreaterThanOrEqual(3);
       for(const [e,y,n] of marks){
         expect(y).toBe(p.height);
         expect(raw.some(([ex,nz])=>Math.hypot(ex-e,nz-n)<.00005)).toBe(true);
       }
       expect(yRange(b,key)).toEqual([p.height,p.height]);
     }
   }
 });
 it("keeps shared outlines joined at the tile edge without a false wall",()=>{
   const p=three.parts[0]!;
   expect(p.source.map(x=>x[0])).toEqual(["15/21490/9903","15/21491/9903"]);
   const points=p.rings[0]!;
   expect(points.some(x=>x[0]!<16384)).toBe(true);
   expect(points.some(x=>x[0]!>16384)).toBe(true);
   expect(points.some((x,i)=>x[0]===16384&&points[(i+1)%points.length]![0]===16384)).toBe(false);
 });
 it("renders five supported roof caps without phantom duplicate ground floors",()=>{
   const m=renewedHousingByGroup[terraces.group]!.card.build({lod:"near"});
   for(const p of terraces.parts.filter(p=>p.height===33)){
     const key="kondratovo."+terraces.group+"."+p.id;
     expect(yRange(m,key+".wall.0.0.foot")).toEqual([30,expect.closeTo(30.19,4)]);
     expect(yRange(m,key+".roof")).toEqual([33,33]);
     expect(surfaces(m)).not.toContain(key+".base");
   }
 });
 it("labels actual differences and does not create new access on mixed property",()=>{
   const model=(id:string)=>renewedHousingByGroup[id]!.card.build({lod:"near"});
   const ids=(id:string)=>surfaces(model(id));
   expect(ids(painted.group).some(s=>s.includes(".whiteVertical"))).toBe(true);
   expect(ids(crossroads.group).some(s=>s.includes(".streetLoggia."))).toBe(true);
   expect(ids(three.group).some(s=>s.includes(".gableLoggia."))).toBe(true);
   expect(ids(four.group).some(s=>s.includes(".longLoggia."))).toBe(true);
   expect(ids(three.group).some(s=>s.includes(".eastStackBack"))).toBe(true);
   expect(ids(four.group).some(s=>s.includes(".northStackBack"))).toBe(true);
   expect(ids(redBase.group).some(s=>s.includes(".higherRedPiers."))).toBe(true);
   expect(ids(terraces.group).some(s=>s.includes(".continuousGallery."))).toBe(true);
   for(const p of [crossroads,painted,terraces]){
     expect(p.doors).toHaveLength(0);
     expect(ids(p.group).some(s=>s.includes(".entry."))).toBe(false);
   }
   for(const p of [three,four,redBase])
     expect(model(p.group).facts?.anchoredDoors).toBe(p.doors.length);
 });
});
