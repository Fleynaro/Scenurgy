import {Survey,type Ink,type XYZ,type XZ} from "../../../../../construction/observed-model";
import type {roughOwner} from "../../../construction/rough-owner";

const houseId="1580412174",canopyId="6763974744";
const fronts={
 [houseId]:[[679.68,-523.67],[684.76,-535.73],[673.97,-540.50],[668.89,-528.12]],
 [canopyId]:[[671.74,-519.55],[669.20,-513.20],[685.08,-507.16],[687.62,-513.51]],
} as const;
const sourcePhotos=["1408479840_649048854_23_1759225096","1408481033_649051661_23_1759225101"] as const;
export const svetlayaCornerFrontEvidence={fronts,sourcePhotos,basis:"Two public Slobodskaya frames; independent exact rings, visual estimates for roof slope, window position and the open canopy sides"} as const;
export const svetlayaCornerApproachSource={cell:"x7-z-6",sourcePhotos,road:"16017385",basis:"Only the visible apron strip and canopy-side piers; no gate or curb is drawn across the through-road",
 apron:[[693.59,-532.78],[692.34,-528.98],[698.64024,-526.13785],[700.20827,-529.91060]] as const,
 grass:[
  [[692.34,-528.98],[698.64024,-526.13785],[696.35,-520.85],[690.40,-523.48]],
  [[693.59,-532.78],[700.20827,-529.91060],[702.19,-534.87],[695.13,-537.84]],
 ] as const,
} as const;
const X=(p:XZ,y:number):XYZ=>[p[0],y,p[1]];
const blend=(a:XZ,b:XZ,t=.5):XZ=>[a[0]*(1-t)+b[0]*t,a[1]*(1-t)+b[1]*t];
const edge=(a:XZ,b:XZ)=>{
 const l=Math.hypot(b[0]-a[0],b[1]-a[1]),d:XZ=[(b[0]-a[0])/l,(b[1]-a[1])/l],out:XZ=[-d[1],d[0]],n:XYZ=[out[0],0,out[1]];
 return {l,d,out,n,pt:(u:number,y:number,v=0):XYZ=>[a[0]+u*d[0]+v*out[0],y,a[1]+u*d[1]+v*out[1]]};
};
class PublicCornerPass extends Survey {
 constructor(readonly out:Survey,readonly key:string,readonly openCanopy:boolean){super(out.lod);}
 override tri(id:string,k:string,ink:Ink,a:XYZ,b:XYZ,c:XYZ,away?:XYZ,cn?:readonly [XYZ,XYZ,XYZ]){
  if(this.openCanopy||id===this.key+".cap"||id.startsWith(this.key+".r0.w0.")||id.startsWith(this.key+".r0.w1."))return;
  this.out.tri(id,k,ink,a,b,c,away,cn);
 }
}
function cottage(s:Survey){
 const [a,b,c,d]=fronts[houseId],id="svetlayaFront."+houseId,h=8;
 const ridge=[blend(blend(a,d),blend(b,c),.34),blend(blend(a,d),blend(b,c),.71)] as const;
 const [u,v]=ridge,high=11.04,roof:Ink="brownSlateRoof";
 s.quad(id+".eastSlope","observedTallRoof",roof,X(a,h),X(b,h),X(v,high),X(u,high),[0,1,0]);
 s.quad(id+".westSlope","observedTallRoof",roof,X(d,h),X(u,high),X(v,high),X(c,h),[0,1,0]);
 s.tri(id+".northHip","observedTallRoof",roof,X(a,h),X(u,high),X(d,h),[0,1,0]);
 s.tri(id+".southHip","observedTallRoof",roof,X(b,h),X(c,h),X(v,high),[0,1,0]);
 if(s.lod!=="far")for(const [i,t] of [.36,.47].entries()){
  const point=(along:number,toward:number):XYZ=>{
   const e=blend(a,b,along),q=blend(u,v,along);
   return X(blend(e,q,toward),h+(high-h)*toward+.014);
  };
  s.quad(id+".roofLight."+i,"observedPairOfRooflights","glass3",point(t,.73),point(t+.073,.73),point(t+.073,.89),point(t,.89),[0,1,0]);
 }
 const corner=edge(a,b);
 s.box(id+".loggiaCornerMullion","observedCornerLoggiaFrame","shopCharcoal",X(b,5.485),corner.d,corner.out,.137,2.55,.137);
 for(const [i,[ra,rb]] of [[a,b],[b,c]].entries()){
  const {l,n,pt}=edge(ra!,rb!),tag=id+".publicFace."+i;
  const panel=(name:string,ink:Ink,x0:number,x1:number,y0:number,y1:number,z=0)=>
   s.quad(tag+"."+name,name,ink,pt(x0,y0,z),pt(x1,y0,z),pt(x1,y1,z),pt(x0,y1,z),n);
  panel("brickBase","deepBrick",0,l,0,.49);
  panel("honeyBrick","goldBrick",0,l,.49,h);
  panel("timberEaves","shopWalnut",0,l,h-.23,h,.033);
  // Two connected faces of the same visible glazed loggia, with a solid
  // masonry lower level. The archive owns the footprint; glazing trim is shallow.
  const [left,right]=i===0?[l*.53,l-.016]:[.015,l*.52];
  const base=4.21,top=6.76,bays=s.lod==="near"?5:s.lod==="mid"?3:1;
  panel("observedLoggiaFrame","shopCharcoal",left,right,base,top,.046);
  panel("observedDarkLoggiaSill","shopWalnut",left,right,base-.17,base,.081);
  for(let k=0;k<bays;k++){
   const w=(right-left)/bays;
   panel("observedGlazedLoggia."+k,k%2?"glass2":"smokeGlass",left+w*k+.060,left+w*(k+1)-.060,base+.070,top-.084,.063);
  }
  if(i===0)panel("streetWindow","glass2",l*.20,l*.34,1.63,2.95,.030);
  else panel("observedNarrowEntry","door",l*.33,l*.44,.47,2.34,.033);
 }
}
function canopy(s:Survey){
 const [a,b,c,d]=fronts[canopyId],id="svetlayaFront."+canopyId,y=3,r=3.37,roof="agedBrownRibbedMetal";
 const u=blend(a,b),v=blend(d,c);
 s.quad(id+".visibleRoof","observedLowCanopyRoof",roof,X(a,y),X(d,y),X(v,r),X(u,r),[0,1,0]);
 s.quad(id+".rearRoof","observedLowCanopyRoof",roof,X(b,y),X(u,r),X(v,r),X(c,y),[0,1,0]);
 s.quad(id+".longFascia","observedDarkMetalFascia","shopCharcoal",X(a,y-.15),X(d,y-.15),X(d,y),X(a,y),edge(a,d).n);
 for(const [i,[A,B]] of [[a,d],[b,c]].entries()){
  const {l,d:along,out,pt}=edge(A!,B!);
  for(const [j,t] of [.057,.34,.65,.945].entries()){
   s.box(id+".pillar."+i+"."+j,"observedCanopySupport",i===0?"warmBrick":"shopCharcoal",pt(l*t,1.433),along,out,i===0?.37:.16,2.957,i===0?.37:.16);
  }
 }
 const {l,pt,n}=edge(d,a);
 // Only a low street-side panel is visible below the daylight gap. No
 // roof-height perimeter walls or closed private-room volume are invented.
 s.quad(id+".brickScreen","observedPartialMasonryScreen","warmBrick",pt(.94,.16,-.035),pt(l-.91,.16,-.035),pt(l-.91,1.79,-.035),pt(.94,1.79,-.035),n);
}
export function placeSvetlayaCornerFront(s:Survey,id:string,owner:ReturnType<typeof roughOwner>){
 if(id!==houseId&&id!==canopyId)return undefined;
 const base=owner.placeBase(new PublicCornerPass(s,"rough"+id+".p0.d0",id===canopyId));
 if(id===houseId)cottage(s);else canopy(s);
 return base;
}
export function drawSvetlayaCornerApproach(s:Survey,activeGameCell?:string,overview=false){
 const a=svetlayaCornerApproachSource;
 if(overview||activeGameCell&&activeGameCell!==a.cell)return {aprons:0};
 const [p,q,r,t]=a.apron;
 // The asphalt strip ends at the preserved public lane, without widening it.
 s.quad("svetlayaCornerApproach.16017385","panoramaConstrainedAsphaltApron","roadWingTarmac",X(p,.016),X(q,.016),X(r,.016),X(t,.016),[0,1,0]);
 for(const [i,[j,k,m,n]] of a.grass.entries()){
  const id="svetlayaCornerApproach.verge."+i;
  s.quad(id,"observedApronSideVerge","roadsideTurf",X(j,.012),X(k,.012),X(m,.012),X(n,.012),[0,1,0]);
  if(s.lod==="far")continue;
  // The photographs show low scrub by the grass edge, but not a surveyed
  // individual plant or a row that would extend across the driveway.
  const at=blend(j,n,.64);
  for(let k=0;k<(s.lod==="near"?4:2);k++){
   const angle=2.4*k+i,dx=Math.sin(angle)*.31,dz=Math.cos(angle)*.31;
   s.rod(id+".approxShrub","photoApproximateVergeShrub",k%2?"canopyCool":"canopyOlive",
     [at[0]+dx,.17,at[1]+dz],[at[0]+dx*1.12,.69+k*.068,at[1]+dz*1.12],.42,.09,s.lod==="near"?7:5);
  }
 }
 return {aprons:1};
}
