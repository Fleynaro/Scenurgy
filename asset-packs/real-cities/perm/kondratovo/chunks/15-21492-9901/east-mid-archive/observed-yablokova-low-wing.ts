import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import type {BaseFacadeWall} from "../../../construction/base-facade";

export const yablokovaLowWing={
 owner:"4622388623",part:"4622393773",tile:"15/21492/9901",record:1325,edge:3,
 width:27.362,sourceHeight:27,bearing:142.04,
 panoramaKeys:["1408529429_648893082_23_1758788929","1408528540_648892254_23_1788415599","1408526721_648895126_23_1758788941"],
} as const;

// Broad painted sheet metal bands are visually different from the few
// narrower casement columns. Body/coping remain on the surveyed wall.
const zones=[
 [0,.084,"window",1],[.084,.222,"loggia",4],[.222,.461,"loggia",6],
 [.461,.691,"loggia",7],[.691,.880,"loggia",5],[.880,1,"window",1],
] as const;
export function paintYablokovaLowWing(s:Survey,g:string,part:string,poly:number,ring:number,edge:number,w:BaseFacadeWall){
 const src=yablokovaLowWing;
 if(g!==src.owner||part!==src.part||poly!==0||ring!==0||edge!==src.edge||w.top!==src.sourceHeight||w.bottom!==0)return;
 const dx=w.b[0]-w.a[0],dz=w.b[1]-w.a[1],L=Math.hypot(dx,dz),n=w.outward,bearing=(Math.atan2(n[0],n[1])*180/Math.PI+360)%360;
 if(Math.abs(L-src.width)>.08||Math.abs(bearing-src.bearing)>.28)return;
 if((w.entriesAt?.length??0)>0||w.entryAt!=null)return;
 const tx=dx/L,tz=dz/L,N:XYZ=[n[0],0,n[1]],pre=w.id+".lowWing";
 const at=(u:number,y:number,d=0):XYZ=>[w.a[0]+u*tx+n[0]*d,y,w.a[1]+u*tz+n[1]*d];
 const row=(id:string,type:string,m:Ink,l:number,r:number,b:number,t:number,d=0)=>{
  if(Math.min(r-l,t-b)<.002)return;
  s.quad(pre+"."+id,type,m,at(l,b,d),at(r,b,d),at(r,t,d),at(l,t,d),N);
 };
 const far=s.lod==="far"||s.baseFacadeLod==="far",high=s.lod==="near"&&s.baseFacadeLod==="near";
 const floors=far?4:8,base=3.12,top=w.top-.20,step=(top-base)/floors;
 let count=0;
 const pane=(tag:string,type:string,m:Ink,l:number,r:number,b:number,t:number,d:number,n:number)=>{
  const width=(r-l)/n,pad=n>1?.058:0;
  for(let i=0;i<n;i++){
   const a=l+i*width,v=a+width,ink:Ink=type==="lowWingVisualGroundGlazing"||i%4!==2?m:"glass";
   row(tag+".pane-"+i,type,ink,a,v-pad,b,t,d);
   if(pad)row(tag+".divider-"+i,"lowWingWhiteFrame","frame",v-pad,v,b,t,d+.009);
   count++;
  }
 };
 for(const [j,[lo,hi,kind,lights]] of zones.entries()){
  const l=L*lo,r=L*hi,wide=kind==="loggia",W=r-l;
  const stock:Ink=wide?"baseGray":"chalk",label=wide?"lowWingSilverSpandrel":"lowWingPalePier";
  const pad=wide?.105:Math.max(.15,(W-1.42)*.5),p=l+pad,q=r-pad,tag="bay-"+j;
  row(tag+".left",label,stock,l,p,base,top);
  row(tag+".right",label,stock,q,r,base,top);
  let prev=base;
  for(let i=0;i<floors;i++){
   const y=base+i*step,b=y+step*(far?.45:.36),t=y+step*(far?.64:wide?.845:.78),key=tag+".row-"+i;
   row(key+".apron",label,stock,p,q,prev,b);
   pane(key,wide?"lowWingSilverGlazing":"lowWingOrdinaryGlazing","glass2",p,q,b,t,-.028,high?(wide?lights:2):1);
   if(!far)row(key+".sill","lowWingLoggiaSill","sill",p,q,b,b+.044,-.016);
   prev=t;
  }
  row(tag+".end",label,stock,p,q,prev,top);
  row(tag+".coping","sourceRoofEdge",wide&&j===3?"weatheredGreenRoof":"roof",l,r,top,w.top);
 }
 // Actual long charcoal band underlying the high loggias. The openings
 // below are visual façade panels, not access points or invented stores.
 const bays=[
  [.055,.131,.48,2.52],[.194,.281,.26,2.49],[.403,.548,.15,2.60],
  [.607,.671,.82,2.42],[.746,.829,.27,2.50],[.901,.959,.62,2.44],
 ] as const;
 let cursor=0;
 for(const [i,[ul,ur,b,t]] of bays.entries()){
  const l=L*ul,r=L*ur,tag="ground-"+i;
  row(tag+".pier","lowWingSlateGround","baseGray",cursor,l,0,2.83);
  row(tag+".base","lowWingSlateGround","seamConcrete",l,r,0,b);
  row(tag+".top","lowWingSlateGround","baseGray",l,r,t,2.83);
  pane(tag,"lowWingVisualGroundGlazing","smokeGlass",l,r,b,t,-.039,far?1:high&&i===2?6:3);
  if(!far){
   row(tag+".head","lowWingGroundFrame","frame",l,r,t-.075,t,-.017);
   row(tag+".foot","lowWingGroundFrame","frame",l,r,b,b+.075,-.017);
  }
  cursor=r;
 }
 row("ground-final","lowWingSlateGround","baseGray",cursor,L,0,2.83);
 row("charcoal-band","lowWingCharcoalFascia","shopCharcoal",0,L,2.83,base);
 if(!far){
  const u=L*.475,t:XZ=[tx,tz];
  s.box(pre+".fascia","lowWingFrontFascia","shopCharcoal",at(L*.5,2.932,.25),t,n,L,.20,.51);
  s.box(pre+".glazing-cap","lowWingGroundShallowCap","shopCharcoal",at(u,2.79,.44),t,n,4.14,.18,.89);
  const x=L*.403+.032,z=L*.548-.032;
  // The enclosure is only a visible shallow projection. Retain the
  // signed footprint and don't invent an interactive doorway.
  pane("exterior-enclosure","lowWingVisualGroundGlazing","smokeGlass",x,z,.16,2.57,.82,high?6:3);
  for(const [i,u] of [x,z].entries()){
   s.quad(pre+".glazing-return-"+i,"lowWingGlassReturn","smokeGlass",
     at(u,.16,0),at(u,.16,.82),at(u,2.57,.82),at(u,2.57,0),[tx*(i?1:-1),0,tz*(i?1:-1)]);
   s.box(pre+".frame-return-"+i,"lowWingGroundFrame","frame",at(u,1.365,.813),t,n,.065,2.42,.090);
  }
 }
 if(!far)row("vertical-seam","lowWingVerticalMetalBreak","seamConcrete",L*.460-.086,L*.460+.086,base,top,.019);
 return {windowCount:count,schematicEntrances:0};
}
