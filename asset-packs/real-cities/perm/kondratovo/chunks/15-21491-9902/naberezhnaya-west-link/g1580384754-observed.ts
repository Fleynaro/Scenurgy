import type {Survey,XYZ,XZ,Ink} from "../../../../../construction/observed-model";
import {crossroadsRoof} from "../../../construction/cross-gable-roof";
import {gableProfile,type GableRoof} from "../../../construction/gable-roof";
import {g1580384754Source} from "./g1580384754";

const evidence=["1408458037_648979543_23_1759224861","1408457435_648976714_23_1759224852"] as const;
const smallEvidence=["1408458753_648982878_23_1759224869","1408458037_648979543_23_1759224861"] as const;
export const ochreSlobodskayaHome={sourceGroup:"1580384754",mainPart:"1562720932",smallerPart:"6798915094",observations:evidence,
 smallObservations:smallEvidence,westEdge:2,northEdge:3} as const;
const root="kondratovo.slobNorth.g1580384754.";
const up:XYZ=[0,1,0];
const pt=(p:readonly number[]):XZ=>[p[0]!/100,p[1]!/100];
const at=(p:XZ,y:number):XYZ=>[p[0],y,p[1]];
const nrm=(x:number,z:number):XZ=>{const l=Math.hypot(x,z);return [x/l,z/l];};
const norm=(a:XZ,b:XZ,sign:number):XYZ=>{const [x,z]=nrm(sign*(b[1]-a[1]),sign*(a[0]-b[0]));return [x,0,z];};
const sign=(r:XZ[])=>Math.sign(r.reduce((a,p,i)=>a+p[0]*r[(i+1)%r.length]![1]-p[1]*r[(i+1)%r.length]![0],0));
type Bay=readonly [number,number,number,number];

/** The registered owner is substituted, not overlaid. Main and small
 * footprints and archive tops stay exactly as supplied by the existing road package.
 * The ground elevation is screened by pines; no doors or yard layout are invented. */
export function drawOchreSlobodskayaHome(s:Survey){
 let windows=0;
 for(const [j,p] of g1580384754Source.parts.entries()){
  const main=j===0, ring=p.polys[0].rings[0].map(pt),hand=sign(ring);
  const a=ring[2]!,b=ring[3]!,west=norm(a,b,hand),south=norm(ring[1]!,ring[2]!,hand);
  const id=root+"p"+p.id,ink:Ink=main?"warmBrick":"goldBrick";
  const cfg:GableRoof={sourceHeightM:p.h,ridgeM:p.h,eaveM:main?3.77:2.22,across:main?[west[0],west[2]]:[south[0],south[2]],
    approximateRangeM:[p.h-.25,p.h+.25],material:main?"brownSlateRoof":"weatheredAnthraciteRoof",stationIds:main?evidence:smallEvidence,
    atticLights:false,...(main?{crossWing:{center:.58,halfWidthM:4.65,mainHipRunM:4.3,peakM:5.82,roundedLight:s.lod!=="far"}}:{})};
  const roof=main?crossroadsRoof(cfg,ring,id,s):gableProfile(cfg,ring,id,s);
  const vertices=p.polys[0].roof;
  for(let i=0;i<vertices.length;i+=3)roof.slope(vertices.slice(i,i+3).map(i=>ring[i]!));
  for(const [i,a] of ring.entries()){
   const b=ring[(i+1)%ring.length]!,n=norm(a,b,hand);
   const name=id+".side"+i;
   s.quad(name,"reviewedCottageWalls",ink,at(a,0),at(b,0),at(b,cfg.eaveM),at(a,cfg.eaveM),n);
   roof.wall(name+".gable",a,b,main?ink:"shopWalnut",n);
   if(!main||s.lod==="far"||i!==ochreSlobodskayaHome.northEdge)continue;
   const q=(t:number,y:number,d:number):XYZ=>[a[0]+(b[0]-a[0])*t+n[0]*d,y,a[1]+(b[1]-a[1])*t+n[2]*d];
   const p=(tag:string,kind:string,ink:Ink,[lo,hi,y,h]:Bay,d:number)=>{
    s.quad(name+"."+tag,kind,ink,q(lo,y,d),q(hi,y,d),q(hi,h,d),q(lo,h,d),n);
   };
   for(const [k,[u,v,y,z]] of ([[.19,.28,2.52,3.54],[.58,.67,2.57,3.57]] as const).entries()){
    p("frame"+k,"observedNarrowJamb","shopWalnut",[u-.006,v+.006,y-.063,z+.056],.022);
    p("glass"+k,"observedNarrowAtticLight",k===1?"smokeGlass":"glass2",[u,v,y,z],.033);
    if(s.lod==="near"){
      const mid=(u+v)/2;
      p("mullion"+k,"observedMullion","shopCharcoal",[mid-.003,mid+.003,y,z],.042);
      p("sill"+k,"observedSill","sill",[u-.012,v+.012,y-.105,y-.05],.060);
    }
    windows++;
   }
  }
 }
 return {sourceHeights:2,footprintsOnly:0,windows};
}
