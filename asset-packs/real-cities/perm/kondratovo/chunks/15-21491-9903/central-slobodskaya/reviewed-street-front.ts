import {Survey,type Ink,type XYZ,type XZ} from "../../../../../construction/observed-model";
import type {roughOwner} from "../../../construction/rough-owner";
import roofMeshes from "./reviewed-roofs.json";
import {furtherCentralFronts} from "./slobodskaya-front-evidence";
import {middleSlobodskayaFronts} from "./middle-slobodskaya-evidence";
import {upperSlobodskayaFronts} from "./upper-slobodskaya-evidence";
import {firstCentralTownhouses} from "./first-central-townhouse-evidence";


export type StreetFrontWall={key:string;a:XZ;b:XZ;h:number;wall:Ink;style:"darkRibbon"|"atticRow"|"porch"|"veranda"|"quietRedWing"|"yellowPorch"|"longGlazedBay"|"hipFront"|"garageAnnex"|"steepGable"|"middleGabledEntry"|"warmGarageHip"|"middleShallowBay"|"middleBayWing"|"middleTallHip"|"upperOrchardGable"|"upperWindowStack"|"upperPortico"|"upperGarageAndSideWindow"|"centralRowFacing"|"centralRowEndGable"|"centralRowPorchWing";porchAt?:number};
type Roof={faces:number[][][];closures:number[][][];riseM:number};
const roofs:Readonly<Record<string,Readonly<Record<string,Roof>>>>=roofMeshes;
/** Key = archive part/polygon/source edge; these are original rail endpoints in ENU metres,
 * never reconstructed placements. The position of individual glazing and canopy panels is an optical estimate. */
const fronts:Readonly<Record<string,readonly StreetFrontWall[]>>={
 ...furtherCentralFronts,
 ...middleSlobodskayaFronts,
 ...upperSlobodskayaFronts,
 ...firstCentralTownhouses,
 "5518419477":[
  {key:"p0.d0.r0.w7",a:[607.84,-163.86],b:[616.41,-164.82],h:6,wall:"warmBrick",style:"darkRibbon"},
  {key:"p0.d0.r0.w1",a:[616.1,-165.77],b:[626.57,-167.04],h:6,wall:"warmBrick",style:"darkRibbon"},
  {key:"p1.d0.r0.w1",a:[603.4,-164.5],b:[607.53,-164.82],h:3,wall:"warmBrick",style:"porch"},
  {key:"p2.d0.r0.w0",a:[621.49,-164.82],b:[637.05,-167.03],h:3,wall:"warmBrick",style:"porch"},
 ],
 "1580381274":[
  {key:"p0.d0.r0.w0",a:[629.11,-138.47],b:[622.12,-137.83],h:6,wall:"honey",style:"atticRow"},
  {key:"p0.d0.r0.w2",a:[621.81,-139.10],b:[611.33,-138.15],h:6,wall:"honey",style:"atticRow",porchAt:.53},
  {key:"p0.d0.r0.w4",a:[611.33,-136.57],b:[604.03,-135.93],h:6,wall:"honey",style:"atticRow"},
  {key:"p0.d0.r0.w6",a:[604.03,-137.20],b:[593.55,-136.25],h:6,wall:"honey",style:"atticRow",porchAt:.56},
  {key:"p0.d0.r0.w10",a:[589.75,-135.93],b:[579.91,-134.98],h:6,wall:"honey",style:"atticRow"},
  {key:"p0.d0.r0.w14",a:[635.14,-142.59],b:[628.79,-141.96],h:6,wall:"honey",style:"atticRow"},
  {key:"p1.d0.r0.w0",a:[589.75,-135.93],b:[584.35,-135.3],h:8,wall:"warmBrick",style:"atticRow"},
  {key:"p1.d0.r0.w4",a:[595.14,-135.30],b:[590.06,-134.66],h:8,wall:"warmBrick",style:"atticRow"},
  {key:"p2.d0.r0.w3",a:[629.11,-141.96],b:[625.30,-141.64],h:3,wall:"honey",style:"porch",porchAt:.54},
  {key:"p2.d0.r0.w5",a:[625.61,-140.37],b:[620.54,-139.74],h:3,wall:"honey",style:"porch"},
  {key:"p3.d0.r0.w0",a:[607.52,-138.47],b:[602.76,-137.84],h:3,wall:"honey",style:"porch",porchAt:.49},
 ],
};
export const centralReviewedStreetOwners=Object.keys(fronts);
const to3=(a:number[])=>a as unknown as XYZ;
function drawFront(s:Survey,id:string,w:StreetFrontWall){
 const dx=w.b[0]-w.a[0],dz=w.b[1]-w.a[1],l=Math.hypot(dx,dz),du:XZ=[dx/l,dz/l];
 const dn:XZ=[-du[1],du[0]],n:XYZ=[dn[0],0,dn[1]],prefix=`reviewed${id}.${w.key}`;
 const p=(u:number,y:number,d=0):XYZ=>[w.a[0]+u*du[0]+d*dn[0],y,w.a[1]+u*du[1]+d*dn[1]];
 const rect=(tag:string,ink:Ink,x0:number,x1:number,y0:number,y1:number,d=0)=>{
  if(x1<=x0||y1<=y0)return;
  s.quad(prefix+"."+tag,tag,ink,p(x0,y0,d),p(x1,y0,d),p(x1,y1,d),p(x0,y1,d),n);
 };
  const plinth=w.style==="yellowPorch"?.65:.26;
 rect("observedBrick",w.style==="yellowPorch"?"deepBrick":"seamConcrete",0,l,0,plinth);
 if(w.style!=="veranda")rect("observedBrick",w.wall,0,l,plinth,w.h);
 let windows=0,entries=0;
 function panes(u:number,width:number,y0:number,y1:number,count:number,frame:Ink="door",depth=.016){
  const a=Math.max(.08,u-width/2),b=Math.min(l-.08,u+width/2);
  rect("observedWindowFrame",frame,a,b,y0,y1,depth);
  const w=(b-a)/count,near=s.lod==="near",m=near?.043:.032;
  for(let i=0;i<count;i++){
   const ink=i%3===1?"smokeGlass":i%3===2?"glass":"glass2";
   rect("observedGlass",ink,a+i*w+m,a+(i+1)*w-m,y0+m,y1-m,depth+.011);
  }
  if(near)rect("observedWindowSill","warmBand",a-.055,b+.055,y0-.035,y0+.009,.064);
  windows++;
 }
 function porch(u:number){
  const a=Math.max(.27,u-.65),b=Math.min(l-.27,u+.66);
  rect("visibleEntry", "shopCharcoal",a,b,.21,2.14,.026);
  rect("visibleEntryGlazing", "smokeGlass",a+.14,b-.14,1.10,1.94,.035);
  entries++;
  if(s.lod==="far")return;
  const ledge=prefix+".entranceCanopy",left=Math.max(.10,u-1.11),right=Math.min(l-.10,u+1.12);
  s.quad(ledge,"observedPorchCanopy","weatheredAnthraciteRoof",p(left,2.65,.018),p(right,2.65,.018),p(right,2.34,1.06),p(left,2.34,1.06),[0,1,0]);
  s.quad(ledge,"observedPorchCanopy","agedBrownRibbedMetal",p(left,2.65,.018),p(left,2.34,1.06),p(left,2.30,1.06),p(left,2.59,.018),[-du[0],0,-du[1]]);
  s.quad(ledge,"observedPorchCanopy","agedBrownRibbedMetal",p(right,2.65,.018),p(right,2.34,1.06),p(right,2.30,1.06),p(right,2.59,.018),[du[0],0,du[1]]);
  s.box(ledge,"observedPorchCanopy","agedBrownRibbedMetal",p((left+right)*.5,2.31,1.06),du,dn,right-left,.078,.069);
  if(s.lod==="near")for(const u0 of [left+.09,right-.09])s.rod(prefix+".canopyBracket","porchSupport","agedBrownRibbedMetal",p(u0,2.00,.024),p(u0,2.31,.86),.026,.018,5);
 }
 function broadGarage(u:number,width:number){
  const a=Math.max(.12,u-width/2),b=Math.min(l-.12,u+width/2);
  rect("observedGarageFrame","deepBrick",a-.05,b+.05,.16,2.18,.018);
  rect("observedGarageDoor","agedBrownRibbedMetal",a,b,.21,2.10,.027);
  if(s.lod==="near")for(let j=1;j<=4;j++)rect("observedGaragePanelJoint","shopWalnut",a,b,j*.40,j*.40+.015,.030);
 }
 function veranda(){
  const pillar=.24,span=l/3;
  rect("observedBrick",w.wall,0,l,.26,.56);
  rect("observedBrick",w.wall,0,l,3.18,w.h);
  rect("observedCreamCornice","sill",0,l,2.94,3.26,.085);
  for(let j=0;j<3;j++){
   const cx=(j+.5)*span,dx=span/2-pillar*.68;
   rect("observedCreamPillar","sill",j*span,j*span+pillar,.42,3.12,.025);
   rect("observedBrick",w.wall,j*span+pillar*.55,cx-dx,.56,2.18);
   rect("observedBrick",w.wall,cx+dx,(j+1)*span,.56,2.18);
   const steps=s.lod==="near"?9:5;
   for(let i=0;i<steps;i++){
    const a=-1+2*i/steps,b=-1+2*(i+1)/steps,u=cx+a*dx,v=cx+b*dx;
    const y=2.18+.67*Math.sqrt(Math.max(0,1-a*a)),z=2.18+.67*Math.sqrt(Math.max(0,1-b*b));
    s.quad(prefix+".verandaGlass","observedArchedGlass",i%3===1?"smokeGlass":"glass2",p(u,.56,-.075),p(v,.56,-.075),p(v,z,-.075),p(u,y,-.075),n);
    s.quad(prefix+".verandaArch","observedCreamVerandaArch","sill",p(u,y,.06),p(v,z,.06),p(v,z+.12,.06),p(u,y+.12,.06),n);
    s.quad(prefix+".verandaSpandrel","observedBrick",w.wall,p(u,y+.12),p(v,z+.12),p(v,3.18),p(u,3.18),n);
   }
   for(const du of [-.54,0,.54])rect("observedVerandaMullion","frame",cx+du*dx-.033,cx+du*dx+.033,.58,2.31,-.064);
   panes(cx,span*.52,3.86,5.25,2,"sill");windows++;
  }
  rect("observedCreamPillar","sill",l-pillar,l,.42,3.12,.025);
 }
 function polyAttic(u:number,y:number,width:number,arch:boolean){
  const verts:readonly (readonly [number,number])[]=arch?[[u-width*.50,y],[u+width*.50,y],[u+width*.42,y+.48],[u,y+.79],[u-width*.42,y+.48]]:
   [[u-width*.50,y],[u+width*.50,y],[u,y+.66]];
  for(let i=1;i+1<verts.length;i++){
   const a=verts[0]!,b=verts[i]!,c=verts[i+1]!;
   s.tri(prefix+".observedAtticOpen","observedAtticOpen","glass2",p(a[0],a[1],.035),p(b[0],b[1],.035),p(c[0],c[1],.035),n);
  }
  if(arch)rect("observedAtticMullion","shopWalnut",u-.024,u+.024,y,y+.67,.047);
  windows++;
 }
 function porchLanding(u:number,tile:Ink){
  const a=u-.77,b=u+.77;
  rect("visibleEntry","door",u-.60,u+.60,.71,2.77,.029);
  panes(u+.96,.64,1.10,2.56,1,"shopWalnut");entries++;
  if(s.lod==="far")return;
  s.box(prefix+".raisedLanding","observedEntryLanding",tile,p(u,.64,.63),du,dn,2.78,.14,1.28);
  for(let t=0;t<4;t++)s.box(prefix+".raisedStep","observedEntryStair",tile,p(u,(4-t)*.076,1.25+t*.24),du,dn,1.52,(4-t)*.152,.278);
  s.quad(prefix+".metalPorchCanopy","observedSmallPorchRoof","brownSlateRoof",p(u-1.42,3.21,.015),p(u+1.42,3.21,.015),p(u+1.42,2.91,1.31),p(u-1.42,2.91,1.31),[0,1,0]);
  for(const u1 of [a,b])s.rod(prefix+".porchHandrail","observedEntryRail","shopWalnut",p(u1,1.45,1.04),p(u1,.79,2.20),.034,.030,5);
 }
 if(w.style==="centralRowEndGable"){
  rect("observedDarkEndPlinth","deepBrick",0,l,.27,1.29,.013);
  for(const [u,start] of [[.23,1.56],[.46,1.60],[.26,3.55],[.52,3.70],[.23,5.87],[.48,6.12],[.73,5.72]] as const){
   const scale=Math.min(1,w.h/8),y0=start*scale,y1=(start+(start<2?.51:1.02))*scale;
   panes(l*u,start<2?.92:start<5?.88:.81,y0,y1,start<2?1:2,"shopWalnut");
  }
 }else if(w.style==="centralRowFacing"){
  for(const [i,t] of [ .21,.48,.77 ].entries()){
   const W=Math.min(l*.205,1.55+i*.12),y=w.h>6?4.47:3.54;
   panes(l*t,W,y,y+1.50,s.lod==="far"?2:3,"shopWalnut");
  }
  const t=w.porchAt??.3;
  porch(l*t);const g=t>.50?.19:.78;
  broadGarage(g*l,Math.min(l*.23,2.50));
  if(w.h>6)panes(l*.63,Math.min(l*.15,1.32),6.34,7.26,2,"shopWalnut");
  if(s.lod!=="far")s.box(prefix+".continuousCanopyFascia","observedCanopyFascia","agedBrownRibbedMetal",p(l*.52,3.22,.31),du,dn,l*.55,.16,.62);
 }else if(w.style==="centralRowPorchWing"){
  panes(l*.61,l*.25,1.03,2.40,2,"shopWalnut");
  const u=l*.27;rect("visibleEntry","door",u-.46,u+.46,.43,2.25,.028);entries++;
 }else if(w.style==="upperOrchardGable"){
  polyAttic(l*.51,6.53,1.01,true);
  panes(l*.35,l*.15,3.54,4.89,2,"shopWalnut");panes(l*.72,l*.12,3.25,4.63,2,"shopWalnut");
 }else if(w.style==="upperWindowStack"){
  panes(l*.31,Math.min(l*.23,1.37),w.h>7?5.36:3.26,w.h>7?6.84:4.71,2,"shopWalnut");
  if(l>8)panes(l*.67,1.25,2.4,4.02,2,"shopWalnut");
 }else if(w.style==="upperPortico"){
  rect("visibleEntry","door",l*.30,l*.72,.52,2.61,.026);entries++;
  if(s.lod!=="far"){
   s.box(prefix+".entrancePodium","photographedEntryLanding","warmBand",p(l*.5,.45,.32),du,dn,1.65,.16,.66);
   for(let j=0;j<3;j++)s.box(prefix+".entrancePodiumStep","photographedEntryStair","russet",p(l*.5,(3-j)*.079,.61+j*.23),du,dn,1.45,(3-j)*.158,.26);
  }
 }else if(w.style==="upperGarageAndSideWindow"){
  broadGarage(l*.49,Math.min(l*.58,3.19));panes(l*.44,Math.min(l*.15,1.13),3.91,5.08,2,"shopWalnut");
 }else if(w.style==="middleGabledEntry"){
  const u=l*(w.porchAt??.30);porchLanding(u,"warmBand");
  panes(l*.61,l*.13,3.64,4.96,2,"shopWalnut");panes(l*.81,l*.14,1.16,2.41,2,"shopWalnut");
  polyAttic(l*.51,6.32,1.07,true);
 }else if(w.style==="warmGarageHip"){
  rect("observedWarmRedGarage","terra",l*.65,l*.88,.28,2.39,.03);
  if(s.lod!=="far")rect("observedGarageSeparator","russet",l*.764-.016,l*.764+.016,.28,2.39,.035);
  panes(l*.77,l*.177,3.84,5.57,2,"sill");panes(l*.46,l*.172,1.80,3.19,2,"shopWalnut");panes(l*.175,l*.087,1.83,3.18,1,"shopWalnut");
 }else if(w.style==="middleShallowBay"){
  panes(l*.30,l*.12,2.98,4.23,2,"shopWalnut");panes(l*.70,l*.15,.96,2.27,2,"shopWalnut");
  polyAttic(l*.51,6.37,1.00,true);
 }else if(w.style==="middleBayWing")panes(l*.50,l*.62,1.04,2.52,3,"shopWalnut");
 else if(w.style==="middleTallHip"){
  panes(l*.36,l*.143,3.07,5.17,2,"shopWalnut");panes(l*.62,l*.146,3.13,5.18,2,"shopWalnut");
  s.box(prefix+".visibleLongEave","observedLowEave","brownSlateRoof",p(l*.5,2.80,.25),du,dn,l*.91,.15,.57);
 }else if(w.style==="veranda")veranda();
 else if(w.style==="quietRedWing")panes(l*.48,Math.min(l*.43,1.51),w.h<4?.96:3.72,w.h<4?2.16:5.19,2,"sill");
 else if(w.style==="yellowPorch"){
  if(w.porchAt!==undefined){porch(l*w.porchAt);panes(l*.29,Math.min(l*.40,2.35),1.03,2.33,2,"black");}
  else{
   for(const u of (l>9?[.20,.48,.77]:[.30,.72]))panes(u*l,Math.min(1.63,l*.23),w.h>7?5.36:3.39,w.h>7?6.72:4.76,2,"black");
   if(w.h<7){panes(l*.36,Math.min(l*.40,2.5),1.05,2.5,2,"black");
    s.box(prefix+".narrowEave","observedUpperSillShade","agedBrownRibbedMetal",p(l*.54,3.09,.26),du,dn,l*.61,.15,.57);}
  }
 }else if(w.style==="longGlazedBay"){
  rect("observedGlazedBayBacking","deepBrick",l*.30,l*.83,4.76,6.53,.031);
  panes(l*.575,l*.49,4.92,6.34,s.lod==="far"?4:8,"shopWalnut",.046);
  panes(l*.14,l*.13,3.44,4.68,2,"black");
  panes(l*.63,l*.31,1.36,2.39,4,"shopWalnut");
  broadGarage(l*.16,3.02);
  s.box(prefix+".glazedBaySill","observedGlazedBaySill","agedBrownRibbedMetal",p(l*.575,4.70,.30),du,dn,l*.54,.15,.62);
 }else if(w.style==="hipFront"){
  panes(l*.32,l*.18,1.66,2.98,2,"black");panes(l*.73,l*.17,1.70,2.92,2,"black");
  panes(l*.48,l*.16,3.60,4.99,2,"shopWalnut");
 }else if(w.style==="garageAnnex")broadGarage(l*.52,l*.72);
 else if(w.style==="steepGable"){
  panes(l*.36,l*.19,3.14,4.65,2,"shopWalnut");panes(l*.64,l*.17,3.10,4.47,2,"shopWalnut");
  const t=l*.508,ay=6.16,by=7.20,hw=.64;
  const profile:readonly (readonly [number,number])[]=[[t-hw,ay],[t+hw,ay],[t+hw,by-.43],[t+.26,by],[t-.26,by],[t-hw,by-.43]];
  for(let j=1;j+1<profile.length;j++){
   const a=profile[0]!,b=profile[j]!,c=profile[j+1]!;
   s.tri(prefix+".atticWindow","observedGableWindow","glass2",p(a[0],a[1],.035),p(b[0],b[1],.035),p(c[0],c[1],.035),n);
  }
  rect("observedAtticMullion","shopWalnut",t-.025,t+.025,ay,by,.045);windows++;
 }else if(w.style==="darkRibbon"){
  rect("observedUpperDarkPanel","shopCharcoal",l*.116,l*.876,3.55,5.08,.010);
  panes(l*.275,l*.256,3.67,4.93,2,"black");panes(l*.630,l*.266,3.67,4.93,s.lod==="far"?2:3,"black");
  if(w.key.endsWith("w7"))panes(l*.580,l*.206,1.26,2.40,2,"black");
  if(s.lod!=="far")s.rod(prefix+".drain","visibleGutterPipe","agedBrownRibbedMetal",p(.26,.26,.062),p(.26,5.96,.062),.027,.027,6);
 } else if(w.style==="atticRow"){
  // Two real window bands, unconnected to the archival helper's tessellation. Taller part
  // has an extra narrower upper bay. Window widths do not repeat exactly between source walls.
  const cols=l>8?[.19,.43,.75]:[.24,.70];
  for(const [i,t] of cols.entries()){
   panes(l*t,Math.min(l*.22,1.35+i*.09),3.29,4.53,s.lod==="far"?1:2,"shopWalnut");
   if(w.h>6)panes(l*t,Math.min(l*.20,1.18),5.41,6.51,2,"shopWalnut");
   if((w.porchAt===undefined||Math.abs(t-w.porchAt)>.22)&&i%2===0)panes(l*t,1.23,.84,2.03,2,"shopWalnut");
  }
  if(w.porchAt!==undefined)porch(l*w.porchAt);
 }else if(w.porchAt!==undefined)porch(l*w.porchAt);
 else panes(l*.53,Math.min(l*.53,3.8),1.04,2.19,s.lod==="far"?2:3,"black");
 return {windows,entries};
}

/** A local backend for these two same-owner base draws. Suppress only the explicitly
 * reviewed public walls and the caps they replace. No unreviewed face or archive/overview
 * mesh passes through this adapter. The ordinary rough owner still contributes all other geometry. */
class ReviewedPublicPlanePass extends Survey {
 constructor(readonly out:Survey,readonly dropped:ReadonlySet<string>){super(out.lod);}
 override tri(id:string,kind:string,ink:Ink,a:XYZ,b:XYZ,c:XYZ,away?:XYZ,cornerNormals?:readonly [XYZ,XYZ,XYZ]){
  if(this.dropped.has(id.split(".base.")[0]!))return;
  this.out.tri(id,kind,ink,a,b,c,away,cornerNormals);
 }
}

export function placeReviewedCentralPublicFront(s:Survey,id:string,owner:ReturnType<typeof roughOwner>){
 const houseFronts=fronts[id];
 if(!houseFronts)return owner.placeBase(s);
 const houseRoofs=roofs[id]??{};
 const ids=new Set(houseFronts.map(w=>`rough${id}.${w.key}`));
 for(const key of Object.keys(houseRoofs))ids.add(`rough${id}.${key}.cap`);
 const core=owner.placeBase(new ReviewedPublicPlanePass(s,ids));
 const material:Ink=id==="5518419477"?"shopCharcoal":id==="1580396604"||id==="1580379904"||middleSlobodskayaFronts[id]!==undefined||upperSlobodskayaFronts[id]!==undefined||firstCentralTownhouses[id]!==undefined?"brownSlateRoof":"weatheredAnthraciteRoof";
 let roofRise=0,windows=0,entries=0;
 for(const [key,r] of Object.entries(houseRoofs)){
  roofRise=Math.max(roofRise,r.riseM);
  const tag=`reviewed${id}.${key}`;
  for(const p of r.faces)s.tri(tag+".hipOrPitch","observedSlopeRoof",material,to3(p[0]!),to3(p[1]!),to3(p[2]!),[0,1,0]);
  for(const p of r.closures)s.quad(tag+".gable","observedRoofClosure",id==="1580396604"?"rust":"warmBrick",to3(p[0]!),to3(p[1]!),to3(p[2]!),to3(p[3]!),to3(p[4]!));
 }
 for(const wall of houseFronts){const n=drawFront(s,id,wall);windows+=n.windows;entries+=n.entries;}
 return {...core,reviewedFacadeCount:houseFronts.length,reviewedWindows:windows,approximateVisibleEntryCount:entries,photoRoofRiseM:roofRise};
}
