import type {Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import {deciduousCrown} from "../../../../../construction/multi-stem-deciduous";

/** Street-facing portion only, not a cadastral boundary: the two saved public
 * views show a low grassy shoulder by the timber attic, then drive aprons and
 * the brick-piered gate by the white gable. Hidden side/rear runs stay absent. */
export const atticFrontage = {
 owner:"x-3-z10", from:[-209.34,1029.75] as XZ, to:[-234.59,1054.41] as XZ,
 houseIds:["3115225997","1580120834"], stationSuffixes:[1759222597,1759222600],
} as const;
const a=atticFrontage.from,b=atticFrontage.to,L=Math.hypot(b[0]-a[0],b[1]-a[1]);
const u:XZ=[(b[0]-a[0])/L,(b[1]-a[1])/L],n:XZ=[u[1],-u[0]];
// Signed normal is into the public street. Keep the foot of the fence clear of the actual road triangles.
const pos=(m:number,y:number,v=0):XYZ=>[a[0]+u[0]*m+n[0]*v,y,a[1]+u[1]*m+n[1]*v];
// These are the exact western edge vertices of road 13565979, not its centerline.
const roadEdge:XZ[]=[[-192,1014.87],[-213.137,1036.182],[-227.135,1049.226],[-233.552,1056],[-238.74,1061.477]];
function shoulderWidth(m:number):number{
 const [x,,z]=pos(m,0);let best=Infinity;
 for(let i=1;i<roadEdge.length;i++){
  const p=roadEdge[i-1]!,q=roadEdge[i]!,ex=q[0]-p[0],ez=q[1]-p[1],den=n[0]*ez-n[1]*ex;
  if(Math.abs(den)<1e-8)continue;
  const dx=p[0]-x,dz=p[1]-z,t=(dx*ez-dz*ex)/den,k=(dx*n[1]-dz*n[0])/den;
  if(k>=0&&k<=1&&t>0)best=Math.min(best,t);
 }
 return Number.isFinite(best)?Math.max(.09,best-.035):.09;
}
const tag="kondratovo.kamskaya.attic-frontage.";
export function drawAtticFrontage(s:Survey,cell?:string):void{
 if(cell!==undefined&&cell!==atticFrontage.owner)return;
 const near=s.lod==="near",far=s.lod==="far";
 const box=(id:string,kind:string,ink:Parameters<Survey["box"]>[2],m:number,y:number,v:number,w:number,h:number,t:number)=>
  s.box(tag+id,kind,ink,pos(m,y,v),u,n,w,h,t);
 // Inventory by use, not a generic fence repeated around whole houses. The
 // northerly gate has its own wider leaves, solid masonry piers and a clear apron.
 const ends=[0,3.35,6.73,10.03,13.42,16.79,19.86,22.64,25.89,29.03,32.62,L];
 const masonry=[25.89,32.62];
 for(let i=1;i<ends.length;i++){
  const start=ends[i-1]!,end=ends[i]!,mid=(start+end)/2,width=end-start;
  const gate=start>=25.89&&end<=32.62,h=gate?1.67:start<16.79?1.65:1.75;
  box("sheet"+i,gate?"observedStreetGateLeaf":"observedPrivacySheet","agedBrownRibbedMetal",mid,h/2+.033,0,width-.026,h,.067);
  if(!far){
   box("fold"+i,"foldedSheetTop","agedBrownRibbedMetal",mid,h+.027,0,width-.033,.041,.09);
   if(near){
    // Shallow formed ribs, not alternating painted stripes or baked darkness.
    const count=Math.floor(width/.26);for(let j=1;j<=count;j++)box("rib"+i+"-"+j,"formedSheetRib","agedBrownRibbedMetal",start+j*width/(count+1),h/2+.031,.038,.023,h-.072,.017);
   }
  }
  if(i<ends.length-1&&!masonry.includes(end))box("joint"+i,"slimSteelFenceJoint","agedBrownRibbedMetal",end,h/2,0,.052,h+.025,.081);
 }
 for(const [i,m] of masonry.entries()){
  box("pier"+i,"observedBuffBrickGatePier","warmBrick",m,.94,0,.29,1.88,.32);
  if(!far)box("pier-cap"+i,"gatePierCoping","stone",m,1.901,0,.34,.048,.37);
 }
 // Outer shoulder width is measured relative to the signed pavement. Absence of
 // curb or markings here is intentional; the worn surface reaches the gate leaves.
 const profile=[[0,.56],[3,.71],[6,.63],[9,.77],[12,.55],[14.5,.38],[17,.06],[19.9,.04],[21.5,.39],[23,.45],[25.5,.24],[26.1,.035],[32.6,.035],[34,.29],[L,.35]] as const;
 for(let i=1;i<profile.length;i++){
  const [m0,w0]=profile[i-1]!,[m1,w1]=profile[i]!;
  const strip=(id:string,ink:"roadsideTurf"|"vergeDirtTread",v0:number,v1:number,z0:number,z1:number)=>{
   s.quad(tag+id+i,"observedUnkerbedRoadside",ink,pos(m0,.017,v0),pos(m1,.017,v1),pos(m1,.017,z1),pos(m0,.017,z0),[0,1,0]);};
  strip("shoulder","vergeDirtTread",w0,w1,shoulderWidth(m0),shoulderWidth(m1));
  if(w0>.04||w1>.04)strip("grass","roadsideTurf",.01,.01,w0,w1);
 }
 // Keep the observed leafy run behind the property line and lower than the
 // gables. It breaks just before the white house's driveway in both views.
 for(let i=0;i<5;i++){
  const m=17.1+i*1.35;
  deciduousCrown(s,tag+"hedge"+i,pos(m,1.58+.18*Math.sin(i*1.6),-1.11),[.84+.13*Math.cos(i),.64+.16*Math.cos(i),.72],i*.71,
   i%2===0?"canopyFadedOchre":"canopyOlive",far);
 }
}
