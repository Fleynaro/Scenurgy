import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";
type Wall=readonly [number,number,number,number,number,number];
type Span=readonly [number,number];
type Stripe=readonly [number,number,Ink,string];
type Profile={
 wall:Wall;bays:readonly Span[];upperBays?:readonly Span[];windows:readonly Span[];sand:readonly Span[];
 refs:readonly string[];blind?:true;
};
const d="2025-09-15:";
const front=d+"1408505127_648874078_23_1758789890";
export const krasavinskayaSilverRow:Readonly<Record<number,Profile>>={
 10:{wall:[0,21,924.472,1221.558,935.576,1230.445],bays:[[.10,.39],[.57,.907]],windows:[[.425,.534]],sand:[[.42,.545]],
  refs:[front,d+"1408502657_648875999_23_1758789880"]},
 12:{wall:[0,21,934.623,1231.714,943.308,1238.380],bays:[[.19,.66]],windows:[[.73,.887]],sand:[[.69,.963]],
  refs:[front,d+"1408507346_648872112_23_1758789898"]},
 24:{wall:[0,21,853.365,1167.241,878.112,1186.920],bays:[[.14,.33],[.41,.63],[.78,.958]],
  upperBays:[[.031,.15],[.39,.66],[.76,.97]],windows:[[.042,.105],[.349,.391],[.655,.728]],sand:[[.65,.747]],
  refs:[d+"1408497849_648879705_23_1758789864",d+"1408495779_648881042_23_1758789571"]},
 32:{wall:[0,21,940.049,1266.025,931.127,1258.725],bays:[],windows:[],sand:[[0,1]],blind:true,
  refs:[d+"1408503880_648866305_23_1758789710"]},
};

/** Independent runs of one original welded block. Reveals occupy only the
 * inward side of its signed walls; no external balcony volume is invented. */
export function paintKrasavinskayaSilverRow(s:Survey,id:string,plane:number,wall:Wall,origin:XZ){
 const q=krasavinskayaSilverRow[plane];
 if(id!=="1562720955"||!q||s.lod==="far"||s.baseFacadeLod==="far"||s.wholeDistrictPreview)return false;
 if(wall.some((x,i)=>Math.abs(x-q.wall[i]!)>.0031))return false;
 const [lo,hi,x,z,X,Z]=wall,dx=X-x,dz=Z-z,L=Math.hypot(dx,dz),H=hi-lo,t:XYZ=[dx/L,0,dz/L],n:XYZ=[dz/L,0,-dx/L];
 const p=(u:number,y:number,d=0):XYZ=>[x-origin[0]+u*t[0]-d*n[0],lo+y,z-origin[1]+u*t[2]-d*n[2]];
 const near=s.baseFacadeLod==="near",key="kondratovo.krasavinskaya.silverRow."+id+".w"+plane;
 let serial=0;
 function tile(a:number,b:number,y:number,Y:number,m:Ink,kind:string){
  if(b-a<1e-5||Y-y<1e-5)return;
  const g=key+"."+kind+"."+serial++,d=near&&kind==="silverRowGlazing"?.082:0;
  s.quad(g,kind,m,p(a,y,d),p(b,y,d),p(b,Y,d),p(a,Y,d),n);
  if(d){
   s.quad(g+".left","silverRowReveal","frame",p(a,y),p(a,y,d),p(a,Y,d),p(a,Y),t);
   s.quad(g+".right","silverRowReveal","frame",p(b,y),p(b,y,d),p(b,Y,d),p(b,Y),[-t[0],0,-t[2]]);
   s.quad(g+".sill","silverRowReveal","sill",p(a,y),p(b,y),p(b,y,d),p(a,y,d),[0,1,0]);
   s.quad(g+".head","silverRowReveal","seamConcrete",p(a,Y),p(b,Y),p(b,Y,d),p(a,Y,d),[0,-1,0]);
  }
 }
 function strip(y:number,Y:number,r:readonly Stripe[],sand:readonly Span[]){
  const stops=[0,L,...r.flatMap(q=>[q[0],q[1]]),...sand.flatMap(([a,b])=>[a*L,b*L])].sort((a,b)=>a-b);
  for(let i=1;i<stops.length;i++){
   const a=stops[i-1]!,b=stops[i]!,u=(a+b)*.5,v=r.find(q=>u>=q[0]&&u<=q[1]);
   if(v)tile(a,b,y,Y,v[2],v[3]);
   else{
    const accent=sand.some(q=>u>=q[0]*L&&u<=q[1]*L);
    tile(a,b,y,Y,accent?"kondratovoFourSand":"chalk",accent?"silverRowFadedSand":"silverRowWall");
   }
  }
 }
 const plinth=.73,cap=20.72,floor=(cap-plinth)/7;
 tile(0,L,0,plinth,"civicFoundation","silverRowPlinth");
 for(let j=0;j<7;j++){
  const y=plinth+j*floor,Y=y+floor,up=j>=5,accent=up?q.sand:[];
  if(q.blind){
   strip(y,Y-.030,[],accent);tile(0,L,Y-.030,Y,"seamConcrete","silverRowBlindJoint");
   continue;
  }
  const spans=up&&q.upperBays?q.upperBays:q.bays;
  const sk:Stripe[]=spans.map(([a,b])=>[a*L,b*L,"baseGray","silverRowSpandrel"]),panes:Stripe[]=[];
  for(const z of [...spans,...q.windows.filter(q=>!spans.some(b=>Math.min(q[1],b[1])-Math.max(q[0],b[0])>0))]){
   const [u,v]=z,a=u*L,b=v*L,w=b-a,balcony=spans.includes(z),k=near?(balcony?Math.max(3,Math.min(7,Math.round(w/.78))):2):2,d=w/k,f=near?.049:.072;
   if(d<=2*f)continue;
   for(let i=0;i<k;i++){
    const A=a+i*d,B=A+d;
    panes.push([A,A+f,"frame","silverRowMullion"],[A+f,B-f,(i+j)%7===2?"glass3":(i+j)%4===1?"curtain":"glass","silverRowGlazing"],
               [B-f,B,"frame","silverRowMullion"]);
   }
  }
  strip(y,y+.88,sk,accent);
  strip(y+.88,y+2.35,panes,accent);
  strip(y+2.35,Y-.025,sk,accent);
  tile(0,L,Y-.025,Y,"sill","silverRowPanelJoint");
 }
 tile(0,L,cap,H,"sill","silverRowCoping");
 return true;
}
