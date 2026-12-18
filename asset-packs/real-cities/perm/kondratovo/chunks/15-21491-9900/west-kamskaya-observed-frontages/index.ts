import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";
type Segment=readonly [number,number,number,number,number,number];
type Cap=readonly [number,number,number,number,number,number,number];
type Shape={readonly walls:readonly (readonly number[])[];readonly tops:readonly (readonly number[])[];readonly plans:readonly (readonly number[])[]};
type Opening={u:number;y:number;w:number;h:number;kind:"window"|"door"|"panel"};
type Profile={id:string;row:number;stations:readonly number[];front:number;peak:number;eave:number;frontInk:Ink;sideInk:Ink;gableInk:Ink;roof:Ink;openings:readonly Opening[];canopy?:boolean};
/** Publicly visible materials only. Aligned bearings separate the two adjacent
 * green-roof houses, and repeated photos establish each selected front. Values
 * are local opening proportions, not source layout or signed-height overrides. */
export const westKamskayaObservedFrontages=[
 {id:"1580153544",row:767,stations:[1759222625,1759222621],front:3,peak:6,eave:4.08,frontInk:"baseGray",sideInk:"baseGray",gableInk:"baseGray",roof:"weatheredAnthraciteRoof",
  openings:[{u:.26,y:3.74,w:1.04,h:1.30,kind:"window"},{u:.50,y:3.86,w:.58,h:1.43,kind:"window"},{u:.71,y:3.67,w:1.05,h:1.31,kind:"window"}]},
 {id:"2101832911",row:777,stations:[1759222615,1759222618],front:0,peak:5,eave:4.14,frontInk:"creamSlat",sideInk:"observedLarch",gableInk:"creamSlat",roof:"weatheredGreenRoof",
  openings:[{u:.33,y:3.09,w:.67,h:1.08,kind:"window"},{u:.59,y:3.22,w:.72,h:1.11,kind:"window"},{u:.14,y:2.96,w:.74,h:2.42,kind:"panel"}]},
 {id:"4123503962",row:778,stations:[1759222618,1759222615],front:0,peak:5,eave:2.63,frontInk:"stone",sideInk:"stone",gableInk:"observedLarch",roof:"weatheredTealRoof",
  openings:[{u:.50,y:3.53,w:1.58,h:.72,kind:"window"}]},
 {id:"1580153674",row:784,stations:[1759222604,1759222608],front:1,peak:6,eave:3.36,frontInk:"civicCream",sideInk:"civicCream",gableInk:"civicCream",roof:"brownSlateRoof",
  openings:[{u:.26,y:1.76,w:.68,h:1.12,kind:"window"},{u:.48,y:1.21,w:.89,h:2.12,kind:"door"},{u:.73,y:1.79,w:1.17,h:1.23,kind:"window"}],canopy:true},
] as const satisfies readonly Profile[];
const plans:ReadonlyMap<string,Profile>=new Map(westKamskayaObservedFrontages.map(p=>[p.id,p]));
const at=(a:XZ,b:XZ,t:number):XZ=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];

/** Fold each exact original roof triangle at the observed ridge, leaving all
 * original projected boundaries unchanged, including the two clipped source
 * parts of #767. Full max height and source geometry stay signed. */
export function drawWestKamskayaObservedFrontage(s:Survey,id:string,g:Shape,o:XZ):boolean{
 const p=plans.get(id);
 if(!p||g.plans.length||g.walls.some(([lo,hi])=>lo!==0||hi!==p.peak)||g.tops.some(([y])=>y!==p.peak))return false;
 const walls=g.walls as readonly Segment[],tops=g.tops as readonly Cap[];
 const fw=walls[p.front];
 if(!fw||!tops.length)return false;
 const [, ,ax,az,bx,bz]=fw;
 const a:XZ=[ax,az],b:XZ=[bx,bz],w=Math.hypot(bx-ax,bz-az),u:XZ=[(bx-ax)/w,(bz-az)/w],n:XZ=[u[1],-u[0]],m=at(a,b,.5);
 if(w<.01)return false;
 const distance=([x,z]:XZ)=>(x-m[0])*u[0]+(z-m[1])*u[1];
 const sides=tops.flatMap(([,a,b,c,d,e,f])=>[distance([a,b]),distance([c,d]),distance([e,f])]);
 const left=-Math.min(...sides),right=Math.max(...sides);
 if(Math.min(left,right)<.01)return false;
 const h=(v:XZ)=>{const d=distance(v);return p.peak-(p.peak-p.eave)*Math.min(1,Math.abs(d)/(d<0?left:right));};
 const local=([x,z]:XZ,y:number):XYZ=>[x-o[0],y,z-o[1]];
 const k="kondratovo.west-kamskaya.observed.b"+id;
 const split=(a:XZ,b:XZ)=>{const da=distance(a),db=distance(b);return at(a,b,da/(da-db));};
 for(const [i,[, ,x,z,X,Z]] of walls.entries()){
  const a:XZ=[x,z],b:XZ=[X,Z],normal:XYZ=[Z-z,0,x-X],front=i===p.front;
  const ink=front?p.frontInk:p.sideInk;
  s.quad(k+".wall"+i,"observedCottageWall",ink,local(a,0),local(b,0),local(b,p.eave),local(a,p.eave),normal);
  const pts=distance(a)*distance(b)<-1e-10?[a,split(a,b),b]:[a,b];
  for(let j=1;j<pts.length;j++){
   const a=pts[j-1]!,b=pts[j]!;
   s.quad(k+".roof-end"+i,"observedGableInfill",front?p.gableInk:ink,local(a,p.eave),local(b,p.eave),local(b,h(b)),local(a,h(a)),normal);
  }
 }
 for(const [,a,b,c,d,e,f] of tops){
  const vertices:XZ[]=[[a,b],[c,d],[e,f]];
  for(const sign of [-1,1]){
   const clipped:XZ[]=[];
   for(let j=0;j<3;j++){
    const a=vertices[j]!,b=vertices[(j+1)%3]!,A=sign*distance(a),B=sign*distance(b);
    if(A>=0)clipped.push(a);
    if(A*B<0)clipped.push(split(a,b));
   }
   for(let j=2;j<clipped.length;j++){
    const a=clipped[0]!,b=clipped[j-1]!,c=clipped[j]!;
    s.tri(k+".roof","observedPitchedRoof",p.roof,local(a,h(a)),local(b,h(b)),local(c,h(c)),[0,1,0]);
   }
  }
 }
 if(s.lod!=="far")for(const [i,v] of p.openings.entries()){
  const q=at(a,b,v.u),label=k+"."+v.kind+i;
  const pnt=(depth:number):XYZ=>local([q[0]+n[0]*depth,q[1]+n[1]*depth],v.y);
  const glass=v.kind==="panel"?"shopCharcoal":v.kind==="door"?"shopWalnut":"glass2";
  const frame=id==="1580153544"?"black":"frame";
  s.box(label+".trim","observedOpeningTrim",v.kind==="panel"?"shopCharcoal":frame,pnt(.014),u,n,v.w+.08,v.h+.08,.028);
  s.box(label,"observedFacadeInset",glass,pnt(.033),u,n,v.w,v.h,.017);
  if(v.kind==="panel"){
   s.box(label+".horizontal-divider","observedDarkPanelDivision","zinc",pnt(.044),u,n,v.w,.032,.011);
   s.box(label+".vertical-divider","observedDarkPanelDivision","zinc",pnt(.044),u,n,.032,v.h,.011);
  }
  if(s.lod==="near"&&v.w>.96&&v.kind==="window")
   s.box(label+".mullion","observedOpeningTrim",frame,pnt(.045),u,n,.047,v.h,.022);
 }
 if(s.lod!=="far"&&p.canopy){
  // Visible awning over the actual door; only the outer cover was clear above the fence.
  const pivot=at(a,b,.48),C=(x:number,y:number,d:number):XYZ=>local([pivot[0]+u[0]*x+n[0]*d,pivot[1]+u[1]*x+n[1]*d],y);
  const steps=s.lod==="near"?8:4;
  for(let i=0;i<steps;i++){
   const x=(i/steps-.5)*2.65,X=((i+1)/steps-.5)*2.65;
   const peak=(v:number)=>2.7+.35*(1-(v/1.325)**2);
   s.quad(k+".entry-canopy","observedArchedEntryCover","brownSlateRoof",C(x,peak(x),.008),C(X,peak(X),.008),C(X,peak(X)-.12,.66),C(x,peak(x)-.12,.66),[0,1,0]);
  }
 }
 return true;
}
