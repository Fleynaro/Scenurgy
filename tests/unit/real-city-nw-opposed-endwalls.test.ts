import {expect,it} from "vitest";
import {houseTwentyWest} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/twenty-west";
import {houseTwentyTwo} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/surveyed-houses/twenty-two";
import type {GalleryModel} from "@scenurgy/asset-sdk";
const names=(m:GalleryModel)=>new Set(m.meshes.flatMap(x=>(x.surfaces??[]).map(v=>v.part)));
const nord="kondratovo.57228228.105874559.wall.0.";
const sud="kondratovo.1580516314.105897835.wall.0.";
it("preserves one light below the north blind end and keeps the separate flanking galleries at every LOD",async()=>{
 for(const lod of ["near","mid","far"]){const m=await houseTwentyWest.card.build({lod});const p=[...names(m)];
 expect(p.filter(k=>k.endsWith(".observed20.singleLight.glass"))).toEqual([nord+"21.observed20.singleLight.glass"]);
 expect(p.some(k=>k.startsWith(nord+"19.bay.")||k.startsWith(nord+"21.bay."))).toBe(false);
 expect(p.some(k=>k.includes(".bay.")&&k.includes(".pane."))).toBe(true);
 expect(p.filter(k=>k.endsWith(".observed20.ledge"))).toHaveLength(3);}
});
it("has six distinct upper loggia bands and one low window on the southern end without painting the untouched opposite elevations",async()=>{
 for(const lod of ["near","mid","far"]){const m=await houseTwentyTwo.card.build({lod}),p=[...names(m)];
 const strip=p.filter(k=>k.includes(".observed22.publicStack.")&&k.endsWith(".glazing"));expect(strip).toHaveLength(6);
 expect(strip.every(k=>k.startsWith(sud+"75."))).toBe(true);
 expect(p.filter(k=>k.endsWith(".observed22.low.glass"))).toEqual([sud+"75.observed22.low.glass"]);
 expect(p.some(k=>k.startsWith(sud+"75.bay.")||k.startsWith(sud+"1.bay."))).toBe(false);}
});
it("keeps all mapped entrance positions, source roofs and archive comparison independently of the visible correction",async()=>{
 for(const [house,anchors,peak] of [[houseTwentyWest,2,24],[houseTwentyTwo,6,27]] as const){
 const a=await house.card.build({lod:"near",heightMode:"archive"}),b=await house.card.build({lod:"near",heightMode:"panorama"});
 expect(a.facts?.sourceDoorAnchors).toBe(anchors);expect(b.facts?.sourceDoorAnchors).toBe(anchors);
 expect(b.facts?.anchoredDoors).toBe(a.facts?.anchoredDoors);expect(b.facts?.archiveRoofMaxM).toBe(peak);
 expect(a.facts?.renderedRoofMaxM).toBe(peak);
  expect(b.facts?.renderedRoofMaxM).toBe(house===houseTwentyWest?28.4:peak);
 expect([...names(a)].some(k=>k.includes(".observed20.")||k.includes(".observed22."))).toBe(false);
 const doors=(m:GalleryModel)=>m.meshes.flatMap(mesh=>(mesh.surfaces??[]).filter(r=>r.part.includes(".entry.")&&r.part.endsWith(".leaf")).map(r=>[r.part,...Array.from(mesh.indices.slice(r.firstIndex,r.firstIndex+r.indexCount)).flatMap(i=>[mesh.positions[3*i],mesh.positions[3*i+1],mesh.positions[3*i+2]])])).sort((x,y)=>String(x[0]).localeCompare(String(y[0])));
 expect(doors(b)).toEqual(doors(a));}
});
