import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it, vi } from "vitest";
import type {GalleryMesh,GalleryModel} from "@scenurgy/asset-sdk";
import {cell} from "../../asset-packs/real-cities/perm/kondratovo/stream/provider";
const dir=resolve("asset-packs/real-cities/perm/kondratovo/stream-data/cells");
function covered(model:GalleryModel,id:string,e:number,n:number){
 const z=-n;
 const side=(a:number,b:number,c:number,d:number)=>a*d-b*c;
 for(const mesh of model.meshes)for(const range of mesh.surfaces??[]){
   if(!range.part.includes(id))continue;
   for(let i=range.firstIndex;i<range.firstIndex+range.indexCount;i+=3){const a=mesh.indices[i]!*3,b=mesh.indices[i+1]!*3,c=mesh.indices[i+2]!*3,p=mesh.positions;
     const da=side(p[b]!-p[a]!,p[b+2]!-p[a+2]!,e-p[a]!,z-p[a+2]!),
           db=side(p[c]!-p[b]!,p[c+2]!-p[b+2]!,e-p[b]!,z-p[b+2]!),
           dc=side(p[a]!-p[c]!,p[a+2]!-p[c+2]!,e-p[c]!,z-p[c+2]!);
     if((Math.min(da,db,dc)>=-.0001||Math.max(da,db,dc)<=.0001)&&(mesh.normals?.[a+1]??0)>.99)return true;
   }
 }return false;
}
it("keeps the east public street and its grass continuous at two real game-cell boundaries in native Babylon metres",async()=>{
 // Use the exact JSON asset URL emitted by Vite, with a local fixture transport instead of a server.
 const calls:string[]=[];vi.stubGlobal("fetch",async (raw:string)=>{
   const p=decodeURIComponent(new URL(raw,"http://local.invalid").pathname).split("/").at(-1)!;
   if(!/^x[234]-z-3\.json$/u.test(p))throw Error("Unexpected nonlocal cell request: "+p);
   calls.push(p);return Response.json(JSON.parse(readFileSync(resolve(dir,p),"utf8")));
 });try{
   const opts={view:"eastBlock",archiveBuildings:"on",northContext:"off",heightMode:"panorama"};
   const [left,middle,right]=await Promise.all([cell(opts,"x2-z-3","far"),cell(opts,"x3-z-3","near"),cell(opts,"x4-z-3","mid")]);
   expect(calls.sort()).toEqual(["x2-z-3.json","x3-z-3.json","x4-z-3.json"]);
   // Archive road 2293416 runs through all three cells; the two knots are 96 metres apart.
   // Samples on both sides of its dark strip include the lateral edge neighbourhood, not just a centre point.
   for(const [x,n,a,b] of [[288,-236.04,left,middle],[384,-239.83,middle,right]] as const){
     for(const lateral of [-1.1,0,1.1]){
       expect(covered(a,".f2293416.road.",x-.32,n+lateral)).toBe(true);
       expect(covered(b,".f2293416.road.",x+.32,n+lateral)).toBe(true);
     }
   }
   // Actual adjacent lawn 2073301 intersects x=288 from N=-245.91 to -239.32.
   for(const n of [-245,-243,-240]){expect(covered(left,".f2073301.green.",287.9,n)).toBe(true);expect(covered(middle,".f2073301.green.",288.1,n)).toBe(true);}
 }finally{vi.unstubAllGlobals();}
});
