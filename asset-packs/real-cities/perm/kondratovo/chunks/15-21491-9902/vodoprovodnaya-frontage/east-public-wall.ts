import {type Survey,type Ink,type XYZ,type XZ} from "../../../../../construction/observed-model";

/** Five physical edge segments on the two signed fragments of 5650953967.
 * The two street-facing directions were ray-checked from the saved stations. */
export const reviewedEastFaceEvidence={
 partId:"5650953967",tile:"15/21491/9901",feature:885,
 continuation:{tile:"15/21491/9902",feature:806,run:0,edge:2},
 witnesses:["1408477979_648938640_23_1788420610","1408482043_648935862_23_1788420552","1408482946_648934488_23_1788420535"],
 streetCameras:[[677.99247,576.82371],[718.28948,604.38216],[727.23751,618.00341]],
 edges:{
  1:{bays:2,pattern:"warmGrid"},
  3:{bays:4,pattern:"warmGrid"},
  4:{bays:6,pattern:"warmToPale"},
  6:{bays:3,pattern:"palePanel"},
 },
} as const;
type Pattern=typeof reviewedEastFaceEvidence.edges[keyof typeof reviewedEastFaceEvidence.edges];
export function reviewedEastEdge(partId:string,tile:string,feature:number,run:number,k:number):Pattern|undefined{
 if(partId!==reviewedEastFaceEvidence.partId)return;
 const second=reviewedEastFaceEvidence.continuation;
 if(tile===second.tile&&feature===second.feature&&run===second.run&&k===second.edge)return reviewedEastFaceEvidence.edges[1];
 if(tile!==reviewedEastFaceEvidence.tile||feature!==reviewedEastFaceEvidence.feature||run!==1)return;
 return reviewedEastFaceEvidence.edges[k as keyof typeof reviewedEastFaceEvidence.edges];
}

/** Plan/height are passed directly from the signed shell. All recesses are
 * inside its wall plane and omitted from strict archive/whole-map overview. */
export function drawReviewedEastFace(s:Survey,key:string,origin:XYZ,u:XZ,n:XZ,len:number,top:number,preset:Pattern){
 const id=key+".reviewedEast",norm:XYZ=[n[0],0,n[1]],tan:XYZ=[u[0],0,u[1]];
 const at=(x:number,y:number,d=0):XYZ=>[origin[0]+u[0]*x-n[0]*d,y,origin[2]+u[1]*x-n[1]*d];
 const band=(name:string,ink:Ink,a:number,b:number,y:number,z:number,depth=0)=>{
  if(b-a>.0004&&z-y>.0004)s.quad(id+"."+name,name,ink,at(a,y,depth),at(b,y,depth),at(b,z,depth),at(a,z,depth),norm);
 };
 const depth=.135,base=2.86,roofBand=.29,split=(top-base-roofBand)/16;
 const l=len/preset.bays;
 const pale=(i:number)=>preset.pattern==="palePanel"||(preset.pattern==="warmToPale"&&i<2);
 const wall=(i:number):Ink=>pale(i)?"panelConcrete":"umber";
 const mids=s.lod==="mid",far=s.lod==="far";
 band("sealedBase","seamConcrete",0,len,0,base);
 band("coping","darkBrick",0,len,top-roofBand,top);
 let observedBanks=0;
 for(let i=0;i<preset.bays;i++){
  const start=l*i,end=start+l,left=start+Math.min(l*.32,(i===0||pale(i)) ? .69 : .49),right=end-Math.min(l*.28,i===preset.bays-1 ? .61 : .45);
  const pier=wall(i),frame:Ink=pale(i)?"baseGray":"deepBrick";
  // Vertical piers and light outer band continue over the entire height.
  band("wallPier",pier,start,left,base,top-roofBand);
  band("wallPier",pier,right,end,base,top-roofBand);
  // Upper openings visibly dark, lower floors partially clad. No numbered
  // signs, finished housing claim, construction lifts, or invented entrances.
  for(let f=0;f<16;f+=far?2:1){
   const bottom=base+f*split,high=bottom+split*(far?2:1);
   const p=bottom+(f<5?.62:.49),q=high-(far?.79:.37);
   const accent=f===5||f===15,head:Ink=accent?"baseGray":pier;
   const dark:Ink=f<5&&((i+f)%3!==0)?"glass2":"shopCharcoal";
   band("lowerSpandrel",pier,left,right,bottom,p);
   band("lintel",head,left,right,q,high);
   if(far){
    band("openingRead",dark,left,right,p,q,.015);observedBanks++;
    continue;
   }
   band("recessedOpening",dark,left,right,p,q,depth);
   // Close all sides from the survey wall plane to the recessed pane.
   s.quad(id+".jamb","facadeReveal",frame,at(left,p),at(left,p,depth),at(left,q,depth),at(left,q),tan);
   s.quad(id+".jamb","facadeReveal",frame,at(right,p,depth),at(right,p),at(right,q),at(right,q,depth),[-tan[0],0,-tan[2]]);
   s.quad(id+".soffit","facadeReveal",frame,at(left,q,depth),at(right,q,depth),at(right,q),at(left,q),[0,-1,0]);
   s.quad(id+".sill","facadeReveal",frame,at(left,p),at(right,p),at(right,p,depth),at(left,p,depth),[0,1,0]);
   if(!mids&&(f<5||i%3===0)){
    const c=(left+right)*.5;
    band("thinVertical",pale(i)?"zinc":"baseGray",c-.029,c+.029,p,q,depth-.008);
   }
   observedBanks++;
  }
 }
 return observedBanks;
}