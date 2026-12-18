import type {GalleryBuilder,GalleryMesh} from "@scenurgy/asset-sdk";
import {observedCard,Survey} from "../../../construction/observed-model";
import {nativeModel} from "../native-frame";
import {areaTiles} from "./catalog.generated";
import {draftOwners} from "./draft-owners";
import {draftJobs,drawDraftJobs} from "./draft-jobs";
import {promotedGroups} from "./district";

/** @param meshes Survey-space exterior of one owner.
 * @returns A translated inspection copy only, leaving the district placement unchanged. */
function centered(meshes:readonly GalleryMesh[]):GalleryMesh[] {
  let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;
  for(const m of meshes)for(let i=0;i<m.positions.length;i+=3){
    const x=m.positions[i]!,z=m.positions[i+2]!;
    x0=Math.min(x0,x); x1=Math.max(x1,x); z0=Math.min(z0,z); z1=Math.max(z1,z);
  }
  if(!Number.isFinite(x0)||!Number.isFinite(z0))return [];
  const x=(x0+x1)/2,z=(z0+z1)/2;
  return meshes.map(m=>{
    const positions=m.positions.slice();
    for(let i=0;i<positions.length;i+=3){positions[i]=positions[i]!-x;positions[i+2]=positions[i+2]!-z;}
    return {...m,positions};
  });
}

/** Discovery uses the serialized manifest; only the selected module is drawn when a card opens.
 * These IDs are deliberately distinct from the existing photographic review catalogue. */
export const draftCards:readonly GalleryBuilder[]=draftJobs(areaTiles,draftOwners,promotedGroups).map(job=>{
  const id=job.source.id;
  const description="Черновой объект в исходном контуре. Отдельные фасады уточнены по панорамам; остальные детали предварительные.";
  return {...observedCard("perm-kondratovo-draft-"+id,"Объект "+id+" · черновик","Пермь / Кондратово / Черновые здания",description,()=>({meshes:[]})),
    build:async v=>{
      const lod=v.lod==="near"||v.lod==="far"?v.lod:"mid",s=new Survey(lod);
      await drawDraftJobs([job],s,"panorama");
      const model=s.model({sourceGroup:id,coverage:"provisional",draftAppearance:job.owner.base?"schematic-base":"retained-draft",sourceParts:job.source.parts.length});
      return nativeModel({...model,meshes:centered(model.meshes)});
    }};
});
