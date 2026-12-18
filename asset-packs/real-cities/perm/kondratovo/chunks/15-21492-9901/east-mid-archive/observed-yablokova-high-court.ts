import type {Ink,Survey,XYZ} from "../../../../../construction/observed-model";
import type {BaseFacadeWall} from "../../../construction/base-facade";

export const yablokovaHighCourt={
 owner:"4622394713",part:"4622394713",tile:"15/21492/9901",record:1310,edge:3,
 lengthM:83.3286,heightM:48,bearing:232.4,
 registeredEntrances:["617885","617886","617887"],
 // Both views are of edge three. The second keeps the upper walls clear
 // but its fence hides ground details and does not prove a new doorway.
 panoramaKeys:["1408527723_648883983_23_1788415087","1408528079_648887724_23_1788415127"],
} as const;

// Measured overall wall; subdivision and depth are visual fits, not a
// new change to the original archive polygon. Three wider stacks gather
// the silver balconies before the bright narrow-section stair fields.
const panels=[
 [0,.068,"single",1],[.068,.183,"thin",4],[.183,.305,"silver",7],
 [.305,.371,"single",2],[.371,.430,"thin",4],[.430,.552,"silver",7],
 [.552,.610,"thin",4],[.610,.681,"single",2],[.681,.754,"thin",4],
 [.754,.871,"silver",7],[.871,.953,"thin",5],[.953,1,"single",1],
] as const;
export function paintYablokovaHighCourt(s:Survey,g:string,part:string,poly:number,ring:number,edge:number,w:BaseFacadeWall){
 const src=yablokovaHighCourt;
 if(g!==src.owner||part!==src.part||poly!==0||ring!==0||edge!==src.edge||w.top!==src.heightM||w.bottom!==0)return;
 const dx=w.b[0]-w.a[0],dz=w.b[1]-w.a[1],L=Math.hypot(dx,dz),n=w.outward,az=(Math.atan2(n[0],n[1])*180/Math.PI+360)%360;
 if(Math.abs(L-src.lengthM)>.08||Math.abs(az-src.bearing)>.28)return;
 if((w.entriesAt?.length??0)>0||w.entryAt!=null)return;
 const tx=dx/L,tz=dz/L,N:XYZ=[n[0],0,n[1]],pre=w.id+".highCourt";
 const P=(u:number,y:number,d=0):XYZ=>[w.a[0]+u*tx+n[0]*d,y,w.a[1]+u*tz+n[1]*d];
 const row=(id:string,type:string,m:Ink,l:number,r:number,b:number,t:number,d=0)=>{
  if(Math.min(r-l,t-b)<.002)return;
  s.quad(pre+"."+id,type,m,P(l,b,d),P(r,b,d),P(r,t,d),P(l,t,d),N);
 };
 const far=s.lod==="far"||s.baseFacadeLod==="far",high=s.lod==="near"&&s.baseFacadeLod==="near";
 const floors=far?4:s.baseFacadeLod==="mid"?12:15,base=2.94,top=w.top-.21,step=(top-base)/floors;
 let count=0;
 for(const [j,[lo,hi,kind,lights]] of panels.entries()){
  const l=L*lo,r=L*hi,silver=kind==="silver",single=kind==="single",W=r-l;
  const stock:Ink=silver?"baseGray":single?"chalk":"blankDrum";
  const label=silver?"highCourtWideLoggiaApron":single?"highCourtPaleStairPier":"highCourtShortLoggiaApron";
  const columns=single?lights:1;
  for(let col=0;col<columns;col++){
   const h0=l+col*W/columns,h1=h0+W/columns,bw=h1-h0,key="band-"+j+"-"+col;
   const setback=silver?.12:single?Math.max(.18,(bw-1.42)*.5):.21,p=h0+setback,q=h1-setback;
   row(key+".left",label,stock,h0,p,base,top);
   row(key+".right",label,stock,q,h1,base,top);
   let last=base;
   for(let j=0;j<floors;j++){
    const y=base+j*step,lo=y+step*(far?.44:.37),hi=y+step*(far?.65:silver?.832:.792),tag=key+".storey-"+j;
    row(tag+".apron",label,stock,p,q,last,lo);
    const c=high?(single?2:lights):1,di=(q-p)/c,frame=.050;
    for(let i=0;i<c;i++){
     const a=p+i*di,b=a+di,ink:Ink=(i*2+j)%8===5?"glass":"glass2";
     row(tag+".pane-"+i,single?"highCourtStairGlazing":"highCourtLoggiaGlazing",ink,a,b-(high?frame:0),lo,hi,-.027);
     if(high)row(tag+".divider-"+i,"highCourtWindowFrame","frame",b-frame,b,lo,hi,-.014);
     count++;
    }
    if(!far)row(tag+".sill","highCourtWindowSill","sill",p,q,lo,lo+.050,-.012);
    last=hi;
   }
   row(key+".final",label,stock,p,q,last,top);
  }
  row("base-"+j,"highCourtSlatyPlinth","seamConcrete",l,r,0,.62);
  // Schematic non-interactive ground panel; this is not a new entry zone.
  row("ground-"+j,label,stock,l,r,.62,base);
  row("coping-"+j,"sourceRoofEdge",silver?"fadedZincRoof":"roof",l,r,top,w.top);
 }
 if(!far)for(const [i,t] of [.178,.425,.750].entries()){
  row("shadow-"+i,"highCourtObservedVerticalBreak","seamConcrete",L*t-.062,L*t+.062,.62,top,.017);
 }
 return {windowCount:count,schematicEntrances:0};
}
