import type {EquipmentBody, GalleryMesh, WearableProvider, GalleryValues} from "@scenurgy/asset-sdk";

type Picked={ readonly provider:WearableProvider; readonly values: GalleryValues };
type Surface=NonNullable<GalleryMesh["surfaces"]>[number];

/** @param body - Immutable retained wearer, in this exact LOD.
 * @param ordered - Independently equipped, already admitted articles.
 * @returns Skin draws with only the occluded index triplets removed.
 * Preserve all vertex buffers and expression IDs. Never apply these
 * masks to garments or lose vertices needed again after unequipping.
 */
export function occlude(body:EquipmentBody,ordered:readonly Picked[]): readonly GalleryMesh[]{
 const {sourceChart:chart,model}=body;
 if(!ordered.some(entry=>entry.provider.occlusion))return model.meshes;
 if(!chart||!Number.isSafeInteger(chart.visibleCount)||chart.visibleCount<1||chart.visibleCount>chart.points.length/3)
   throw Error("Missing fitting topology");
 const hidden=new Uint8Array(chart.visibleCount);
 let active=false;
 for(const {provider,values} of ordered){
   if(!provider.occlusion)continue;
   const mask=provider.occlusion(body,values);
   if(mask.length>chart.visibleCount)throw Error("Oversize fitting mask");
   for(const id of mask){
     if(!Number.isSafeInteger(id)||id<0||id>=hidden.length)throw Error("Unknown body source vertex");
     hidden[id]=1;
     active=true;
   }
 }
 if(!active)return model.meshes;
 return model.meshes.flatMap(mesh=>{
   const spans=mesh.surfaces??[{part:mesh.part,firstIndex:0,indexCount:mesh.indices.length}];
   if(!spans.some(s=>Object.hasOwn(chart.entries,s.part)))return [mesh];
   const indices=mesh.indices.slice();
   const surfaces:Surface[]=[];
   let first=0;
   for(const span of spans){
     const {firstIndex,indexCount,part}=span;
     const row=Object.hasOwn(chart.entries,part)?chart.entries[part]:undefined;
     if(row&&(row.length!==indexCount||row.length%3))throw Error("Stale fitting topology: "+part);
     let kept=0;
     for(let i=0;i<indexCount;i+=3){
       if(row&&(hidden[row[i]??-1]||hidden[row[i+1]??-1]||hidden[row[i+2]??-1]))continue;
       for(let k=0;k<3;k++)indices[first+kept+k]=mesh.indices[firstIndex+i+k]??0;
       kept+=3;
     }
     if(!kept)continue;
     if("slot" in span)surfaces.push({...span,firstIndex:first,indexCount:kept});
     first+=kept;
   }
   if(first===0)return [];
   if(first===indices.length)return [mesh];
   return [{...mesh,indices:indices.slice(0,first),...(mesh.surfaces?{surfaces}:{})}];
 });
}
