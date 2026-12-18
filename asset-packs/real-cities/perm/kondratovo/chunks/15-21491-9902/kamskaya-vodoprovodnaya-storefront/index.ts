import {Survey,type Ink,type XYZ,type XZ} from "../../../../../construction/observed-model";
import {vodCivicStairsFrame,vodCivicStairsCapHeight} from "../kamskaya-vodoprovodnaya-civic-stairs";
import source from "./source.json";

export const vodStorefrontSource=source;
type Bounds=[number,number,number,number];
type Poly={rings:number[][][];roof:number[];extra?:number[][]};
const apron:Record<string,Poly[]>=source.apron,landing:Record<string,Poly[]>=source.landing;
const {a:walkA,n:walkN}=vodCivicStairsFrame;
const up:XYZ=[0,1,0];
const entranceCell="x2-z2";
const prefix="kondratovo.vodStorefront.";
const lower=vodCivicStairsCapHeight,upper=source.landingM;
const data=(v:readonly number[]):XZ=>[v[0]!,v[1]!];
const frames=source.wallFrames.map(w=>{
 const a=data(w.a),b=data(w.b),n=data(w.normal),l=Math.hypot(b[0]-a[0],b[1]-a[1]);
 return {a,b,n,l,u:[(b[0]-a[0])/l,(b[1]-a[1])/l] as XZ};
});
type Frame=typeof frames[number];
const at=(f:Frame,t:number,d:number,y:number):XYZ=>[f.a[0]+f.u[0]*t+f.n[0]*d,y,f.a[1]+f.u[1]*t+f.n[1]*d];
const [stepFrame,rampFrame]=frames as [Frame,Frame];
const AW:XYZ=[stepFrame.n[0],0,stepFrame.n[1]];
const n1:XYZ=[stepFrame.u[0],0,stepFrame.u[1]],n0:XYZ=[-n1[0],0,-n1[2]];
const [sx0,sx1,inner,outer]=source.steps as [number,number,number,number];
const [rx0,rx1,back,front]=source.ramp as [number,number,number,number];

function apronPoint([e,n]:readonly number[],y:number,snapCivic=false):XYZ{
 const x=e!/100,z=n!/100;
 if(!snapCivic)return [x,y,z];
 // Quantization is centimetric on all other edges. Restore the exact
 // shared line at the raised civic walk, never drawing a coplanar overlap.
 const error=(x-walkA[0])*walkN[0]+(z-walkA[1])*walkN[1]-source.walkSideM;
 return Math.abs(error)<.014?[x-error*walkN[0],y,z-error*walkN[1]]:[x,y,z];
}
const bounds:Record<string,Bounds>={};
function bound(k:string,[x,,z]:XYZ,pad=0){
 const r=bounds[k]??[Infinity,Infinity,-Infinity,-Infinity];
 bounds[k]=[Math.min(r[0],x-pad),Math.min(r[1],z-pad),Math.max(r[2],x+pad),Math.max(r[3],z+pad)];
}
for(const [table,y,snap] of [[apron,lower,true],[landing,upper,false]] as const){
 for(const [k,polys] of Object.entries(table))for(const p of polys)for(const v of [...p.rings.flat(),...p.extra??[]])bound(k,apronPoint(v,y,snap));
}
for(const a of [rx0,rx1])for(const v of [back,front])bound(entranceCell,at(rampFrame,a,v,upper),.04);
for(const a of [sx0,sx1])for(const v of [inner,outer])bound(entranceCell,at(stepFrame,a,v,upper),.04);
export const vodStorefrontCellBounds:Readonly<Record<string,Bounds>>=Object.freeze(bounds);

/** Photographed layer over the unmodified archive, not a building, route, or
 * interior replacement. The stairs from the roadway remain separate. */
export function drawVodStorefront(s:Survey,cell?:string,overview=false,panorama=true){
 const stats={apron:0,landing:0,risers:0,rail:0,leaves:0,ramp:0};
 if(overview||!panorama)return stats;
 const ground=(table:typeof apron,kind:"apron"|"landing",y:number,ink:Ink)=>{
  for(const [k,polys] of Object.entries(table)){
   if(cell&&cell!==k)continue;
   for(const [j,g] of polys.entries()){
    const points=[...g.rings.flat(),...g.extra??[]].map(q=>apronPoint(q,y,kind==="apron"));
    for(let i=0;i<g.roof.length;i+=3)s.tri(prefix+kind+"."+k+"."+j,kind==="apron"?"shopForecourtPaving":"shopLandingConcrete",ink,points[g.roof[i]!]!,points[g.roof[i+1]!]!,points[g.roof[i+2]!]!,up);
    stats[kind]+=g.roof.length/3;
   }
  }
 };
 ground(apron,"apron",lower,"footwayLinkPaving");
 ground(landing,"landing",upper,"stone");
 if(cell&&cell!==entranceCell)return stats;
 // Fill the vertical old arch gap beneath the independently observed landing.
 for(let i=1;i<source.landingOutline.length;i++){
  const p=source.landingOutline[i-1]!,q=source.landingOutline[i]!;
  const A:XYZ=[p[0]!,lower,p[1]!],B:XYZ=[q[0]!,lower,q[1]!],C:XYZ=[q[0]!,upper,q[1]!],D:XYZ=[p[0]!,upper,p[1]!];
  // The actual curb winds clockwise in the compilation plane. Its outside is left.
  s.quad(prefix+"landingSkirt"+i,"shopLandingRetainingEdge","seamConcrete",A,B,C,D,[A[2]-B[2],0,B[0]-A[0]]);
 }
 const brace=(id:string,a:XYZ,b:XYZ,r=.026)=>{
  s.rod(prefix+id,"shopApproachGuardrail","zinc",a,b,r,r,s.lod==="near"?7:5);stats.rail++;
 };
 const rail=(f:Frame,id:string,x0:number,d0:number,y0:number,x1:number,d1:number,y1:number,q:number)=>{
  const atT=(t:number,dh:number):XYZ=>at(f,x0+(x1-x0)*t,d0+(d1-d0)*t,y0+(y1-y0)*t+dh);
  brace(id+".top",atT(0,.84),atT(1,.84),.028);
  if(s.lod!=="far")brace(id+".mid",atT(0,.49),atT(1,.49),.021);
  for(let i=0;i<=q;i++)brace(id+".post"+i,atT(i/q,0),atT(i/q,.84),.023);
 };
 const risers=4;
 for(let j=0;j<risers;j++){
  const p=outer+(inner-outer)*j/risers,q=outer+(inner-outer)*(j+1)/risers;
  const lo=lower+(upper-lower)*j/risers,hi=lower+(upper-lower)*(j+1)/risers;
  const pos=(x:number,d:number,y:number)=>at(stepFrame,x,d,y);
  s.quad(prefix+"stairs."+j+".tread","shopAccessTread","sill",pos(sx0,p,hi),pos(sx1,p,hi),pos(sx1,q,hi),pos(sx0,q,hi),up);
  s.quad(prefix+"stairs."+j+".riser","shopAccessRiser","panelConcrete",pos(sx0,p,lo),pos(sx1,p,lo),pos(sx1,p,hi),pos(sx0,p,hi),AW);
  for(const [x,normal] of [[sx0,n0],[sx1,n1]] as const)s.quad(prefix+"stairs."+j+".side"+x,"shopAccessBase","seamConcrete",pos(x,p,lower),pos(x,q,lower),pos(x,q,hi),pos(x,p,hi),normal);
  stats.risers++;
 }
 for(const [j,x] of [sx0+.08,sx1-.08].entries())rail(stepFrame,"stairs."+j+".handrail",x,outer,lower,x,inner,upper,2);
 // The photographed rail continues on the landing but leaves the stair opening clear.
 rail(stepFrame,"landing.guard.left",.43,inner-.03,upper,sx0-.04,inner-.03,upper,1);
 rail(stepFrame,"landing.guard.right",sx1+.04,inner-.03,upper,stepFrame.l-.09,inner-.03,upper,2);

 const rp=(x:number,d:number,y:number)=>at(rampFrame,x,d,y);
 s.quad(prefix+"ramp.deck","shopAccessSlope","stone",rp(rx0,back,upper),rp(rx0,front,upper),rp(rx1,front,lower),rp(rx1,back,lower),up);stats.ramp++;
 for(const [k,d] of [back,front].entries()){
  s.tri(prefix+"ramp.side"+k,"shopSlopeRetainingEdge","seamConcrete",rp(rx0,d,lower),rp(rx0,d,upper),rp(rx1,d,lower),[rampFrame.n[0]*(k?1:-1),0,rampFrame.n[1]*(k?1:-1)]);
  const d0=d+(k?-.045:.045);
  rail(rampFrame,"ramp."+k,rx0+.045,d0,upper,rx1-.065,d0,lower,s.lod==="far"?2:5);
 }
 const doorway=(f:Frame,key:string,t:number,p:Ink,w:number,bottom:number,top:number,offset:number)=>{
  s.box(prefix+key,"shopEntranceHardware",p,at(f,t,offset,(bottom+top)/2),f.u,f.n,w,top-bottom,.046);
 };
 const centre=2.745,t=upper,v=2.77;
 doorway(stepFrame,"entrance.frame",centre,"shopCharcoal",2.06,t,v,.125);
 for(const [j,x] of [centre-.47,centre+.47].entries()){
  doorway(stepFrame,"entrance.leaf"+j,x,"glass2",.83,t+.10,v-.12,.155);stats.leaves++;
  if(s.lod==="near")doorway(stepFrame,"entrance.pull"+j,centre+(j?.15:-.15),"zinc",.035,t+.82,t+1.12,.195);
 }
 return stats;
}
