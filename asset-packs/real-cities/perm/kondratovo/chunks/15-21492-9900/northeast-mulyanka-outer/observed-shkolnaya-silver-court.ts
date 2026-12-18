import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";

type Wall={a:XZ;b:XZ;n:XZ;h:number};
export const shkolnayaSilverCourt={
 owner:"4622394714",part:"4622394714",tile:"15/21492/9901",record:1313,edge:0,
 lengthM:60.42,heightM:27,bearing:142.5,
 // Primary witness was selected using the building-level /facades route.
 // The lower two corroborating views are independent saved panoramas.
 primary:"1408527723_648883983_23_1788415087",
 confirmations:["1408528079_648887724_23_1788415127","1408532298_648885107_23_1788414869"],
 visibleVestibules:[.237,.681],
 archiveEntrancesOnThisFace:0,
} as const;

// Broad off-white/silver sections, dark joints, and two narrow white
// window stacks. Intervals fit the view, not the site's survey.
const fields=[
 [0,.068,"single",1],[.068,.183,"loggia",6],[.183,.350,"loggia",8],[.350,.421,"loggia",4],
 [.421,.527,"single",2],[.527,.621,"loggia",4],[.621,.812,"loggia",9],
 [.812,.941,"loggia",6],[.941,1,"single",1],
] as const;
export function drawShkolnayaSilverCourt(s:Survey,owner:string,part:string,faceKey:string,w:Wall){
 const a=shkolnayaSilverCourt;
 if(owner!==a.owner||part!==a.part||w.h!==a.heightM||!faceKey.endsWith(".facade."+a.edge))return false;
 const dx=w.b[0]-w.a[0],dz=w.b[1]-w.a[1],L=Math.hypot(dx,dz),n=w.n,az=(Math.atan2(n[0],n[1])*180/Math.PI+360)%360;
 if(Math.abs(L-a.lengthM)>.08||Math.abs(az-a.bearing)>.28)return false;
 const tx=dx/L,tz=dz/L,N:XYZ=[n[0],0,n[1]],pre=faceKey+".silverCourt";
 const at=(u:number,y:number,d=0):XYZ=>[w.a[0]+u*tx+n[0]*d,y,w.a[1]+u*tz+n[1]*d];
 const row=(id:string,type:string,m:Ink,l:number,r:number,b:number,t:number,d=0)=>{
  if(Math.min(r-l,t-b)<.002)return;
  s.quad(pre+"."+id,type,m,at(l,b,d),at(r,b,d),at(r,t,d),at(l,t,d),N);
 };
 const far=s.lod==="far"||s.baseFacadeLod==="far",high=s.lod==="near"&&s.baseFacadeLod==="near";
 const floors=far?4:8,base=3.0,top=w.h-.19,step=(top-base)/floors;
 const lights=(key:string,type:string,u:number,v:number,lo:number,hi:number,c:number)=>{
  row(key+".glazing",type,"glass2",u,v,lo,hi,-.028);
  if(!far)row(key+".sill","silverCourtSill","sill",u,v,lo,lo+.045,-.014);
  if(high){
   row(key+".head","silverCourtFrame","frame",u,v,hi-.039,hi,-.013);
   for(let j=1;j<c;j++){
    const q=u+(v-u)*j/c;
    row(key+".light-"+j,"silverCourtFrame","frame",q-.022,q+.022,lo+.044,hi-.039,-.012);
   }
  }
 };
 for(const [j,[lo,hi,kind,columns]] of fields.entries()){
  const l=L*lo,r=L*hi,isLoggia=kind==="loggia",nr=isLoggia?1:columns,W=(r-l)/nr;
  const stock:Ink=isLoggia?"blankDrum":"chalk",label=isLoggia?"silverCourtContinuousApron":"silverCourtWhitePier";
  for(let col=0;col<nr;col++){
   const h0=l+col*W,h1=h0+W,k="stack-"+j+"-"+col,edge=isLoggia?.107:Math.max(.15,(W-1.42)/2),p=h0+edge,q=h1-edge;
   row(k+".left",label,stock,h0,p,base,top);
   row(k+".right",label,stock,q,h1,base,top);
   let last=base;
   for(let j=0;j<floors;j++){
    const y=base+j*step,begin=y+step*(far?.44:.355),end=y+step*(far?.64:isLoggia?.84:.77);
    row(k+".apron-"+j,label,stock,p,q,last,begin);
    lights(k+".floor-"+j,isLoggia?"silverCourtLoggiaGlazing":"silverCourtOrdinaryWindow",p,q,begin,end,isLoggia?columns:2);
    last=end;
   }
   row(k+".infill",label,stock,p,q,last,top);
  }
 }
 if(!far)for(const [i,f] of [.353,.623].entries())
  row("narrow-seam-"+i,"observedVerticalMetalBreak","fadedZincRoof",L*f-.048,L*f+.048,base,top,.013);
 // Keep the recessed appearance of two glazed structures without marking
 // navigable doors: the archived entrances are on the opposite wall.
 let cursor=0;
 for(const [i,f] of a.visibleVestibules.entries()){
  const u=L*f,W=1.77,l=u-W,r=u+W,depth=1.14,k="vestibule-"+i;
  row(k+".plinth","silverCourtDeepPlinth","seamConcrete",cursor,l,0,.61);
  row(k+".infill","silverCourtGroundPanels","chalk",cursor,l,.61,base);
  row(k+".base-glazing","observedSilverCourtVestibule","smokeGlass",l,r,.12,2.52,-.028);
  row(k+".threshold","silverCourtVestibuleThreshold","seamConcrete",l,r,0,.12);
  row(k+".infill-over","silverCourtGroundPanels","chalk",l,r,2.52,base);
  cursor=r;
  if(far)continue;
  const t:XZ=[tx,tz];
  s.box(pre+"."+k+".cap","silverCourtGlazedCanopy","baseGray",at(u,2.61,depth/2),t,n,2*W+.34,.15,depth);
  s.box(pre+"."+k+".sill","silverCourtGlazedThreshold","sill",at(u,.058,depth/2),t,n,2*W+.24,.115,depth);
  for(const sgn of [-1,1]){
   const v=u+sgn*(W-.03);
   s.box(pre+"."+k+".post-"+sgn,"silverCourtWhiteVestibuleFrame","frame",at(v,1.31,depth-.048),t,n,.065,2.37,.092);
   s.quad(pre+"."+k+".return-"+sgn,"silverCourtVestibuleGlassReturn","smokeGlass",
     at(v,.11,0),at(v,.11,depth-.08),at(v,2.52,depth-.08),at(v,2.52,0),[tx*sgn,0,tz*sgn]);
  }
  // The glass is part of the observed enclosure, not a passable entry.
  row(k+".public-glass","observedSilverCourtVestibule","smokeGlass",l+.04,r-.04,.115,2.53,depth-.079);
  const number=high?6:3;
  for(let q=1;q<number;q++){
   const v=l+(r-l)*q/number;
   s.box(pre+"."+k+".transom-"+q,"silverCourtWhiteVestibuleFrame","frame",at(v,1.30,depth-.036),t,n,.052,2.37,.064);
  }
 }
 row("plinth-final","silverCourtDeepPlinth","seamConcrete",cursor,L,0,.61);
 row("plinth-panels","silverCourtGroundPanels","chalk",cursor,L,.61,base);
 row("roof-edge","sourceRoofEdge","roof",0,L,top,w.h);
 return true;
}
