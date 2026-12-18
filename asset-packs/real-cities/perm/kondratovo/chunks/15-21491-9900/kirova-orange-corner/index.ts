import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";

/** Orange corner beside the observed Kirova approach. Three public bearings
 * resolve the street-facing gable, white-framed openings and entry canopy.
 * Source sheets supply the footprint and maximum height, not the roof pitch. */
export const kirovaOrangeEvidence={id:"1580453204",peakM:6,eaveM:4.34,
 source:[["15/21490/9901",1262],["15/21490/9902",1433]],
 stations:[1759222530,1759222534,1759222537],frontWallIndices:[0,9],
 cutWallIndices:[1,11],clipGapM:.039,addedCapM2:.42081} as const;
type Wall=readonly [number,number,number,number,number,number];
type Cap=readonly [number,number,number,number,number,number,number];
type Shape={readonly walls:readonly (readonly number[])[];readonly tops:readonly (readonly number[])[];readonly plans:readonly (readonly number[])[]};
type Field=(p:XZ)=>number;
const at=(a:XZ,b:XZ,t:number):XZ=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
function clip(poly:readonly XZ[],f:Field):XZ[]{
 const out:XZ[]=[];
 for(let i=0;i<poly.length;i++){
  const a=poly[i]!,b=poly[(i+1)%poly.length]!,A=f(a),B=f(b);
  if(A>=-1e-8)out.push(a);
  if(A*B<0)out.push(at(a,b,A/(A-B)));
 }
 return out;
}

export function drawKirovaOrangeCorner(d:Survey,id:string,g:Shape,o:XZ):boolean{
 const p=kirovaOrangeEvidence;
 if(id!==p.id||g.walls.length!==12||g.plans.length||g.walls.some(([lo,hi])=>lo!==0||hi!==p.peakM)||g.tops.some(([y])=>y!==p.peakM))return false;
 const walls=g.walls as readonly Wall[],tops=g.tops as readonly Cap[];
 const a:XZ=[walls[0]![2],walls[0]![3]],b:XZ=[walls[9]![4],walls[9]![5]];
 const W=Math.hypot(b[0]-a[0],b[1]-a[1]),u:XZ=[(b[0]-a[0])/W,(b[1]-a[1])/W],n:XZ=[u[1],-u[0]],mid=at(a,b,.51);
 const across=([x,z]:XZ)=>(x-mid[0])*u[0]+(z-mid[1])*u[1];
 const inward=([x,z]:XZ)=>(a[0]-x)*n[0]+(a[1]-z)*n[1];
 const span=tops.flatMap(([,a,b,c,d,e,f])=>[across([a,b]),across([c,d]),across([e,f])]);
 const left=-Math.min(...span),right=Math.max(...span),rise=p.peakM-p.eaveM;
 // The small front clipping plane picks up the observed hip above the gable:
 // no need to change the signed 6m cap or guess the unseen rear pitch.
 const fields:readonly Field[]=[v=>p.peakM+rise*across(v)/left,v=>p.peakM-rise*across(v)/right,
  v=>p.peakM+rise*.19*(inward(v)/1.32-1)];
 const h=(v:XZ)=>Math.min(...fields.map(f=>f(v)));
 const world=([x,z]:XZ,y:number):XYZ=>[x-o[0],y,z-o[1]];
 const k="kondratovo.kirova.orange-corner.b"+id;
 const roof=(vertices:readonly XZ[],part:string)=>{
  for(const [i,f] of fields.entries()){
   let poly=[...vertices];
   for(const [j,g] of fields.entries())if(i!==j)poly=clip(poly,v=>g(v)-f(v));
   for(let j=2;j<poly.length;j++){
    const a=poly[0]!,b=poly[j-1]!,c=poly[j]!;
    d.tri(k+"."+part,"observedOrangeCornerPitchedRoof","weatheredAnthraciteRoof",world(a,f(a)),world(b,f(b)),world(c,f(c)),[0,1,0]);
   }
  }
 };
 const wall=(a:XZ,b:XZ,part:string)=>{
  const normal:XYZ=[b[1]-a[1],0,a[0]-b[0]],width=Math.hypot(normal[0],normal[2]),offset=.013/width;
  d.quad(k+"."+part+".plinth","observedOrangeCornerPlinth","russet",world(a,0),world(b,0),world(b,.34),world(a,.34),normal);
  d.quad(k+"."+part,"observedOrangeCornerWall","civicApricot",world(a,.34),world(b,.34),world(b,p.eaveM),world(a,p.eaveM),normal);
  const ts=[0,1];
  for(let i=0;i<fields.length;i++)for(let j=i+1;j<fields.length;j++){
   const A=fields[i]!(a)-fields[j]!(a),B=fields[i]!(b)-fields[j]!(b);
   if(A*B<0)ts.push(A/(A-B));
  }
  ts.sort((a,b)=>a-b);
  for(let i=1;i<ts.length;i++){
   const A=at(a,b,ts[i-1]!),B=at(a,b,ts[i]!);
   d.quad(k+"."+part+".gable","observedOrangeCornerGable","civicApricot",world(A,p.eaveM),world(B,p.eaveM),world(B,h(B)),world(A,h(A)),normal);
   const v=(p:XZ,y:number):XYZ=>world([p[0]+offset*normal[0],p[1]+offset*normal[2]],y);
   d.quad(k+"."+part+".soffit","observedOrangeCornerRoofFascia","shopCharcoal",v(A,h(A)-.085),v(B,h(B)-.085),v(B,h(B)),v(A,h(A)),normal);
  }
 };
 for(const [i,[,,x,z,X,Z]] of walls.entries())if(i!==1&&i!==11)wall([x,z],[X,Z],"wall"+i);
 for(const [,a,b,c,d,e,f] of tops)roof([[a,b],[c,d],[e,f]],"roof");
 const C:XZ=[walls[1]![2],walls[1]![3]],D:XZ=[walls[1]![4],walls[1]![5]],
  E:XZ=[walls[11]![2],walls[11]![3]],F:XZ=[walls[11]![4],walls[11]![5]];
 // Original north/south walls are clip edges, not facades. Join just this
 // proven 39mm internal cut; preserve both source polygons and their owners.
 wall(C,F,"front-clip-stitch");wall(E,D,"rear-clip-stitch");
 roof([C,D,E],"roof-clip-stitch");roof([C,E,F],"roof-clip-stitch");

 const point=(t:number,y:number,nudge:number):XYZ=>{const [x,z]=at(a,b,t);return world([x+n[0]*nudge,z+n[1]*nudge],y)};
 const hardware=(part:string,ink:Ink,t:number,y:number,w:number,h:number,nudge:number,deep:number)=>
  d.box(k+"."+part,"observedOrangeCornerOpening",ink,point(t,y,nudge),u,n,w,h,deep);
 if(d.lod!=="far"){
  for(const [i,[t,y,w,height,lights]] of [[.27,3.10,1.94,1.06,3],[.48,3.11,1.84,1.05,3],[.75,3.10,1.80,1.04,3],
    [.39,4.76,.66,.68,1],[.57,4.76,.69,.68,1]] .entries()){
   hardware("window"+i+".frame","frame",t!,y!,w!+.10,height!+.11,.030,.038);
   hardware("window"+i,"glass2",t!,y!,w!,height!,.057,.028);
   const m=d.lod==="near"?lights!:Math.min(2,lights!);
   for(let j=1;j<m;j++)hardware("window"+i+".mullion","frame",t!+(j/m-.5)*w!/W,y!,.049,height!,.078,.023);
  }
  hardware("door-reveal","shopWalnut",.595,1.12,1.27,2.24,.033,.052);
  hardware("entry-door","shopCharcoal",.595,1.08,1.06,2.12,.062,.032);
 }
 const entrance=(x:number,y:number,offset:number):XYZ=>point(.595+x/W,y,offset);
 for(const sign of [-1,1])d.quad(k+".entrance-cover","observedOrangeCornerEntryCover","agedBrownRibbedMetal",
  entrance(0,2.52,.01),entrance(sign*1.04,2.13,.01),entrance(sign*1.04,2.10,.74),entrance(0,2.52,.74),[0,1,0]);
 return true;
}
