import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";

type Wall={p:XZ;q:XZ;n:XZ;top:number};
export const nifantovaWestEvidence={
 owner:"5413011396",part:"5197378396",archiveHeightM:36,
 sourceAngle:[224,237],storyBands:11,
 stations:["1408525432_648865588_23_1788416970","1408524943_648867799_23_1758788866",
  "1408522963_648865351_23_1758788861","1408521197_648862936_23_1758788856"],
 // Metres along the signed wall from its southeast endpoint. Projected
 // references resolve the two glazed leaves and the colored header.
 vestibule:[20.55,29.52],vestibuleLeaves:[23.1,27.75],
 officialEntrance:false,
} as const;
// Wide ribbed loggia strips separated by narrow beige stair piers. The
// visual bay intervals are approximate fits, not changes to the archive.
const zones=[
 [0,.084,"loggia"],[.084,.148,"stair"],[.148,.281,"loggia"],
 [.281,.338,"stair"],[.338,.557,"loggia"],[.557,.613,"stair"],
 [.613,.79,"loggia"],[.79,.843,"stair"],[.843,1,"loggia"],
] as const;

/** Replace one documented elevation only; all framing remains coplanar or
 * recessed and the selected classified point at the neighboring part stays
 * under the existing Nifantova owner. No guessed street addresses or doors. */
export function drawNifantovaWestFace(s:Survey,owner:string,part:string,faceKey:string,w:Wall):boolean{
 if(owner!==nifantovaWestEvidence.owner||part!==nifantovaWestEvidence.part||w.top!==nifantovaWestEvidence.archiveHeightM)return false;
 const a=(Math.atan2(w.n[0],w.n[1])*180/Math.PI+360)%360;
 if(a<=nifantovaWestEvidence.sourceAngle[0]||a>=nifantovaWestEvidence.sourceAngle[1])return false;
 const x=w.q[0]-w.p[0],z=w.q[1]-w.p[1],L=Math.hypot(x,z);
 if(L<53||L>55)return false;
 const ux=x/L,uz=z/L,N:XYZ=[w.n[0],0,w.n[1]],pre=faceKey+".westSide";
 const at=(u:number,y:number,d=0):XYZ=>[w.p[0]+ux*u+w.n[0]*d,y,w.p[1]+uz*u+w.n[1]*d];
 const high=s.lod==="near"&&s.baseFacadeLod==="near";
 const far=s.lod==="far"||s.baseFacadeLod==="far";
 const panel=(name:string,kind:string,ink:Ink,l:number,r:number,b:number,t:number,d=0)=>{
  if(r-l<=.00001||t-b<=.00001)return;
  s.quad(pre+"."+name,kind,ink,at(l,b,d),at(r,b,d),at(r,t,d),at(l,t,d),N);
 };
 const glass=(label:string,l:number,r:number,b:number,t:number,count:number,depth:number,kin="westLoggiaGlass")=>{
  const j=.048;
  const frame:Ink=far?"sill":"frame";
  panel(label+".top","westGlazingFrame",frame,l,r,t-j,t,depth);
  panel(label+".bottom","westGlazingFrame",frame,l,r,b,b+j,depth);
  const a=b+j,q=t-j,n=(r-l-j)/count;
  for(let i=0;i<count;i++){
   const k=l+i*n,h=k+n;
   panel(label+".glass"+i,kin,(i+label.length)%7===0?"glass":"smokeGlass",k+j,h,a,q,depth-.006);
   panel(label+".mullion"+i,"westGlazingFrame",frame,k,k+j,a,q,depth);
  }
  panel(label+".last","westGlazingFrame",frame,r-j,r,b,t,depth);
 };
 const base=4.18,top=w.top-.18,step=(top-base)/nifantovaWestEvidence.storyBands;
 for(const [j,[lf,rf,mode]] of zones.entries()){
  const l=L*lf,r=L*rf,pw=r-l;
  for(let k=0;k<nifantovaWestEvidence.storyBands;k++){
   const y=base+k*step,yt=y+step,u="row-"+j+"-"+k;
   const a=y+step*.4,b=y+step*.875;
   const left=l+(mode==="stair"?pw*.20:.115),right=r-(mode==="stair"?pw*.22:.115);
   const stock:Ink=mode==="stair"?"pale":"fadedZincRoof",kind=mode==="stair"?"westBeigeStairPier":"westLoggiaCladding";
   panel(u+".apron",kind,stock,l,r,y,a);
   panel(u+".cap",kind,stock,l,r,b,yt);
   panel(u+".left",kind,stock,l,left,a,b);
   panel(u+".right",kind,stock,right,r,a,b);
   const count=mode==="stair"?(high?2:1):far?1:high?Math.max(3,Math.round((right-left)/.94)):Math.max(2,Math.round((right-left)/1.9));
   glass("band-"+j+"-"+k,left,right,a,b,count,-.026,mode==="stair"?"westStairGlazing":"westLoggiaGlass");
   // A concise highlight cadence models ribbed cladding only on the
   // directly observed entrance stack, where it is visible up close.
   if(high&&j===4){
    for(let i=1;i<Math.floor(pw/.55);i++){
     const v=l+i*.55;
     panel(u+".rib."+i,"westLoggiaRib","sill",v,v+.028,y+.07,a-.049,.003);
    }
   }
  }
 }
 const [l,r]=nifantovaWestEvidence.vestibule;
 const ordinary=(left:number,right:number)=>{
  const n=Math.max(1,Math.round((right-left)/3.45));
  for(let j=0;j<n;j++){
   const x0=left+(right-left)*j/n,x1=left+(right-left)*(j+1)/n;
   const tag="plinth-"+left+"-"+j,m=(x0+x1)/2,w=Math.min(.59,(x1-x0)*.20);
   panel(tag+".top","westSlateBase","baseGray",x0,x1,2.77,base);
   panel(tag+".bottom","westSlateBase","seamConcrete",x0,x1,0,.62);
   panel(tag+".left","westSlateBase","stone",x0,m-w,.62,2.77);
   panel(tag+".right","westSlateBase","stone",m+w,x1,.62,2.77);
   glass(tag,m-w,m+w,.62,2.77,far?1:2,-.028,"westPlinthGlazing");
  }
 };
 ordinary(0,l);ordinary(r,L);
 panel("recess-head","westSlateBase","baseGray",l,r,3.54,base);
 panel("orange-header","observedOrangeVestibuleHeader","terra",l,r,3.36,3.54);
 const depth=far?-.02:-.30;
 let cursor=l;
 for(const [i,m] of nifantovaWestEvidence.vestibuleLeaves.entries()){
  panel("recess-"+i,"westVestibuleBacking","shopCharcoal",cursor,m-.52,0,3.36,depth);
  glass("portal-"+i,m-.52,m+.52,0,2.29,1,depth,"westWitnessedVestibuleGlazing");
  panel("transom-"+i,"westVestibuleBacking","shopCharcoal",m-.52,m+.52,2.29,3.36,depth);
  cursor=m+.52;
 }
 panel("recess-right","westVestibuleBacking","shopCharcoal",cursor,r,0,3.36,depth);
 if(!far){
  s.quad(pre+".vestibule.lining.s","westVestibuleLining","shopCharcoal",at(l,0),at(l,0,depth),at(l,3.36,depth),at(l,3.36),[ux,0,uz]);
  s.quad(pre+".vestibule.lining.n","westVestibuleLining","shopCharcoal",at(r,0,depth),at(r,0),at(r,3.36),at(r,3.36,depth),[-ux,0,-uz]);
  s.quad(pre+".vestibule.soffit","westVestibuleLining","shopCharcoal",at(l,3.36),at(r,3.36),at(r,3.36,depth),at(l,3.36,depth),[0,-1,0]);
  s.quad(pre+".vestibule.floor","westVestibuleLining","seamConcrete",at(l,0,depth),at(r,0,depth),at(r,0),at(l,0),[0,1,0]);
 }
 panel("roof-coping","sourceRoofEdge","roof",0,L,top,w.top);
 return true;
}
