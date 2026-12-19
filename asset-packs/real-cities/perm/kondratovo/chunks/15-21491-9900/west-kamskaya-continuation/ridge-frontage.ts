import type {Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import {deciduousCrown} from "../../../../../construction/multi-stem-deciduous";
import source from "./link.generated.json";

export const ridgeOwner="x-3-z11";
// ENU metres: intersect eye-height rays through fence bases at two street
// stations with the mapped ground plane. These are visible frontage pieces,
// not estimated closed cadastral boundaries. The brick doors between them
// open onto an *unfenced* apron; no guessed returns into the yards.
const south:XZ[]=[[-257.27,1099.90],[-263.57,1106.60],[-268.24,1112.26],[-270.76,1115.77]];
const north:XZ[]=[[-282.89,1130.92],[-285.90,1133.79],[-287.50,1136.36]];
const apron:XZ[]=[south[south.length-1]!,[-273.24,1121.36],[-281.45,1130.79],north[0]!];
const chain=[...south,...apron.slice(1,-1),...north];
const normals=new Map<string,XZ>();
const unit=(x:number,z:number):XZ=>{const d=Math.hypot(x,z);return [x/d,z/d];};
for(let i=0;i<chain.length;i++){
 const a=chain[Math.max(0,i-1)]!,b=chain[i]!,c=chain[Math.min(chain.length-1,i+1)]!;
 const l=i?unit(b[0]-a[0],b[1]-a[1]):unit(c[0]-b[0],c[1]-b[1]);
 const r=i===chain.length-1?l:unit(c[0]-b[0],c[1]-b[1]);
 normals.set(b.join(),unit(-l[1]-r[1],l[0]+r[0]));
}
const edges=Object.values(source.cells).flat().flatMap(t=>t.map((a,i)=>[a,t[(i+1)%3]!] as const));
const key="kondratovo.kamskaya.ridge-front.";
function edgeWidth(x:number,z:number,n:XZ){
 let best=Infinity;
 for(const [a,b] of edges){
  const ex=b[0]!-a[0]!,ez=b[1]!-a[1]!,det=n[0]*ez-n[1]*ex;if(Math.abs(det)<1e-10)continue;
  const dx=a[0]!-x,dz=a[1]!-z,t=(dx*ez-dz*ex)/det,f=(dx*n[1]-dz*n[0])/det;
  if(t>0&&f>=0&&f<=1)best=Math.min(best,t);
 }
 // Clip the observed apron to its road edge and ownership cell. If an
 // archive edge is unavailable, prefer no strip to speculative pavement.
 const cellLimit=n[0]<0?(-287.97-x)/n[0]:Infinity;
 return Number.isFinite(best)?Math.max(0,Math.min(best-.09,cellLimit,8)):0;
}
export function drawRidgeFrontage(s:Survey,cell?:string):void{
 if(cell!==undefined&&cell!==ridgeOwner)return;
 const near=s.lod==="near",far=s.lod==="far";
 const run=(points:XZ[],label:string,fenced:boolean)=>{
  let offset=0;
  for(let i=1;i<points.length;i++){
   const a=points[i-1]!,b=points[i]!,len=Math.hypot(b[0]-a[0],b[1]-a[1]),u:XZ=[(b[0]-a[0])/len,(b[1]-a[1])/len],n:XZ=[-u[1],u[0]];
   const v=(t:number,y:number,d=0):XYZ=>[a[0]+u[0]*t+n[0]*d,y,a[1]+u[1]*t+n[1]*d];
   if(fenced){
    const panels=Math.ceil(len/2.5);
    for(let j=0;j<panels;j++){
     const w=len/panels,m=(j+.5)*w,k=key+label+i+"."+j,h=label==="north"?1.65:1.55;
     s.box(k+".sheet","observedRidgeSheetPanel","agedBrownRibbedMetal",v(m,h/2+.025),u,n,w-.012,h,.055);
     if(!far)s.box(k+".edge","foldedSheetTop","agedBrownRibbedMetal",v(m,h+.02),u,n,w-.015,.037,.065);
     if(near)for(let z=.15;z<w;z+=.25)s.box(k+".rib"+Math.round(z*100),"formedSheetRib","agedBrownRibbedMetal",v(j*w+z,h/2+.025,.031),u,n,.025,h-.05,.017);
    }
   }
   // The end of a gravel polygon is the start of its neighbor, including
   // breaks in the fence. Shared normal avoids gaps where the edge bends.
   const N=normals.get(a.join())!,M=normals.get(b.join())!,groundNormal=(t:number)=>unit(N[0]+(M[0]-N[0])*t/len,N[1]+(M[1]-N[1])*t/len);
   const ground=(t:number,d:number):XYZ=>{const [x,,z]=v(t,0),m=groundNormal(t);return [x+d*m[0],.024,z+d*m[1]];};
   const small=Math.ceil(len/.6),width=(t:number)=>{const [x,,z]=v(t,0);return edgeWidth(x,z,groundNormal(t));};
   for(let j=0;j<small;j++){
    const t=j*len/small,T=(j+1)*len/small,d=width(t),D=width(T);
    if(Math.min(d,D)<.02)continue;
    const bank=(m:number,w:number)=>fenced?Math.max(.015,Math.min(w-.006,(label==="north"?1.12:.70)+.25*Math.sin((m+offset)*.83))):0;
    const left=bank(t,d),right=bank(T,D);
    const strip=(name:string,stock:"roadsideTurf"|"vergeDirtTread",l:number,L:number,r:number,R:number)=>s.quad(key+label+"."+name+i+"-"+j,"observedRidgeShoulder",stock,ground(t,l),ground(T,L),ground(T,R),ground(t,r),[0,1,0]);
    if(fenced)strip("grass","roadsideTurf",0,0,left,right);
    strip("gravel","vergeDirtTread",left,right,d,D);
   }
   offset+=len;
  }
 };
 run(south,"south",true);
 run(apron,"brick-apron",false);
 run(north,"north",true);
 // Low clumps at the unpaved margins are visible from public views 2608
 // and 2612; neither the private yard interiors nor hidden trees are filled.
 const clumps:[[number,number],number,number,number][]=[
  [[-257.80,1101.80],2.42,1.02,1.2],[[-259.00,1103.05],1.53,.81,.62],
  [[-285.69,1136.07],2.43,.97,.86],[[-286.47,1137.47],2.64,.95,.94],
  [[-283.70,1134.84],2.03,.82,.79]];
 for(const [i,[[x,z],y,rx,ry]] of clumps.entries()){
  if(!far)s.rod(key+"stem"+i,"observedRidgeShrubStem","bark",[x,.05,z],[x+.09,y,z+.10],.044,.021,near?5:3);
  // Irregular low limbs read as roadside shrubs rather than small trees
  // with an isolated round ball perched high above a bare pole.
  const ink=i%2?"canopyFadedOchre":"canopyOlive";
  deciduousCrown(s,key+"shrub"+i,[x,y-.28,z],[rx,ry*1.11,rx*.85],i*1.72,ink,far);
  for(let j=0;j<(far?1:3);j++){
   const a=i*2.39+j*2.09;
   deciduousCrown(s,key+"thicket"+i+"."+j,[x+Math.sin(a)*rx*.52,y*.55+.21*Math.cos(a),z+Math.cos(a)*rx*.48],
    [rx*.69,ry*.80,rx*.57],a+1,j%2?"canopyOlive":ink,true);
  }
 }
}
