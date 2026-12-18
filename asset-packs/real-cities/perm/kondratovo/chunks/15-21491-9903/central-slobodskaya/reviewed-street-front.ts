import {Survey,type Ink,type XYZ,type XZ} from "../../../../../construction/observed-model";
import type {roughOwner} from "../../../construction/rough-owner";
import roofMeshes from "./reviewed-roofs.json";

type Kind="5518419477"|"1580381274";
type Wall={key:string;a:XZ;b:XZ;h:number;wall:Ink;style:"darkRibbon"|"atticRow"|"porch";porchAt?:number};
type Roof={faces:number[][][];closures:number[][][];riseM:number};
const roofs:Readonly<Record<Kind,Readonly<Record<string,Roof>>>>=roofMeshes;
/** Key = archive part/polygon/source edge; these are original rail endpoints in ENU metres,
 * never reconstructed placements. The position of individual glazing and canopy panels is an optical estimate. */
const fronts:Readonly<Record<Kind,readonly Wall[]>>={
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
export const centralReviewedStreetOwners=Object.keys(fronts) as Kind[];
const to3=(a:number[])=>a as unknown as XYZ;
function drawFront(s:Survey,id:Kind,w:Wall){
 const dx=w.b[0]-w.a[0],dz=w.b[1]-w.a[1],l=Math.hypot(dx,dz),du:XZ=[dx/l,dz/l];
 const dn:XZ=[-du[1],du[0]],n:XYZ=[dn[0],0,dn[1]],prefix=`reviewed${id}.${w.key}`;
 const p=(u:number,y:number,d=0):XYZ=>[w.a[0]+u*du[0]+d*dn[0],y,w.a[1]+u*du[1]+d*dn[1]];
 const rect=(tag:string,ink:Ink,x0:number,x1:number,y0:number,y1:number,d=0)=>{
  if(x1<=x0||y1<=y0)return;
  s.quad(prefix+"."+tag,tag,ink,p(x0,y0,d),p(x1,y0,d),p(x1,y1,d),p(x0,y1,d),n);
 };
 rect("observedBrick","seamConcrete",0,l,0,.26);
 rect("observedBrick",w.wall,0,l,.26,w.h);
 let windows=0,entries=0;
 function panes(u:number,width:number,y0:number,y1:number,count:number,frame:Ink="door"){
  const a=Math.max(.08,u-width/2),b=Math.min(l-.08,u+width/2);
  rect("observedWindowFrame",frame,a,b,y0,y1,.016);
  const w=(b-a)/count,near=s.lod==="near",m=near?.043:.032;
  for(let i=0;i<count;i++){
   const ink=i%3===1?"smokeGlass":i%3===2?"glass":"glass2";
   rect("observedGlass",ink,a+i*w+m,a+(i+1)*w-m,y0+m,y1-m,.027);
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
 if(w.style==="darkRibbon"){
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
 if(id!=="5518419477"&&id!=="1580381274")return owner.placeBase(s);
 const ids=new Set(fronts[id].map(w=>`rough${id}.${w.key}`));
 for(const key of Object.keys(roofs[id]))ids.add(`rough${id}.${key}.cap`);
 const core=owner.placeBase(new ReviewedPublicPlanePass(s,ids));
 const material:Ink=id==="5518419477"?"shopCharcoal":"weatheredAnthraciteRoof";
 let roofRise=0,windows=0,entries=0;
 for(const [key,r] of Object.entries(roofs[id])){
  roofRise=Math.max(roofRise,r.riseM);
  const tag=`reviewed${id}.${key}`;
  for(const p of r.faces)s.tri(tag+".hipOrPitch","observedSlopeRoof",material,to3(p[0]!),to3(p[1]!),to3(p[2]!),[0,1,0]);
  for(const p of r.closures)s.quad(tag+".gable","observedRoofClosure","warmBrick",to3(p[0]!),to3(p[1]!),to3(p[2]!),to3(p[3]!),to3(p[4]!));
 }
 for(const wall of fronts[id]){const n=drawFront(s,id,wall);windows+=n.windows;entries+=n.entries;}
 return {...core,reviewedFacadeCount:fronts[id].length,reviewedWindows:windows,approximateVisibleEntryCount:entries,photoRoofRiseM:roofRise};
}
