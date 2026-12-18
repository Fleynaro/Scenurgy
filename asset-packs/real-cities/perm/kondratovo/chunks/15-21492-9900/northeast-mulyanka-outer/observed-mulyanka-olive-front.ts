import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";

type Wall={a:XZ;b:XZ;n:XZ;h:number};
type Finish="white"|"silver"|"olive";
export const mulyankaOliveFront={
 owner:"3786332310",part:"3445054515",tile:"15/21492/9901",record:1291,edge:1,
 width:59.59,height:27,bearing:232.6,doors:["1776261","1776260"],
 views:["1408511730_648875920_23_1758789689","1408513675_648878391_23_1758789684"],
} as const;

// Repeating bays are not used to invent paint. Each dark pair frames a
// silver run above one of the original entrances. The offsets are visual fits
// from two separate crops of the same stable physical edge.
const fields:readonly (readonly[number,number,Finish,number])[]=[
 [0,.064,"white",1],[.064,.122,"silver",4],[.122,.170,"olive",1],[.170,.284,"silver",7],
 [.284,.334,"olive",1],[.334,.411,"silver",4],[.411,.518,"white",2],[.518,.623,"silver",5],
 [.623,.673,"olive",1],[.673,.798,"silver",8],[.798,.847,"olive",1],
 [.847,.946,"silver",6],[.946,1,"white",1],
];

export function drawMulyankaOliveFront(s:Survey,owner:string,part:string,faceKey:string,w:Wall,anchors:readonly number[]){
 const e=mulyankaOliveFront;
 if(owner!==e.owner||part!==e.part||w.h!==e.height||!faceKey.endsWith(".facade."+e.edge)||anchors.length!==2)return false;
 const dx=w.b[0]-w.a[0],dz=w.b[1]-w.a[1],L=Math.hypot(dx,dz),n=w.n,az=(Math.atan2(n[0],n[1])*180/Math.PI+360)%360;
 if(Math.abs(L-e.width)>.08||Math.abs(az-e.bearing)>.28)return false;
 const tx=dx/L,tz=dz/L,N:XYZ=[n[0],0,n[1]],pre=faceKey+".oliveFront";
 const at=(u:number,y:number,d=0):XYZ=>[w.a[0]+u*tx+n[0]*d,y,w.a[1]+u*tz+n[1]*d];
 const row=(id:string,type:string,m:Ink,l:number,r:number,b:number,t:number,d=0)=>{
  if(Math.min(r-l,t-b)<.002)return;
  s.quad(pre+"."+id,type,m,at(l,b,d),at(r,b,d),at(r,t,d),at(l,t,d),N);
 };
 const far=s.lod==="far"||s.baseFacadeLod==="far",high=s.lod==="near"&&s.baseFacadeLod==="near";
 const floors=far?4:8,base=3.12,top=w.h-.205,step=(top-base)/floors;
 const intervals=[...anchors].sort((a,b)=>a-b).map(u=>[u-1.09,u+1.09] as const);
 const ordinaryGround=(label:string,ink:Ink,l:number,r:number)=>{
  let p=l,i=0;
  for(const [a,b] of intervals){
   if(b<=l||a>=r)continue;
   row(label+".low-"+i,"oliveFrontGroundPanel",ink,p,Math.min(a,r),.60,base);
   row(label+".foot-"+i,"oliveFrontConcreteBase","seamConcrete",p,Math.min(a,r),0,.60);
   p=Math.max(p,b);i++;
  }
  row(label+".end","oliveFrontGroundPanel",ink,p,r,.60,base);
  row(label+".foot-end","oliveFrontConcreteBase","seamConcrete",p,r,0,.60);
 };
 for(const [j,[lo,hi,kind,cols]] of fields.entries()){
  const l=L*lo,r=L*hi,silver=kind==="silver",nr=silver?1:cols,span=(r-l)/nr,k="bay-"+j;
  const stock:Ink=kind==="olive"?"kondratovoThreeWeatheredGreen":silver?"baseGray":"chalk";
  const type=kind==="olive"?"observedOlivePier":silver?"oliveFrontSilverApron":"oliveFrontWhitePier";
  ordinaryGround(k,stock,l,r);
  // Upper vestibule infill cuts occur on their real entrance walls; the
  // existing outer canopy, steps, ramp and glazing are drawn by the parent.
  for(let col=0;col<nr;col++){
   const h0=l+col*span,h1=h0+span,key=k+"-"+col,edge=silver?.115:Math.max(.15,(span-1.43)/2),p=h0+edge,q=h1-edge;
   row(key+".left",type,stock,h0,p,base,top);
   row(key+".right",type,stock,q,h1,base,top);
   let last=base;
   for(let j=0;j<floors;j++){
    const y=base+j*step,lo=y+step*(far?.45:.365),hi=y+step*(far?.65:silver?.846:.774),id=key+".storey-"+j;
    row(id+".apron",type,stock,p,q,last,lo);
    const lights=high?(silver?cols:2):1;
    const frame=.052,dx=(q-p)/lights;
    for(let i=0;i<lights;i++){
     const a=p+i*dx,b=a+dx,ink:Ink=silver&&(i+3*j)%7===4?"glass":"glass2";
     row(id+".pane-"+i,silver?"oliveFrontLoggiaGlass":"oliveFrontIndividualGlass",ink,a,b-(high?frame:0),lo,hi,-.027);
     if(high)row(id+".light-frame-"+i,"oliveFrontWhiteMullion","frame",b-frame,b,lo,hi,-.013);
    }
    if(!far)row(id+".sill","oliveFrontWindowSill","sill",p,q,lo,lo+.048,-.012);
    last=hi;
   }
   row(key+".infill",type,stock,p,q,last,top);
  }
  row(k+".coping","sourceRoofEdge",kind==="olive"?"weatheredGreenRoof":"fadedZincRoof",l,r,top,w.h);
 }
 for(const [i,[l,r]] of intervals.entries()){
  row("arch-way-head-"+i,"oliveFrontGroundPanel","baseGray",l,r,2.388,base);
  row("arch-way-low-"+i,"oliveFrontConcreteBase","seamConcrete",l,r,0,.379);
 }
 return true;
}
