import {describe,expect,it} from "vitest";
import type {GalleryModel} from "@scenurgy/asset-sdk";
import {houseEleven} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/eleven-karl-marx";
import {elevenPublicEnds as facades} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/eleven-public-ends";

const prefix="kondratovo.57227979.105859477.wall.0.";
const edge=(i:number)=>prefix+i+".";
const surfaces=(m:GalleryModel)=>m.meshes.flatMap(v=>(v.surfaces??[]).map(r=>r.part));
/** @param m Produced mode. @param filter Identity gate.
 * @returns Exact sorted indexed points across the eligible surfaces. */
function points(m:GalleryModel,filter:(p:string)=>boolean){
  return m.meshes.flatMap(mesh=>(mesh.surfaces??[]).filter(r=>filter(r.part)).flatMap(r=>
    Array.from(mesh.indices.subarray(r.firstIndex,r.firstIndex+r.indexCount)).map(i=>
      Array.from(mesh.positions.subarray(i*3,i*3+3)).join(",")))).sort();
}
describe("Kondratovo No. 11 observed returns",()=>{
  it.each(["near","mid","far"] as const)("leaves both archive and Panorama plans fixed, with opaque northern strips at %s",lod=>{
    const a=houseEleven.card.build({lod,heightMode:"archive"}),b=houseEleven.card.build({lod,heightMode:"panorama"});
    const A=surfaces(a),B=surfaces(b),north=(p:string)=>[14,15,16].some(i=>p.startsWith(edge(i)));
    expect(A.some(p=>p.includes(".northPaleReturn."))).toBe(false);
    expect(B.filter(p=>p.startsWith(edge(14)+"northPaleReturn."))).toHaveLength(4);
    expect(B.filter(north).some(p=>/pane|casing|\.bay\./.test(p))).toBe(false);
    expect(B.filter(p=>p.startsWith(edge(2))&&p.endsWith(".casing"))).toHaveLength(8);
    expect(B.filter(p=>p.startsWith(edge(0))&&p.endsWith(".casing"))).toHaveLength(7);
    expect(a.facts?.sourceDoorAnchors).toBe(0);
    expect(b.facts?.sourceDoorAnchors).toBe(0);
    expect(a.facts?.renderedRoofMaxM).toBe(24);
    expect(b.facts?.renderedRoofMaxM).toBe(31.5);
    const shop=(x:string)=>x.includes(".1580514924.wall.")&&x.includes(".showroom.");
    expect(points(b,shop)).toEqual(points(a,shop));
    expect(B.some(p=>p.includes(".eastObserved."))).toBe(true);
    expect(facades.stations).toHaveLength(4);
  });
});
