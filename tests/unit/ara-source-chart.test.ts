import {it,expect} from "vitest";
import {composeOutfit} from "@scenurgy/asset-runtime";
import {araBinding} from "@scenurgy/characters-pack/ara-binding";
import {buildEquipmentBody} from "@scenurgy/characters-pack/equipment";
import providers from "@scenurgy/wardrobe-pack/wearables";
import {read} from "@scenurgy/characters-pack/native";

const shirt="wardrobe.ara-male-casual01-shirt";
const top=providers.find(item=>item.id===shirt);

it("maps actual drawn triangle corners onto the true post-morph fit chart on each LOD",async()=>{
 for(const lod of ["near","mid","far"]){
   const body=await buildEquipmentBody("human",{height:1.74,maturity:0,lod,fat:0.46,muscle:0.5});
   const fit=araBinding(structuredClone(body));
   const chart=body.sourceChart;
   if(!chart)throw Error("Missing equipment body chart");
   let corners=0,error=0;
   for(const mesh of body.model.meshes)for(const span of mesh.surfaces??[{part:mesh.part,indexCount:mesh.indices.length,firstIndex:0}]){
     if(!Object.hasOwn(chart.entries,span.part))continue;
     const source=fit.triangles(span.part);
     expect(source.length,span.part).toBe(span.indexCount);
     for(const [i,key] of source.entries()){
        const index=3*read(mesh.indices,i+span.firstIndex),point=fit.point(key);
        for(const j of [0,1,2] as const)error=Math.max(error,Math.abs(read(mesh.positions,index+j)-point[j]));
        corners++;
     }
   }
   expect(corners).toBe(({near:26756,mid:12400,far:4800} as Record<string,number>)[lod]! *3);
   expect(error).toBeLessThan(0.000001);
   expect(fit.skin(17975).reduce((sum,row)=>sum+row[1],0)).toBeCloseTo(1,6);
   expect(()=>fit.point(-1)).toThrow();
   expect(()=>fit.skin(19158)).toThrow();
   expect(()=>fit.triangles("invalid")).toThrow();
 }
});

it("rejects stale masks; surviving owner slices preserve every uncovered triangle and the original body",async()=>{
 if(!top?.occlusion)throw Error("Missing native source article");
 const body=await buildEquipmentBody("human",{lod:"mid"});
 const chart=body.sourceChart;
 if(!chart)throw Error("Missing chart");
 const mask=new Set(top.occlusion(body,top.defaults));
 expect(mask.size).toBeGreaterThan(0);
 const selected=[{provider:shirt}];
 const original=body.model.meshes.map(draw=>draw.indices.slice());
 const dressed=composeOutfit(body,[top],selected);
 const expected:number[]=[];
 for(const mesh of body.model.meshes){
   for(const span of mesh.surfaces??[{part:mesh.part,indexCount:mesh.indices.length,firstIndex:0}]){
     const ids=chart.entries[span.part];
     for(let k=0;k<span.indexCount;k+=3){
       if(ids&&(mask.has(read(ids,k))||mask.has(read(ids,k+1))||mask.has(read(ids,k+2))))continue;
       expected.push(...mesh.indices.subarray(span.firstIndex+k,span.firstIndex+k+3));
     }
   }
 }
 const actual=dressed.meshes.filter(draw=>!draw.part.startsWith(shirt+"/")).flatMap(draw=>[...draw.indices]);
 expect(actual.length).toBe(expected.length);
 expect(actual.every((id,i)=>expected[i]===id)).toBe(true);
 expect(expected.length).toBeLessThan(original.reduce((n,row)=>n+row.length,0));
 for(const [i,mesh] of body.model.meshes.entries())expect(mesh.indices.every((id,k)=>id===read(original,i)[k])).toBe(true);
 expect(()=>composeOutfit(body,[{...top,occlusion:()=>[chart.visibleCount]}],selected)).toThrow();
 expect(()=>composeOutfit(body,[{...top,occlusion:()=>[-1]}],selected)).toThrow();
 expect(()=>composeOutfit(body,[{...top,occlusion:()=>[NaN]}],selected)).toThrow();
});
