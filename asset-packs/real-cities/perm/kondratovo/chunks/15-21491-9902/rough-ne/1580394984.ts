import sourceCell from "../../../stream-data/cells/x4-z2.json";
import {roughNortheast} from "../../../rough-ne/shell";
import {Survey,type XYZ,type XZ,type Ink} from "../../../../../construction/observed-model";
import roof from "./1580394984.roof.json";

// One original loader and one source ring. Strict archive uses its unchanged
// six-metre roof; the approximate silhouette and photographed wall bays are opt-in.
const base=roughNortheast(sourceCell,{
 id:"1580394984",class:"dwelling",boundary:"border",numbers:["32"],residentialParts:["1580394984"],
 photo:"yellow-hip",stations:["1408456803_648973817_23_1759224846","1408456045_648970650_23_1759224838"],
});
export const slobodskaya32Roof=roof;
const root="kondratovo.ne.1580394984.p1580394984.s0.";
const ring:XZ[]=base.source.parts[0]!.polys[0]!.rings[0]!.map(p=>[p[0]/100,p[1]/100]);
const centre:XZ=[(Math.min(...ring.map(v=>v[0]))+Math.max(...ring.map(v=>v[0])))*.5,
 (Math.min(...ring.map(v=>v[1]))+Math.max(...ring.map(v=>v[1])))*.5];
const up:XYZ=[0,1,0];
const sign=Math.sign(ring.reduce((s,p,i)=>{const q=ring[(i+1)%ring.length]!;return s+p[0]*q[1]-p[1]*q[0];},0));
type Bay=readonly [number,number,number,number,number,number];
const bays:Readonly<Record<number, readonly Bay[]>>={
 4:[[.055,.217,3.98,4.76,2,1],[.254,.349,2.4,2.83,1,1]],
 5:[[.170,.290,3.18,4.80,3,1],[.377,.484,3.18,4.81,3,1],[.577,.689,4.80,6.38,3,1],
    [.789,.905,4.81,6.37,3,1],[.802,.873,1.66,3.03,1,1]],
};
const pilasters:Readonly<Record<number, readonly (readonly [number,number])[]>>={
 4:[[.950,.993]],5:[[.051,.075],[.314,.343],[.506,.531],[.706,.731],[.948,.980]],
};
function draw(s:Survey,local:boolean){
 const o=local?centre:[0,0];
 const vtx=(p:readonly number[]):XYZ=>[p[0]!-o[0]!,p[1]!,p[2]!-o[1]!];
 let windows=0;
 for(const [a,b,c] of roof.roof)s.tri(root+"roof","partialPhotoRoof","brownSlateRoof",vtx(a!),vtx(b!),vtx(c!),up);
 for(const [i,a] of ring.entries()){
  const b=ring[(i+1)%ring.length]!,dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz);
  const t:XZ=[dx/l,dz/l],n:XZ=[sign*t[1],-sign*t[0]];
  const away:XYZ=[n[0],0,n[1]], id=root+"w0."+i;
  const P=(u:number,y:number,d=0):XYZ=>[a[0]+u*dx+d*n[0]-o[0]!,y,a[1]+u*dz+d*n[1]-o[1]!];
  const bound=roof.borders[i]!,uAt=(p:readonly number[])=>((p[0]!-a[0])*dx+(p[2]!-a[1])*dz)/(l*l);
  const yAt=(u:number)=>{
   for(let j=1;j<bound.length;j++){
    const a=bound[j-1]!,b=bound[j]!,low=uAt(a),hi=uAt(b);
    if(u<=hi+1e-7&&hi>low)return a[1]!+(b[1]!-a[1]!)*((u-low)/(hi-low));
   }
   return bound.at(-1)![1]!;
  };
  const rect=(tag:string,ink:Ink,u:number,v:number,lo:number,hi:number,d=.0)=>{
   if(v>u+1e-4&&hi>lo+1e-4)s.quad(id+"."+tag,tag,ink,P(u,lo,d),P(v,lo,d),P(v,hi,d),P(u,hi,d),away);
  };
  const finish:Ink=i===4||i===5?"goldBrick":"warmBrick";
  rect("sourceBody",finish,0,1,0,6);
  for(let j=1;j<bound.length;j++){
   const a=bound[j-1]!,b=bound[j]!,l=uAt(a),r=uAt(b);
   if(r-l<1e-7)continue;
   if(Math.max(a[1]!,b[1]!)>6.00001)s.quad(id+".closedAttic","closedObservedRoofSupport",finish,P(l,6),P(r,6),vtx(b),vtx(a),away);
   // Thin closed edge flashing, connected to the same source-clipped roof.
   if(i===4||i===5)s.quad(id+".coping","observedDarkRoofEdge","brownSlateRoof",P(l,a[1]!-.17,.048),P(r,b[1]!-.17,.048),P(r,b[1]!,.048),P(l,a[1]!,.048),away);
  }
  if(i===4||i===5)rect("stonePlinth","panelConcrete",0,1,0,.40,.021);
  for(const [j,[l,r]] of (pilasters[i]??[]).entries()){
   const h=Math.min(yAt(l),yAt(r))-.07,top=s.lod==="far"?h:h-.04;
   if(s.lod==="far"){rect("rusticatedPier"+j,"deepBrick",l,r,.42,top,.033);continue;}
   for(let y=.44,k=0;y<top;y+=.49,k++){
    const hi=Math.min(top,y+.407);
    if(hi-y<.05)continue;
    if(s.lod==="near")s.box(id+".rusticatedPier"+j,"observedDarkMasonryQuoin",k%3?"deepBrick":"darkBrick",P((l+r)*.5,(y+hi)*.5,.019),t,n,(r-l)*Math.hypot(dx,dz),hi-y,.073);
    else rect("rusticatedPier"+j,"deepBrick",l,r,y,hi,.045);
   }
  }
  if(s.lod==="far")continue;
  for(const [j,[a,b,y,ideal,nx,ny]] of (bays[i]??[]).entries()){
   const top=Math.min(ideal,yAt(a)-.17,yAt(b)-.17);if(top-y<.27)continue;
   rect("glazingReveal"+j,"deepBrick",a-.006,b+.006,y-.084,top+.070,.037);
   rect("glazingFrame"+j,"black",a-.002,b+.002,y-.033,top+.043,.055);
   rect("observedGlazing"+j,j%2?"glass2":"smokeGlass",a+.003,b-.003,y+.025,top-.026,.066);
   if(s.lod==="near"){
    for(let k=1;k<nx;k++){const x=a+(b-a)*k/nx;rect("mullion"+j,"black",x-.0022,x+.0022,y,top,.076);}
    for(let k=1;k<ny;k++){const z=y+(top-y)*k/ny;rect("meetingRail"+j,"black",a,b,z-.024,z+.024,.076);}
    rect("sill"+j,"sill",a-.008,b+.008,y-.121,y-.070,.090);
   }
   windows++;
  }
  if(i===5){
   // Static observed surround. The photo doesn't document an access route or an animated door.
   rect("witnessedDoorSurround","deepBrick",.692,.774,.48,2.61,.062);
   rect("closedPortalSurface","shopWalnut",.699,.765,.49,2.54,.085);
   const p=.528,q=.889,m=.706,e=2.98,g=4.75,d=.45;
   // A narrow shallow hood supports the observed paired slope without extending the surveyed wall.
   s.quad(id+".porchHood","witnessedSlopingHood","brownSlateRoof",P(p,e,-.024),P(p,e-.09,d),P(m,g-.09,d),P(m,g,-.024),up);
   s.quad(id+".porchHood","witnessedSlopingHood","brownSlateRoof",P(m,g,-.024),P(m,g-.09,d),P(q,e-.09,d),P(q,e,-.024),up);
   for(const [a,ay,b,by] of [[p,e,m,g],[m,g,q,e]] as const)
    s.quad(id+".hoodFascia","observedDarkPorchFascia","brownSlateRoof",P(a,ay-.25,d+.008),P(b,by-.25,d+.008),P(b,by-.088,d+.008),P(a,ay-.088,d+.008),away);
   s.tri(id+".hoodBoard","connectedHoodTriangle","goldBrick",P(p,e-.09,d),P(q,e-.09,d),P(m,g-.09,d),away);
   s.quad(id+".hoodSoffit","observedAttachedSoffit","warmBand",P(p,e-.09,d),P(q,e-.09,d),P(q,e,-.024),P(p,e,-.024),[0,-1,0]);
  }
 }
 if(s.lod!=="far")for(const [i,p] of roof.chimneys.entries()){
  const [x,y,z]=vtx(p),offset=i?.46:.51;
  s.box(root+"chimney"+i,"observedBrickStack","russet",[x,y+offset,z],[1,0],[0,1],i?.57:.66,1.37,.57);
  s.box(root+"chimneyCap"+i,"observedBrickStackCoping","darkBrick",[x,y+offset+.682,z],[1,0],[0,1],i?.63:.71,.095,.64);
 }
 return {windows,doors:0,unknown:0};
}
const place=(s:Survey,mode:"panorama"|"archive"="panorama")=>mode==="archive"?base.place(s,mode):draw(s,false);
export const house={...base,place,card:{...base.card,build:(v:Readonly<Record<string,unknown>>)=>{
 const s=new Survey(v.lod==="far"?"far":v.lod==="mid"?"mid":"near");const f=draw(s,true);
 return s.model({"Source group":"1580394984","Photographed windows":f.windows,"Archive metres":6,
   "Evidence":"Public east and north sides. Roof model is an exterior estimate."});
}}};
