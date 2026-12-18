import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthwestHousing,northwestHousing,northwestHousingCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import {drawSourceBeds,mulyankaOuterCellBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer/geometry";
import {drawKrasavinskayaNorthParcelPaths,krasavinskayaNorthParcelEvidence as e,krasavinskayaNorthParcelGroups as g,krasavinskayaNorthParcelPathBounds as b} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/observed-krasavinskaya-north-parcels";

const keys=Object.keys(g) as (keyof typeof g)[];
const lods=["near","mid","far"] as const;
describe("Krasavinskaya north exact-volume extension",()=>{
 it("binds eight complete unique archive owners independently of path cells",()=>{
  expect([...keys].sort()).toEqual(["2001208477","2001209147","2001209297","3530447355","4123478862","4178928743","6457485832","6798250574"]);
  for(const id of keys){
   const q=g[id];const [x,z,X,Z]=q.bounds as [number,number,number,number];
   expect(q.owner).toBe("x"+Math.floor((x+X)/192)+"-z"+Math.floor((z+Z)/192));
   expect(q.source).toHaveLength(1);const h=q.source[0]?.[3];
   expect(northwestHousing[id]).toBe(q);
   const builders=northwestHousingCards.filter(v=>v.id==="perm-kondratovo-archive-"+id);
   expect(builders).toHaveLength(1);
   for(const lod of lods){
    const s=new Survey(lod);drawNorthwestHousing(s,q.owner);
    const m=s.model().meshes.flatMap(m=>(m.surfaces??[]).map(r=>r.part));
    expect(m.some(a=>a==="kondratovo.archive.northwest.b"+id+".roof")).toBe(true);
    expect(q.tops.every(a=>a[0]===h)).toBe(true);expect(q.walls.every(a=>a[0]===0&&a[1]===h)).toBe(true);
   }
  }
 });
 it("keeps the existing 7678982 approaches and all six checked contacts",()=>{
  expect(Object.keys(e.pathMeters).sort()).toEqual(["1192180","17871306","5382617","9560139"]);
  expect(Object.values(e.pathMeters).reduce((a,v)=>a+v,0)).toBeCloseTo(697.1613,3);
  expect(Object.values(e.contactsM)).toEqual(Array(6).fill(0));
  expect(e.archiveSeamM).toBeCloseTo(.03966,5);
 });
 it.each(lods)("%s draws each path cell once and leaves the framing-only recipe clear",(lod)=>{
  const incident=new Set<string>(),s=new Survey(lod);
  const total=drawKrasavinskayaNorthParcelPaths(s);
  for(const [cell,box] of Object.entries(b)){
   const part=new Survey(lod);expect(drawKrasavinskayaNorthParcelPaths(part,cell)).toBeGreaterThan(0);
   expect(mulyankaOuterCellBounds[cell]).toBeDefined();
   const integrated=new Survey(lod);drawSourceBeds(integrated,cell);
   expect(integrated.model().meshes.flatMap(m=>m.surfaces??[]).some(a=>a.part.includes("northParcels.path"))).toBe(true);
   for(const m of part.model().meshes){
    const p=m.positions;
    for(let i=0;i<p.length;i+=9){
     const key=Array.from(p.subarray(i,i+9)).map(x=>x.toFixed(5)).join("/");
     expect(incident.has(key)).toBe(false);incident.add(key);
     for(let j=i;j<i+9;j+=3){expect(p[j]!).toBeGreaterThanOrEqual(box[0]);expect(p[j]!).toBeLessThanOrEqual(box[2]);
      expect(p[j+1]!).toBeCloseTo(.032,5);expect(p[j+2]!).toBeGreaterThanOrEqual(box[1]);expect(p[j+2]!).toBeLessThanOrEqual(box[3]);}
    }
   }
  }
  expect(incident.size).toBe(total);
  const framing=new Survey(lod);drawSourceBeds(framing,undefined,true);
  expect(framing.model().meshes.flatMap(m=>m.surfaces??[]).some(a=>a.part.includes("northParcels.path"))).toBe(false);
 });
});
