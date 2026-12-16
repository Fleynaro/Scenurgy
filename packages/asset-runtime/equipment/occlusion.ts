import type {EquipmentBody, GalleryMesh, WearableProvider, GalleryValues} from "@scenurgy/asset-sdk";

import { skinJoinPatch, type CutCell, type CutFace } from "./skin-join-patch";

type Picked={ readonly provider:WearableProvider; readonly values: GalleryValues };
type Surface=NonNullable<GalleryMesh["surfaces"]>[number];
type Face=readonly [number,number,number];
type Guard={
  readonly participants:ReadonlySet<WearableProvider>;
  keep(part:string,face:Face):boolean|readonly CutFace[];
};

/** @param body - Immutable retained wearer, in this exact LOD.
 * @param ordered - Independently equipped, already admitted articles.
 * @returns Skin draws with only the occluded index triplets removed.
 * Preserve all vertex buffers and expression IDs. Never apply these
 * masks to garments or lose vertices needed again after unequipping.
 */
export function occlude(body:EquipmentBody,ordered:readonly Picked[],guard?:Guard): readonly GalleryMesh[]{
 const {sourceChart:chart,model}=body;
 if(!ordered.some(entry=>entry.provider.occlusion))return model.meshes;
 if(!chart||!Number.isSafeInteger(chart.visibleCount)||chart.visibleCount<1||chart.visibleCount>chart.points.length/3)
   throw Error("Missing fitting topology");
 const hidden=new Uint8Array(chart.visibleCount);
 const other=guard?new Uint8Array(chart.visibleCount):undefined;
 let active=false;
 for(const {provider,values} of ordered){
   if(!provider.occlusion)continue;
   const mask=provider.occlusion(body,values);
   if(mask.length>chart.visibleCount)throw Error("Oversize fitting mask");
   for(const id of mask){
     if(!Number.isSafeInteger(id)||id<0||id>=hidden.length)throw Error("Unknown body source vertex");
     hidden[id]=1;
     if(other&&!guard?.participants.has(provider))other[id]=1;
     active=true;
   }
 }
 if(!active)return model.meshes;
 return model.meshes.flatMap(mesh=>{
   const spans=mesh.surfaces??[{part:mesh.part,firstIndex:0,indexCount:mesh.indices.length}];
   if(!spans.some(s=>Object.hasOwn(chart.entries,s.part)))return [mesh];
   const indices=mesh.indices.slice();
   const surfaces:Surface[]=[];
   const recovered:{part:string;span?:Surface;cuts:CutCell[]}[]=[];
   let first=0;
   for(const span of spans){
     const {firstIndex,indexCount,part}=span;
     const row=Object.hasOwn(chart.entries,part)?chart.entries[part]:undefined;
     if(row&&(row.length!==indexCount||row.length%3))throw Error("Stale fitting topology: "+part);
     let kept=0;
     const cuts:CutCell[]=[];
     for(let i=0;i<indexCount;i+=3){
       if(row&&(hidden[row[i]??-1]||hidden[row[i+1]??-1]||hidden[row[i+2]??-1])){
         if(!guard)continue;
         const face=[row[i]??-1,row[i+1]??-1,row[i+2]??-1] as const;
         if(face.some(id=>other?.[id]))continue;
         const intersection=guard.keep(part,face);
         if(intersection!==true){
           if(intersection)cuts.push({chart:face,cells:intersection,draw:[
             mesh.indices[firstIndex+i]??-1,mesh.indices[firstIndex+i+1]??-1,mesh.indices[firstIndex+i+2]??-1,
           ]});
           continue;
         }
       }
       for(let k=0;k<3;k++)indices[first+kept+k]=mesh.indices[firstIndex+i+k]??0;
       kept+=3;
     }
     if(cuts.length)recovered.push({part,cuts,...("slot" in span?{span}:{})});
     if(!kept)continue;
     if("slot" in span)surfaces.push({...span,firstIndex:first,indexCount:kept});
     first+=kept;
   }
   const patch=recovered.length?skinJoinPatch(mesh,recovered):undefined;
   if(first===0)return patch?[patch]:[];
   if(first===indices.length)return [mesh];
   const primary={...mesh,indices:indices.slice(0,first),...(mesh.surfaces?{surfaces}:{})};
   return patch?[primary,patch]:[primary];
 });
}
