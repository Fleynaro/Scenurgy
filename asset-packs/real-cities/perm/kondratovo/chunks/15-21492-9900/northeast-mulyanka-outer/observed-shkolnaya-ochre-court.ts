import type {Survey,Ink,XYZ,XZ} from "../../../../../construction/observed-model";

type Wall={a:XZ;b:XZ;n:XZ;h:number};
type Mode="brown"|"loggia"|"pale";
export const shkolnayaOchreCourt={
 owner:"3892297840",part:"3892297840",tile:"15/21492/9901",record:1314,edge:1,
 bearing:323.5,width:69.49,height:27,
 station:"1408516495_648871870_23_1788413483",
 coveredConfirmation:"1408522742",
} as const;

// Projected north-facing geometry from the open courtyard, not randomized
// per floor. The long wall is a separate face from the three SE entrances.
const fields:readonly (readonly [number,number,Mode,number])[]=[
 [0,.176,"brown",2],[.176,.252,"loggia",5],[.252,.319,"pale",1],
 [.319,.406,"brown",1],[.406,.541,"pale",2],[.541,.678,"loggia",8],
 [.678,.743,"pale",1],[.743,.837,"brown",1],[.837,.948,"pale",2],[.948,1,"loggia",4],
];

export function drawShkolnayaOchreCourtFace(s:Survey,owner:string,part:string,faceKey:string,w:Wall){
 const e=shkolnayaOchreCourt;
 if(owner!==e.owner||part!==e.part||w.h!==e.height||!faceKey.endsWith(".facade."+e.edge))return false;
 const dx=w.b[0]-w.a[0],dz=w.b[1]-w.a[1],L=Math.hypot(dx,dz),bearing=(Math.atan2(w.n[0],w.n[1])*180/Math.PI+360)%360;
 if(Math.abs(L-e.width)>.08||Math.abs(bearing-e.bearing)>.28)return false;
 const nx=w.n[0],nz=w.n[1],N:XYZ=[nx,0,nz],pre=faceKey+".ochreCourt";
 const at=(u:number,y:number,d=0):XYZ=>[w.a[0]+u*dx/L+nx*d,y,w.a[1]+u*dz/L+nz*d];
 const row=(name:string,kind:string,ink:Ink,l:number,r:number,b:number,t:number,d=0)=>{
  if(Math.min(r-l,t-b)<.002)return;
  s.quad(pre+"."+name,kind,ink,at(l,b,d),at(r,b,d),at(r,t,d),at(l,t,d),N);
 };
 const far=s.lod==="far"||s.baseFacadeLod==="far",high=s.lod==="near"&&s.baseFacadeLod==="near";
 const rows=far?4:8,base=2.91,top=w.h-.19,step=(top-base)/rows;
 for(const [f,[left,right,mode,columns]] of fields.entries()){
  const a=L*left,b=L*right,W=b-a,lane=W/(mode==="loggia"?1:columns);
  const body:Ink=mode==="brown"?"umber":mode==="loggia"?"baseGray":"chalk";
  const kind=mode==="brown"?"shkolnayaCourtBrownField":mode==="loggia"?"shkolnayaCourtLoggiaCladding":"shkolnayaCourtPalePier";
  for(let col=0;col<(mode==="loggia"?1:columns);col++){
   const l=a+col*lane,r=l+lane;
   const setback=mode==="loggia"?.095:Math.max(.15,(lane-1.42)*.5),lo=l+setback,hi=r-setback,tag="field-"+f+"-"+col;
   row(tag+".jambL",kind,body,l,lo,base,top);
   row(tag+".jambR",kind,body,hi,r,base,top);
   let last=base;
   for(let j=0;j<rows;j++){
    const y=base+j*step,lower=y+step*(far?.45:.38),upper=y+step*(far?.64:mode==="loggia"?.87:.81);
    row(tag+".apron-"+j,kind,body,lo,hi,last,lower);
    const depth=-.025,glass:Ink=(j+col+f)%8===5?"glass":"glass2";
    row(tag+".glass-"+j,mode==="loggia"?"shkolnayaCourtGlazedLoggia":"shkolnayaCourtSingleWindow",glass,lo,hi,lower,upper,depth-.006);
    if(!far)row(tag+".ledge-"+j,"shkolnayaCourtSill","sill",lo,hi,lower,lower+.050,depth+.005);
    if(high){
     row(tag+".head-"+j,"shkolnayaCourtFrame","frame",lo,hi,upper-.042,upper,depth+.005);
     const lights=mode==="loggia"?columns:2;
     for(let k=1;k<lights;k++){
      const u=lo+(hi-lo)*k/lights;
      row(tag+".frame-"+j+"-"+k,"shkolnayaCourtFrame","frame",u-.023,u+.023,lower+.05,upper-.044,depth+.006);
     }
    }
    last=upper;
   }
   row(tag+".eave-infill",kind,body,lo,hi,last,top);
  }
  row("base-"+f,"shkolnayaCourtSlatePlinth","seamConcrete",a,b,0,.51);
  row("plinth-"+f,kind,body,a,b,.51,base);
 }
 row("roof-edge","sourceRoofEdge","roof",0,L,top,w.h);
 return true;
}
