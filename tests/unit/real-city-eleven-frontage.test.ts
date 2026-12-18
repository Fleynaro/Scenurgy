import {describe,expect,it} from "vitest";
import type {GalleryModel} from "@scenurgy/asset-sdk";
import {houseEleven,houseElevenSourceId} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/eleven-karl-marx";

const scan=(m:GalleryModel,bits:(s:string)=>boolean,vertical=true)=>{
 const r:string[]=[];
 for(const mesh of m.meshes)for(const range of mesh.surfaces??[])if(bits(range.part)){
  for(let k=range.firstIndex;k<range.firstIndex+range.indexCount;k++){
   const i=3*mesh.indices[k]!,p=mesh.positions;
   r.push([p[i]!,...(vertical?[p[i+1]!]:[]),p[i+2]!].join(","));
  }
 }
 return r.sort();
};
describe("Kondratovo house eleven, independently calibrated public frontage",()=>{
 for(const lod of ["near","mid","far"] as const)it(lod+" raises one roof, not shops, footprints, or unrelated shapes",()=>{
  const a=houseEleven.card.build({lod,heightMode:"archive"}),p=houseEleven.card.build({lod,heightMode:"panorama"});
  expect(houseElevenSourceId).toBe("57227979");
  expect(a.facts?.sourceVolumes).toBe(3);expect(p.facts?.sourceVolumes).toBe(3);
  expect(p.facts?.sourceDoorAnchors).toBe(0);
  const h=(m:GalleryModel,id:string)=>new Set(scan(m,k=>k===`kondratovo.57227979.${id}.roof`).map(x=>Number(x.split(",")[1])));
  expect(h(a,"105859477")).toEqual(new Set([21]));
  expect(h(p,"105859477")).toEqual(new Set([31.5]));
  expect(h(a,"1580514924")).toEqual(new Set([3]));expect(h(p,"1580514924")).toEqual(new Set([3]));
  expect(h(p,"6985966570")).toEqual(new Set([24]));
  expect(scan(a,x=>x.endsWith(".roof"),false)).toEqual(scan(p,x=>x.endsWith(".roof"),false));
  const shop=(x:string)=>x.includes(".1580514924.wall.")&&x.includes(".showroom.");
  expect(scan(p,shop).length).toBeGreaterThan(10);
  expect(scan(a,shop)).toEqual(scan(p,shop));
  expect(scan(p,x=>x.includes(".eastObserved.")).length).toBeGreaterThan(250);
 });
});
