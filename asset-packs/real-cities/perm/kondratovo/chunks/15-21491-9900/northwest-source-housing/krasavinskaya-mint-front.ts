import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";

type Wall=readonly [number,number,number,number,number,number];
export const observedKrasavinskayaMintWall={
 id:"1562720954",wall:2,height:27,
 refs:[
  "2026-09-15:1408502335_648866109_23_1788409734",
  "2025-09-15:1408502067_648863913_23_1758789715",
  "2026-09-15:1408501077_648863461_23_1788409668",
  "2025-09-15:1408503880_648866305_23_1758789710",
 ] as const,
} as const;

/** The photographed northeastern wall from the real street station series.
 * The immutable old shell still supplies all wall endpoints and cap heights.
 * A shallow, chamfered balcony lip is an estimated detail (not a new shell)
 * and remains inside the building's existing owner/culling rectangle. */
export function paintKrasavinskayaMintFront(s:Survey,id:string,index:number,w:Wall,origin:XZ=[0,0]):boolean{
 if(id!==observedKrasavinskayaMintWall.id||index!==observedKrasavinskayaMintWall.wall)return false;
 const [lo,hi,x,z,X,Z]=w,[ox,oz]=origin,dx=X-x,dz=Z-z,l=Math.hypot(dx,dz),h=hi-lo;
 if(l<10||h!==observedKrasavinskayaMintWall.height)return false;
 const tx=dx/l,tz=dz/l,n:XYZ=[tz,0,-tx],k="kondratovo.krasavinskaya.mint.b"+id+".w"+index;
 const lod=s.wholeDistrictPreview?"far":s.baseFacadeLod,lift=lod==="far"?0:lod==="mid"?.18:.32;
 const p=(u:number,y:number,d=0):XYZ=>[x-ox+tx*u+tz*d,lo+y,z-oz+tz*u-tx*d];
 function rect(a:number,b:number,y0:number,y1:number,ink:Ink,kind:string,pa=0,pb=0){
  if(b-a<1e-5||y1-y0<1e-5)return;
  s.quad(k+"."+kind,kind,ink,p(a,y0,pa),p(b,y0,pb),p(b,y1,pb),p(a,y1,pa),n);
 }
 type Band=readonly [number,number,Ink,string];
 const bays=[
  [.014,.061,"window"],[.110,.190,"loggia"],[.247,.307,"window"],[.325,.390,"window"],
  [.425,.509,"loggia"],[.549,.601,"window"],[.641,.696,"window"],[.712,.796,"loggia"],
  [.833,.881,"window"],[.908,.977,"window"],
 ] as const;
 // Different panel widths preserve the characteristic asymmetry rather than
 // imposing an identical slab template. Wide glass strips get physical ends.
 const arches=bays.filter(([, ,t])=>t==="loggia").map(([a,b])=>[a*l,b*l] as const);
 const flatBand=(y0:number,y1:number,ink:Ink,tag:string,parts:readonly Band[]=[],cutLoggias=false,doorUnder=-1)=>{
  const cuts=arches.filter((_,i)=>i!==doorUnder);
  const edges=[0,l,...parts.flatMap(([a,b])=>[a,b]),...(cutLoggias?cuts.flatMap(([a,b])=>[a,b]):[])].sort((a,b)=>a-b);
  for(let i=1;i<edges.length;i++){
   const a=edges[i-1]!,b=edges[i]!,u=(a+b)*.5;
   if(cutLoggias&&cuts.some(([x,X])=>u>x&&u<X))continue;
   const hit=parts.find(([x,X])=>u>x&&u<X);
   rect(a,b,y0,y1,hit?.[2]??ink,hit?.[3]??tag);
  }
 };
 const levels=lod==="far"?3:9,pitch=h/levels,basement=.69,roofCourse=.18;
 flatBand(0,basement,"civicFoundation","mintArchiveDarkPlinth");
 function rhythm(a:number,b:number,n:number,ink:Ink,tag:string):Band[]{
  if(lod==="far")return [[a,b,ink,tag]];
  const length=(b-a)/n,bar=Math.min(.028,length*.12),spans:Band[]=[];
  for(let j=0;j<n;j++){
   const x=a+j*length,X=x+length;
   spans.push([x,x+bar,"frame","mintArchivePVCFrame"],[x+bar,X-bar,ink,tag],[X-bar,X,"frame","mintArchivePVCFrame"]);
  }
  return spans;
 }
 const curtainBays=["glass3","smokeGlass","glass3","glass","curtain","glass3"] as const;
 for(let floor=0;floor<levels;floor++){
  const y=floor*pitch,Y=y+pitch,low=floor===0?basement:y,high=floor===levels-1?Y-roofCourse:Y;
  const glazing0=y+pitch*.42,glazing1=y+pitch*.847;
  const borderTint=floor>=levels*(2/3)?[
   [.096*l,.217*l,"civicGreen","mintArchivePaintedUpperPanel"],
   [.409*l,.518*l,"civicGreen","mintArchivePaintedUpperPanel"],
  ] as const:[];
  // The mapped approach axes end close to the observed first-storey facade.
  // They inform placement of two visible dark recesses only. It adds no
  // navigable aperture, outside threshold, address or accessibility claim.
  const entries:Band[]=floor===0&&lod!=="far"?[
   [16.786-.53,16.786+.53,"shopCharcoal","mintArchiveEntryRecess"],
   [27.195-.55,27.195+.55,"shopCharcoal","mintArchiveEntryRecess"],
  ]:[];
  const windows=bays.flatMap(([a,b,t],j)=>t==="loggia"?[]:rhythm(a*l,b*l,lod==="near"?3:2,curtainBays[(floor+j)%curtainBays.length]!,"mintArchiveCasement"));
  // Dark entry and glazing windows never overlap: only use windows if their
  // complete bay doesn't cover a door visible on this floor.
  const doorUnder=entries.length>0?1:-1;
  const ordinary=windows.filter(([a,b])=>!entries.some(([x,X])=>a<X&&b>x));
  flatBand(low,glazing0,"chalk","mintArchivePanel",[...entries,...borderTint],true,doorUnder);
  flatBand(glazing0,glazing1,"chalk","mintArchivePanel",[...entries,...ordinary,...borderTint],true,doorUnder);
  flatBand(glazing1,high,"chalk","mintArchivePanel",borderTint,true);
  for(const [j,[a,b]] of arches.entries()){
   const cheek=(b-a)*.16,c=a+cheek,C=b-cheek;
   const glassInk=curtainBays[(floor*2+j)%curtainBays.length]!;
   // Three faceted strips, continuously joined to the original wall.
   for(const [u,v,du,dv] of [[a,c,0,lift],[c,C,lift,lift],[C,b,lift,0]] as const){
    if(j!==doorUnder)rect(u,v,low,glazing0,"baseGray","mintArchiveRibbedApron",du,dv);
    rect(u,v,glazing1,high,"baseGray","mintArchiveUpperApron",du,dv);
    if(j===doorUnder)continue;
    if(u!==c)rect(u,v,glazing0,glazing1,glassInk,"mintArchiveChamferGlazing",du,dv);
    else for(const [g,G,ink,tag] of rhythm(u,v,lod==="near"?7:3,glassInk,"mintArchiveLoggiaGlass"))rect(g,G,glazing0,glazing1,ink,tag,du,dv);
   }
   if(lift&&floor===0){
    const base=j===doorUnder?glazing1:basement;
    s.quad(k+".loggiaBase","mintArchiveLoggiaBase","civicFoundation",p(a,base),p(c,base,lift),p(C,base,lift),p(b,base),[0,-1,0]);
   }
   if(lift&&floor===levels-1)s.quad(k+".loggiaCap","mintArchiveLoggiaCap","baseGray",p(a,high),p(c,high,lift),p(C,high,lift),p(b,high),[0,1,0]);
  }
 }
 flatBand(h-roofCourse,h,"chalk","mintArchiveRoofCourse");
 return true;
}
