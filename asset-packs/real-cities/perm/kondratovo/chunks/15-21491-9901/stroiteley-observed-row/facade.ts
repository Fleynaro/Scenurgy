import {observedCard,Survey,type Ink,type XYZ,type XZ} from "../../../../../construction/observed-model";
import {drawVerifiedPorch,type VerifiedPorch} from "./porch";
import {drawShell,type Shell} from "../northwest-residential-row/shell";

/** Distinct per-home observation; face indices refer to frozen signed wall slices. */
export interface Observation {
 readonly stationSuffixes:readonly number[];
 readonly walls:readonly (readonly [index:number,profile:"panels"|"glazed"|"open"|"mural"])[];
 readonly entrance?:readonly [source:string,east:number,north:number];
 readonly muralShift?:number;
 readonly porch?:VerifiedPorch;
}
type Wall=readonly [number,number,number,number,number,number];
function isWall(x:number[]|undefined):x is Wall & number[]{return x?.length===6;}
const face=(d:Survey,id:string,wall:Wall,offset:XZ)=>{
 const [lo,hi,x,z,X,Z]=wall,span=Math.hypot(X-x,Z-z),dx=(X-x)/span,dz=(Z-z)/span,n:XYZ=[dz,0,-dx];
 const v=(u:number,y:number,o=0):XYZ=>[x+dx*u+n[0]*o-offset[0],y,z+dz*u+n[2]*o-offset[1]];
 const rect=(tag:string,ink:Ink,a:number,b:number,c:number,e:number,o:number)=>{
  if(b-a>.01&&e-c>.01)d.quad(id+"."+tag,tag,ink,v(a,c,o),v(b,c,o),v(b,e,o),v(a,e,o),n);
 };
 return {lo,hi,x,z,span,dx,dz,n,v,rect};
};
/** Render independent painter's approximation of the observed geometric mural,
 * as muted irregular plaster polygons below actual window trim. It is not a decal copied from a photo. */
function mural(d:Survey,key:string,f:ReturnType<typeof face>,offset:number){
 const rows=[[.30,.16,.34,.11],[.73,.24,.31,.095],[.43,.37,.295,.085],[.30,.55,.215,.12],[.73,.64,.31,.10],[.48,.76,.22,.11],[.19,.86,.16,.08],[.76,.92,.16,.06]] as const;
 const inks:readonly Ink[]=["yablokovaMuralGold","mustardPanel","yablokovaMuralOlive","salmonPanel","mustardPanel","yablokovaMuralGold","yablokovaMuralOlive","mustardPanel"];
 for(const [i,[u,v,w,h]] of rows.entries()){
  const x=u+(i%2===0?offset:-offset),cy=f.lo+v*(f.hi-f.lo),xAt=(q:number)=>Math.max(.025,Math.min(.975,x+q*w))*f.span;
  const nodes=[[-.90,-.35],[-.53,-.90],[.53,-.85],[.96,-.05],[.45,.82],[-.53,.91]].map(([u0,v0])=>f.v(xAt(u0!),Math.min(f.hi-.14,Math.max(f.lo+.13,cy+v0!*h*(f.hi-f.lo))),.028+i*.001));
  for(let j=1;j<nodes.length-1;j++)d.tri(key+".mural","geometricPaint",inks[i]!,nodes[0]!,nodes[j]!,nodes[j+1]!,f.n);
 }
}
/** Add confirmed visible materials, balcony rhythms and window rows without editing
 * the signed footprint or roof. Unobserved elevations retain the base shell. */
function faceFinish(d:Survey,key:string,f:ReturnType<typeof face>,profile:Observation["walls"][number][1],shift:number){
 const {span,lo,hi,n,v,rect}=f,open=profile==="open",glazed=profile==="glazed",isMural=profile==="mural";
 rect("panelFace",open?"yablokovaMuralOutline":glazed?"stone":"chalk",0,span,lo,hi,.014);
 if(isMural)mural(d,key,f,shift);
 const pitch=3,columns=open?2:glazed?Math.max(1,Math.floor(span/2.5)):Math.max(1,Math.round(span/3.5));
 const rowCount=Math.floor((hi-lo)/pitch);
 for(let floor=0;floor<rowCount;floor++){
  const y=lo+floor*pitch;
  if(d.lod==="near")rect("panelJoint","sill",.01,span-.01,y,y+.034,.024);
  for(let i=0;i<columns;i++){
   const a=i*span/columns,b=(i+1)*span/columns,w=b-a;
   if(open){
    rect("loggiaRecess","yablokovaMuralOlive",a+.08,b-.08,y+.20,y+2.86,.044);
    const mid=(a+b)/2;
    rect("balconyDoorCasing","chalk",mid-.55,mid+.55,y+.24,y+2.52,.053);
    rect("balconyDoorGlass","skyGlass",mid-.47,mid+.47,y+.36,y+2.41,.066);
    if(d.lod!=="far")rect("balconyDoorRail","frame",mid-.48,mid+.48,y+.89,y+.939,.071);
    if(d.lod==="near")rect("balconyDoorMullion","frame",mid-.025,mid+.025,y+.36,y+2.41,.076);
    rect("loggiaRailing","yablokovaMuralOutline",a+.09,b-.09,y+.20,y+.70,.17);
    if(d.lod!=="far")d.quad(key+".balconySlab","concreteShelf","sill",v(a+.02,y+.20,.015),v(b-.02,y+.20,.015),v(b-.02,y+.20,.185),v(a+.02,y+.20,.185),[0,1,0]);
    if(d.lod==="near"){
     for(let j=1;j<7;j++){const u=a+j*w/7;rect("balconyBar","sill",u,u+.035,y+.27,y+.78,.186);}
     rect("balconyTopRail","frame",a+.045,b-.045,y+.76,y+.79,.194);
    }
    rect("loggiaDivider","chalk",a,a+.066,y+.15,y+2.88,.18);
   }else{
    const frac=glazed?.11:.26,u0=a+w*frac,u1=b-w*frac,h0=y+(glazed?1.00:1.04),h1=y+(glazed?2.54:2.31);
    if(d.lod!=="far")rect("windowSurround","frame",u0-.05,u1+.05,h0-.04,h1+.05,.065);
    rect("windowGlass",glazed?(floor%6===1?"skyGlass":"smokeGlass"):"glass3",u0,u1,h0,h1,.073);
    if(d.lod==="near")rect("mullion","frame",(u0+u1)/2-.024,(u0+u1)/2+.024,h0,h1,.079);
    if(glazed)rect("loggiaSpandrel","stone",u0-.035,u1+.035,y+.23,y+.96,.061);
   }
  }
 }
}
/** Anchor a schematic doorway apron to the separately matched source entrance.
 * We keep the original approach record; step geometry is an approximation, not a surveyed sidewalk. */
function entrance(d:Survey,key:string,data:Shell,[source,east,north]:NonNullable<Observation["entrance"]>,offset:XZ){
 const evaluated=data.walls.filter(isWall).filter(w=>w[0]===0&&Math.hypot(w[4]-w[2],w[5]-w[3])>=1.65).map(w=>{
  const f=face(d,key+".entry."+source,w,offset);
  const u=Math.max(0,Math.min(f.span,(east-f.x)*f.dx+(north-f.z)*f.dz));
  return {f,u,delta:Math.hypot(east-f.x-u*f.dx,north-f.z-u*f.dz)};
 }).sort((a,b)=>a.delta-b.delta)[0];
 if(!evaluated||evaluated.delta>1.55)return 0;
 const {f,u}=evaluated,c=Math.max(.68,Math.min(f.span-.68,u)),[a,b]=[c-.57,c+.57];
 f.rect("entranceFrame","chalk",a-.07,b+.07,.04,2.29,.040);
 f.rect("entranceDoor","door",a,b,.055,2.19,.053);
 if(d.lod!=="far"){
  const v=f.v;
  d.quad(key+".threshold","entryThreshold","courtyardPaver",v(a-.14,.065,.016),v(b+.14,.065,.016),v(b+.14,.065,.59),v(a-.14,.065,.59),[0,1,0]);
  d.quad(key+".step","entryThresholdRiser","seamConcrete",v(a-.14,.004,.59),v(b+.14,.004,.59),v(b+.14,.065,.59),v(a-.14,.065,.59),f.n);
 }
 return 1;
}
/** Build a single separately owned panorama-backed replacement; retaining its original near/mid/far shell. */
export function observedStroiteleyHouse(data:Shell,study:Observation){
 const [x,z,X,Z]=data.bounds as [number,number,number,number],center:XZ=[(x+X)/2,(z+Z)/2];
 const cell="x"+Math.floor(center[0]/96)+"-z"+Math.floor(center[1]/96),id="kondratovo.stroiteley.b"+data.id;
 function build(d:Survey,offset:XZ){
  const porch=study.porch;
  drawShell(d,porch?{...data,walls:data.walls.filter((_,i)=>i!==porch.frontWall)}:data,offset);
  if(porch){
   const front=data.walls[porch.frontWall],back=data.walls[porch.backWall];
   if(!isWall(front)||!isWall(back)||front[0]!==0||front[1]!==3||back[0]!==3)throw Error("Observed porch needs exact lower wall and upper support");
   const f=face(d,id,front,offset);
   const recess=(front[2]-back[2])*f.n[0]+(front[3]-back[3])*f.n[2];
   if(recess<2.5||recess>3.9)throw Error("Recovered porch must remain under existing slab");
   drawVerifiedPorch(d,id,f,recess,porch);
  }
  for(const [i,profile] of study.walls){
   const key=id+".face"+i,wall=data.walls[i];
   if(!isWall(wall))throw Error("Invalid signed facade wall "+key);
   faceFinish(d,key,face(d,key,wall,offset),profile,study.muralShift??0);
  }
  if(porch)return 1;
  return study.entrance?entrance(d,id,data,study.entrance,offset):0;
 }
 return {id:data.id,cell,bounds:[x-.65,z-.65,X+.65,Z+.65] as const,study,
  place:(d:Survey)=>build(d,[0,0]),
  card:observedCard("perm-kondratovo-stroiteley-"+data.id,"Кондратово · Строителей · "+data.id,"Пермь / Кондратово / Жилые дома","Видимые панели, окна и лоджии по архивным местным панорамам",lod=>{
   const d=new Survey(lod),sourceEntrances=build(d,center);return d.model({sourceGroup:data.id,panoramaReferences:study.stationSuffixes.length,sourceEntrances});
  })};
}
