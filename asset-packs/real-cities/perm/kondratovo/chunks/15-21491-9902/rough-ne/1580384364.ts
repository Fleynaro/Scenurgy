import sourceCell from "../../../stream-data/cells/x4-z1.json";
import {roughNortheast} from "../../../rough-ne/shell";
import {Survey,type XYZ,type XZ,type Ink} from "../../../../../construction/observed-model";
import exterior from "./1580384364.exterior.json";

/** This owner is a three-view exterior refinement, not a reconstruction of
 * the enclosed grounds. Each of the five surveyed parts remains separate. */
const base=roughNortheast(sourceCell,{
 id:"1580384364",class:"mixed",boundary:"border",numbers:["30","31"],residentialParts:["1580394884","6985987590","6985987830"],
 photo:"cream-gable",stations:["1408457435_648976714_23_1759224852","1408458037_648979543_23_1759224861","1408456803_648973817_23_1759224846"],
});
export const slobodskayaThirtyExterior=exterior;
const main="1580394884", upper="6985987590",porch="6985987730",wing="6985987830",remote="6985987900";
const root="kondratovo.ne.1580384364.";
const up:XYZ=[0,1,0];
const geometries=Object.fromEntries(base.source.parts.map(p=>[p.id,p.polys[0]!.rings[0]!.map(q=>[q[0]/100,q[1]/100] as XZ)]));
const all=Object.values(geometries).flat(),center:XZ=[
 (Math.min(...all.map(p=>p[0]))+Math.max(...all.map(p=>p[0])))/2,
 (Math.min(...all.map(p=>p[1]))+Math.max(...all.map(p=>p[1])))/2];
const wallSign=(r:XZ[])=>Math.sign(r.reduce((sum,p,i)=>{const q=r[(i+1)%r.length]!;return sum+p[0]*q[1]-p[1]*q[0];},0));
type Bay=readonly [number,number,number,number,number];
const facade:Readonly<Record<number,readonly Bay[]>>={
 0:[[.430,.784,3.10,4.52,3]],
 2:[[.291,.515,4.38,6.03,3],[.609,.852,4.42,6.06,3],[.279,.435,1.58,2.96,2],[.585,.750,1.23,3.13,2]],
 4:[[.443,.736,3.31,4.58,3]],
 5:[[.389,.566,6.98,8.48,1],[.615,.683,6.92,8.47,1],[.842,.938,7.56,8.72,1]],
 7:[[.363,.445,5.15,6.20,1],[.539,.615,4.96,6.56,1],[.737,.833,5.17,6.43,1],
    [.538,.619,2.01,3.43,1],[.744,.824,2.20,3.64,1]],
};
type RoofList=readonly number[][][];
function heightOn(roof:RoofList,p:XZ){
 for (const [a,b,c] of roof){
  if(!a||!b||!c)continue;
  const ax=a[0]!,az=a[2]!,bx=b[0]!-ax,bz=b[2]!-az,cx=c[0]!-ax,cz=c[2]!-az;
  const det=bx*cz-bz*cx;if(Math.abs(det)<1e-8)continue;
  const w=((p[0]-ax)*cz-(p[1]-az)*cx)/det,q=(bx*(p[1]-az)-bz*(p[0]-ax))/det;
  if(w>=-1e-5&&q>=-1e-5&&w+q<=1.00001)return a[1]!+(b[1]!-a[1]!)*w+(c[1]!-a[1]!)*q;
 }
 return undefined;
}
function draw(s:Survey,local:boolean){
 const o=local?center:[0,0];
 const vtx=(p:readonly number[]):XYZ=>[p[0]!-o[0]!,p[1]!,p[2]!-o[1]!];
 let windows=0;
 for(const p of exterior.parts){
  const ring=geometries[p.id]!, sign=wallSign(ring), prefix=root+"p"+p.id+".s0.";
  const isMain=p.id===main,isTop=p.id===upper,isPorch=p.id===porch;
  const ink:Ink=p.id===remote?"umber":"warmBrick";
  for(const [a,b,c] of p.roof)s.tri(prefix+"roof",isPorch?"observedLowerPorch":"observedNestedRoof",p.id===remote?"roof":"brownSlateRoof",vtx(a!),vtx(b!),vtx(c!),up);
  for(const [a,b,c] of p.soffit)s.tri(prefix+"soffit","observedPorchSoffit","shopWalnut",vtx(a!),vtx(b!),vtx(c!),[0,-1,0]);
  for(const [i,a] of ring.entries()){
   const b=ring[(i+1)%ring.length]!,dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz),n:XZ=[sign*dz/l,-sign*dx/l];
   const away:XYZ=[n[0],0,n[1]], id=prefix+"w0."+i;
   const P=(u:number,y:number,d=0):XYZ=>[a[0]+u*dx+d*n[0]-o[0]!,y,a[1]+u*dz+d*n[1]-o[1]!];
   const poly=p.walls[i]!,uAt=(p:readonly number[])=>((p[0]!-a[0])*dx+(p[2]!-a[1])*dz)/(l*l);
   const env=(u:number)=>{
    for(let j=1;j<poly.length;j++){
     const a=poly[j-1]!,b=poly[j]!,low=uAt(a),hi=uAt(b);
     if(u<=hi+1e-7&&hi>low)return a[1]!+(b[1]!-a[1]!)*((u-low)/(hi-low));
    }
    return poly.at(-1)![1]!;
   };
   const rect=(tag:string,ink:Ink,u:number,v:number,lo:number,hi:number,d=.0)=>{
    if(v>u+1e-4&&hi>lo+1e-4)s.quad(id+"."+tag,tag,ink,P(u,lo,d),P(v,lo,d),P(v,hi,d),P(u,hi,d),away);
   };
   for(let j=1;j<poly.length;j++){
    const a=poly[j-1]!,b=poly[j]!,u=uAt(a),v=uAt(b);
    if(v-u<1e-7)continue;
    const low=isPorch?a[1]!-.17:isTop?6:0,high=isPorch?b[1]!-.17:isTop?6:0;
    s.quad(id+".shell",isPorch?"observedPorchFascia":"originalPlanExterior",isPorch?"brownSlateRoof":ink,P(u,low),P(v,high),vtx(b),vtx(a),away);
    if(!isPorch&&p.id!==remote&&s.lod!=="far")s.quad(id+".edge","observedRoofEdge","brownSlateRoof",
      P(u,a[1]!-.16,.045),P(v,b[1]!-.16,.045),P(v,b[1]!,.045),P(u,a[1]!,.045),away);
   }
   if(isPorch&&i===0&&s.lod!=="far"){
    // The street view shows a dark covered bay with thin posts, not an
    // opaque painted box. No property access or interior is inferred.
    for(const [j,z] of [.065,.367,.673,.929].entries()){
     const h=env(z)-.12;
     s.box(id+".post"+j,"observedPorchPost","shopWalnut",P(z,h*.5,-.075),[dx/l,dz/l],n,.116,h,.116);
    }
    continue;
   }
   if(isMain&&(i===0||i===2||i===4||i===5||i===7))rect("facingPlinth","panelConcrete",0,1,0,.49,.018);
   if(s.lod==="far")continue;
   const bays=isMain?facade[i]??[]:p.id===wing&&i===0?[[.38,.60,.82,2.14,1]] as const:[];
   for(const [j,[a,b,y,ideal,nx]] of bays.entries()){
    const top=Math.min(ideal,env(a)-.17,env(b)-.17);if(top-y<.32)continue;
    rect("windowReveal"+j,"deepBrick",a-.006,b+.006,y-.061,top+.057,.029);
    rect("windowFrame"+j,"black",a-.002,b+.002,y-.031,top+.027,.045);
    rect("witnessedGlazing"+j,j%3===0?"smokeGlass":"glass2",a+.003,b-.003,y+.024,top-.026,.055);
    if(s.lod==="near"){
     for(let k=1;k<nx;k++){const x=a+(b-a)*k/nx;rect("mullion"+j,"black",x-.0022,x+.0022,y,top,.068);}
     rect("sill"+j,"sill",a-.007,b+.007,y-.098,y-.064,.078);
    }
    windows++;
   }
  }
 }
 if(s.lod!=="far"){
  for(const [i,p] of exterior.chimneys.entries()){
   const [x,y,z]=vtx(p),offset=i?.47:.56;
   s.box(root+"chimney"+i,"observedBrickStack","russet",[x,y+offset,z],[1,0],[0,1],i?.57:.59,1.37,.64);
   s.box(root+"chimneyCap"+i,"observedStackLip","deepBrick",[x,y+offset+.673,z],[1,0],[0,1],.68,.105,.69);
  }
  if(s.lod==="near"){
   const high=exterior.parts.find(p=>p.id===upper)!.roof;
   for(const [i,[x,z]] of [[455.82,188.12],[454.84,192.05]].entries()){
    const corners:XZ[]=[[x!-.41,z!-.29],[x!+.41,z!-.29],[x!+.41,z!+.29],[x!-.41,z!+.29]];
    const yy=corners.map(v=>heightOn(high,v));
    if(yy.some(y=>y===undefined))continue;
    const [a,b,c,d]=corners.map((v,i)=>[v[0]-o[0]!,yy[i]!+.040,v[1]-o[1]!] as XYZ);
    s.quad(root+"roofLight"+i,"witnessedRoofLight","fadedZincRoof",a!,b!,c!,d!,up);
   }
  }
 }
 return {windows,doors:0,unknown:0};
}
const place=(s:Survey,mode:"panorama"|"archive"="panorama")=>mode==="archive"?base.place(s,mode):draw(s,false);
export const house={...base,place,card:{...base.card,build:(v:Readonly<Record<string,unknown>>)=>{
 const s=new Survey(v.lod==="far"?"far":v.lod==="mid"?"mid":"near");const f=draw(s,true);
 return s.model({"Source group":"1580384364","Photographed windows":f.windows,"Source parts":5,
   "Evidence":"Public east, north and south exterior only. Higher roof is inferred from photographs."});
}}};
