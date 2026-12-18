import type {Survey,XYZ,Ink,XZ} from "../../../../../construction/observed-model";
import {multiStemDeciduous} from "../../../../../construction/multi-stem-deciduous";
import source from "./source.json";
import geometry from "./approach.generated.json";

export const sadovoeFivePublicApproachSource=source, sadovoeFivePublicApproachGeometry=geometry;
export const sadovoeFivePublicApproachCells=["x2-z-5","x3-z-5"] as const;
const entry=source.publicForecourt;
type Surface="road"|"walk"|"lawn";
const cells:Readonly<Record<string,Partial<Record<Surface,number[][][]>>>>=geometry.cells;
const inks:Readonly<Record<Surface,readonly [number,Ink,string]>>={
 road:[.029,"roadWingTarmac","photographedAsphaltMouth"],
 walk:[.049,"pavement","observedAccessibleApproachPaving"],lawn:[.016,"roadsideTurf","regionalStreetSidePlantingStrip"],
};
const key="sadovoe.no5.publicApproach", up:XYZ=[0,1,0];
const cellAt=(e:number,n:number)=>"x"+Math.floor(e/96)+"-z"+Math.floor(n/96);
const point=(p:readonly number[]):XZ=>[p[0]!,p[1]!];
function frame(a:XZ,b:XZ){
 const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz),u:XZ=[dx/l,dz/l],n:XZ=[u[1],-u[0]];
 return {l,u,n};
}
function publicRamp(s:Survey){
 // This independently witnessed longitudinal slope meets the actual existing
 // rendered landing; the source door itself is never shifted or duplicated.
 const fixed=frame(point(entry.wallEndA),point(entry.wallEndB)),{u,n}=fixed,c=point(entry.center);
 const a=.785,b=entry.towardEastLength,d=entry.outerOffset,y0=entry.upperDeck,y1=entry.lowerDeck;
 const p=(t:number,y:number,n0:number):XYZ=>[c[0]+u[0]*t+n[0]*n0,y,c[1]+u[1]*t+n[1]*n0];
 const h=(t:number)=>y0+(y1-y0)*Math.max(0,Math.min(1,(t-a)/(b-a)));
 const side:XYZ=[n[0],0,n[1]],inner:XYZ=[-n[0],0,-n[1]];
 s.quad(key+".ramp.tread","publicRampSlopingTread","sill",p(a,y0,.025),p(b,y1,.025),p(b,y1,d),p(a,y0,d),up);
 s.quad(key+".ramp.cheek","peachRampRetainingCheek","salmonPanel",p(a,.017,d),p(b,.017,d),p(b,y1,d),p(a,y0,d),side);
 s.quad(key+".ramp.rear","wallSideRampCheek","shutterBuff",p(a,.017,.025),p(b,.017,.025),p(b,y1,.025),p(a,y0,.025),inner);
 s.quad(key+".ramp.extension","stoneLandingExtension","sill",p(-.783,y0,.891),p(a,y0,.891),p(a,y0,d),p(-.783,y0,d),up);
 s.quad(key+".ramp.extensionSide","peachRaisedLandingSide","salmonPanel",p(-.783,.018,d),p(a,.018,d),p(a,y0,d),p(-.783,y0,d),side);
 // The 2023 reciprocal views show a low red fascia over two pale piers.
 // It encloses the earlier generic canopy strip at the same fixed threshold;
 // the piers sit on the approach edges, not across the sloping deck.
 const w=4.02;
 s.box(key+".portal.fascia","paintedRibbedPorchFascia","marketWarmFascia",p(-.35,2.685,1.215),u,n,w,.292,.112);
 s.box(key+".portal.roof","publicPorchCover","shutterBuff",p(-.35,2.790,.61),u,n,w,.137,1.21);
 if(s.lod==="near")for(let j=0;j<28;j++){
  const t=-.35-w*.5+.068+j*(w-.12)/27;
  s.box(key+".portal.fasciaRib","paintedVerticalFasciaFold","marketRoseFascia",p(t,2.687,1.276),u,n,.016,.280,.013);
 }
 for(const [j,t] of [-2.08,1.34].entries()){
  const yBase=j===0?.049:h(t),top=2.57;
  s.box(key+".portal.pier","roseCastPorchPier","salmonPanel",p(t,(top+yBase)/2,1.096),u,n,.236,top-yBase,.285);
  s.box(key+".portal.pierLightEdge","palePorchPierEdge","chalk",p(t-.082,(top+yBase)/2,1.241),u,n,.060,top-yBase,.012);
 }

 // Three short west-facing treads merge into the same witnessed landing.
 for(let i=0;i<3;i++){
  const t=-.785-(i+.5)*.298,H=y1+(y0-y1)*(3-i)/3;
  s.box(key+".stairs","threeConcreteApproachTreads",i===1?"stone":"sill",p(t,(H+.017)*.5,.88),u,n,.298,H-.017,1.52);
 }
 // Visual ramp and guard; no assertion of a certified accessible gradient,
 // staircase occupancy logic or public access to the building.
 const end=b-.25,start=.15,L=Math.hypot(end-start,h(end)-h(start));
 const y=.67+.066;
 s.rod(key+".ramp.top","continuousPaintedRampHandrail","zinc",p(start,h(start)+y,d-.05),p(end,h(end)+y,d-.05),.022,.022,s.lod==="near"?8:5);
 if(s.lod!=="far")s.rod(key+".ramp.mid","lowerRampHandrail","zinc",p(start,h(start)+.407,d-.05),p(end,h(end)+.407,d-.05),.016);
 const k=Math.max(2,Math.ceil(L/1.26));
 for(let i=0;i<=k;i++){
  const t=start+(end-start)*i/k;
  s.rod(key+".ramp.post","slenderRampPost","zinc",p(t,h(t)+.005,d-.05),p(t,h(t)+y,d-.05),.019,.019,s.lod==="near"?7:5);
 }
 const first=-1.60,last=-.85;
 s.rod(key+".stairs.rail","angledStairHandrail","zinc",p(first,y1+.58,d-.01),p(last,y0+.65,d-.01),.019);
 for(const t of [first,last])s.rod(key+".stairs.post","stairRailSupport","zinc",p(t,t===first?.061:y0,d-.01),p(t,t===first?y1+.58:y0+.65,d-.01),.017);
}
function lowRail(s:Survey){
 const a=point(entry.lowRail[0]!),b=point(entry.lowRail[1]!),{l,u,n}=frame(a,b),tag=key+".lawnRail";
 const at=(d:number,h:number):XYZ=>[a[0]+u[0]*d,h,a[1]+u[1]*d];
 s.box(tag+".top","lowGreenGardenRail","weatheredGreenRoof",at(l/2,.49),u,n,l,.036,.038);
 for(let i=0;i<6;i++)s.box(tag+".post","greenGardenStand","weatheredGreenRoof",at(l*i/5,.248),u,n,.042,.496,.047);
}
function curb(s:Survey){
 const a:XZ=[259.21,-416.58],b:XZ=[276.77,-417.44],{l,u,n}=frame(a,b);
 for(let j=0;j<15;j++){
  const w=l/15,t=(j+.5)*w;
  s.box(key+".curb","wornWhiteConcreteApproachCurb",j%11===5?"stone":"sill",[a[0]+u[0]*t,.053,a[1]+u[1]*t],u,n,w-.010,.106,.112);
 }
}
export function drawSadovoeFivePublicApproach(s:Survey,cell?:string){
 let triangles=0,trees=0,ramps=0;
 for(const id of cell!==undefined?[cell]:sadovoeFivePublicApproachCells){
  const piece=cells[id];if(!piece)continue;
  for(const kind of ["road","walk","lawn"] as const){
   const [height,ink,part]=inks[kind],p=(v:readonly number[]):XYZ=>[v[0]!,height,v[1]!];
   for(const [a,b,c] of piece[kind]??[])if(a&&b&&c){s.tri(key+"."+kind+"."+id,part,ink,p(a),p(b),p(c),up);triangles++;}
  }
  if(id==="x2-z-5"){publicRamp(s);lowRail(s);curb(s);ramps++;}
  for(const [i,t] of entry.trees.entries()){
   const at=point(t.at);if(cellAt(...at)!==id)continue;
   multiStemDeciduous(s,key+".tree"+i,{at,spread:point(t.crown),height:t.h,crownBase:i<2?1.05:2.1,
     stems:i===2?3:2,phase:1.55+i*.92,seed:775+i*244,drift:[-.09,.02]});
   trees++;
  }
 }
 return {triangles,trees,ramps};
}
