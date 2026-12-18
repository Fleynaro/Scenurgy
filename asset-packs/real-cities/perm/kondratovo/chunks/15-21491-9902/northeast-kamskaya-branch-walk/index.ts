import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import {publicTurnKerbPaths} from "../../northeast-public-edges";
import {northeastFrontageRails} from "../northeast-kamskaya-frontage";
import {branchArchiveAxis,branchDriveAxis,branchWalkEvidence,branchWalkWidths} from "./evidence";
export {branchArchiveAxis,branchDriveAxis,branchWalkEvidence} from "./evidence";
const id="kondratovo.ne.branchWalk.",grid=96,up:XYZ=[0,1,0];
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t;
const mix=(a:XZ,b:XZ,t:number):XZ=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t)];
const norm=(a:XZ,b:XZ):XZ=>{const d=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return [(b[0]-a[0])/d,(b[1]-a[1])/d];};
const lengths=[0];
for(let i=1;i<branchArchiveAxis.length;i++){
 const a=branchArchiveAxis[i-1]!,b=branchArchiveAxis[i]!;
 lengths.push(lengths[i-1]!+Math.hypot(b[0]-a[0],b[1]-a[1]));
}
const axisAt=(s:number):XZ=>{
 const k=lengths.findIndex(v=>v>=s);
 if(k===-1)return branchArchiveAxis.at(-1)!;
 if(k===0)return branchArchiveAxis[0]!;
 return mix(branchArchiveAxis[k-1]!,branchArchiveAxis[k]!, (s-lengths[k-1]!)/(lengths[k]!-lengths[k-1]!));
};
// Take the actual old terminus, not the end of its separate asphalt blend.
const oldKerb=publicTurnKerbPaths()[1]!,front=oldKerb.at(-1)!,oldT=norm(oldKerb.at(-2)!,front);
const oldOut:XZ=[oldT[1],-oldT[0]];
export const branchWalkJoin=front;
const [before,after]=branchWalkEvidence.curbBreak;
const oldAt=17.85,joinAt=22.10,roadHalf=branchWalkEvidence.lanes*.5,kerb=.14;
const physical=(p:XZ,y:number):XYZ=>[p[0],y,p[1]];
const stampCell=([x,z]:XZ)=>"x"+Math.floor(x/grid)+"-z"+Math.floor(z/grid);

function walkWidth(s:number):number{
 let a:readonly[number,number]=[oldAt,1.43];
 for(const b of branchWalkWidths){
  if(s<=b[0])return lerp(a[1],b[1],Math.max(0,(s-a[0])/(b[0]-a[0])));
  a=b;
 }
 return a[1];
}
function frame(s:number){
 const easing=Math.min(1,Math.max(0,(s-oldAt)/(joinAt-oldAt)));
 const outT=norm(axisAt(s-1.10),axisAt(s+1.10)),axis=axisAt(s);
 const outRaw=mix(oldOut,[outT[1],-outT[0]],easing),out=norm([0,0],outRaw);
 const newCurb:XZ=[axis[0]+out[0]*(roadHalf+.049),axis[1]+out[1]*(roadHalf+.049)];
 const rim=mix(front,newCurb,easing),w=walkWidth(s);
 const level=Math.min(1,Math.max(0,Math.abs(s-(s<=before?before:after))/1.85));
 const height=(y:number)=>lerp(.027,y,level);
 const at=(d:number,y:number):XYZ=>physical([rim[0]+out[0]*d,rim[1]+out[1]*d],height(y));
 return {out,at,w,paving:at(.34,lerp(.097,.065,(.34-kerb)/(w-kerb)))};
}

type Face={tag:string;kind:string;ink:Ink;v:readonly XYZ[];n:XYZ};
const external:Face[]=[];
const add=(tag:string,kind:string,ink:Ink,v:readonly XYZ[],n:XYZ=up)=>external.push({tag:id+tag,kind,ink,v,n});
function pavementRange(a:number,b:number){
 const pins=[a,b,...[joinAt,...lengths,before-1.85,after+1.85].filter(s=>s>a&&s<b)];
 const steps=Math.ceil((b-a)/1.92);
 for(let i=1;i<steps;i++)pins.push(lerp(a,b,i/steps));
 pins.sort((x,y)=>x-y);
 for(let i=1;i<pins.length;i++){
  const first=pins[i-1]!,last=pins[i]!;if(last-first<.004)continue;
  const u=frame(first),v=frame(last),inside:XYZ=[-v.out[0],0,-v.out[1]],outside:XYZ=[v.out[0],0,v.out[1]];
  // A shallow shoulder meets the existing road paint at its perimeter.
  // Stop every layer before the existing crossing strip, then resume flush.
  if(first>=joinAt)add("lip","wornPublicShoulder","roadWearDark",[u.at(-.10,.031),v.at(-.10,.031),v.at(0,.031),u.at(0,.031)]);
  add("kerbFront","observedRoadKerb","panelConcrete",[u.at(0,.031),v.at(0,.031),v.at(0,.121),u.at(0,.121)],inside);
  add("kerbCrown","observedRoadKerb","panelConcrete",[u.at(0,.121),v.at(0,.121),v.at(kerb,.121),u.at(kerb,.121)]);
  add("kerbBack","observedRoadKerb","panelConcrete",[u.at(kerb,.121),v.at(kerb,.121),v.at(kerb,.097),u.at(kerb,.097)],outside);
  add("pavement","observedPublicFootway","pavement",
   [u.at(kerb,.097),v.at(kerb,.097),v.at(v.w,.065),u.at(u.w,.065)]);
 }
}
pavementRange(oldAt,before);
pavementRange(after,branchWalkEvidence.end);

function clipHalf(poly:readonly XZ[],a:XZ,b:XZ,sign:number):XZ[]{
 const cross=(p:XZ)=>sign*((b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]));
 const out:XZ[]=[];
 for(let i=0;i<poly.length;i++){
  const p=poly[i]!,q=poly[(i+1)%poly.length]!,x=cross(p),z=cross(q);
  if(x>=-1e-8)out.push(p);
  if(x*z<0)out.push(mix(p,q,x/(x-z)));
 }
 return out;
}
type Polygon=readonly XZ[];
const signed=(r:Polygon)=>r.reduce((n,a,i)=>{const b=r[(i+1)%r.length]!;return n+a[0]*b[1]-b[0]*a[1];},0);
function difference(subject:Polygon,cover:Polygon):readonly Polygon[]{
 const out:XZ[][]=[],sign=Math.sign(signed(cover));let rest=subject;
 if(!sign)return [subject];
 for(let i=0;i<cover.length&&rest.length>=3;i++){
  const a=cover[i]!,b=cover[(i+1)%cover.length]!,
   left=clipHalf(rest,a,b,-sign);
  if(left.length>=3&&Math.abs(signed(left))>1e-7)out.push(left);
  rest=clipHalf(rest,a,b,sign);
 }
 return out;
}
function roadMasks(line:readonly XZ[],half:number):readonly Polygon[]{
 const out:Polygon[]=[];let old:XZ|undefined;
 const at=(p:XZ,n:XZ,side:number):XZ=>[p[0]+n[0]*half*side,p[1]+n[1]*half*side];
 for(let i=1;i<line.length;i++){
  const a=line[i-1]!,b=line[i]!,t=norm(a,b),n:XZ=[-t[1],t[0]];
  out.push([at(a,n,1),at(b,n,1),at(b,n,-1),at(a,n,-1)]);
  if(old){
   const turn=old[0]*n[1]-old[1]*n[0],side=turn>0?-1:1;
   if(Math.abs(turn)>.001)out.push([at(a,old,side),a,at(a,n,side)]);
  }
  old=n;
 }
 return out;
}
const plan=([x,,z]:XYZ):XZ=>[x,z];
function flushApron(){
 const a=frame(before),b=frame(after);
 let uncovered:readonly Polygon[]=[[plan(a.at(-.10,.027)),plan(b.at(-.10,.027)),plan(b.at(b.w,.027)),plan(a.at(a.w,.027))]];
 // The sill only fills daylight outside the actual archived road ribbons:
 // no asphalt layering, no green strips at either ramp lip and no raised
 // section through the existing driving corridor.
 for(const cover of [...roadMasks(branchArchiveAxis,roadHalf),...roadMasks(branchDriveAxis,2.1)])
  uncovered=uncovered.flatMap(p=>difference(p,cover));
 for(const p of uncovered)add("flushApron","observedFlushPublicApron","roadWingTarmac",p.map(v=>physical(v,.0265)));
}
flushApron();

/** Clip solids which are part of the continuous tread. The resulting world
 * coordinates at x/z=96k agree exactly across independently loaded cells. */
function cut(poly:readonly XYZ[],axis:0|2,bound:number,sign:number):XYZ[]{
 const dst:XYZ[]=[];
 for(let i=0;i<poly.length;i++){
  const a=poly[i]!,b=poly[(i+1)%poly.length]!,da=(a[axis]-bound)*sign,db=(b[axis]-bound)*sign;
  if(da>=0)dst.push(a);
  if(da*db<0){const t=da/(da-db);
   const p=[lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t)] as [number,number,number];
   p[axis]=bound;dst.push(p);}
 }
 return dst;
}
const surfaces=new Map<string,Face[]>();
for(const f of external){
 const box=(d:0|2,map:typeof Math.min)=>Math.floor(map(...f.v.map(p=>p[d]))/grid);
 for(let e=box(0,Math.min);e<=box(0,Math.max);e++)for(let n=box(2,Math.min);n<=box(2,Math.max);n++){
  const v=cut(cut(cut(cut(f.v,0,e*grid,1),0,(e+1)*grid,-1),2,n*grid,1),2,(n+1)*grid,-1);
  if(v.length<3)continue;
  const k="x"+e+"-z"+n,b=surfaces.get(k)??[];
  b.push({...f,v});surfaces.set(k,b);
 }
}

export type BranchPost={station:number;p:XZ;bottom:number;previous?:boolean};
const previousRail=northeastFrontageRails.find(x=>x.id==="southArc")!.stations.at(-1)!;
const rails:BranchPost[][]=[];
function chain(a:number,b:number,previous=false){
 const steps=Math.ceil((b-a)/2.19),rr:BranchPost[]=[];
 if(previous)rr.push({p:previousRail,station:oldAt-.8,bottom:.085,previous:true});
 for(let i=0;i<=steps;i++){
  const station=lerp(a,b,i/steps),{paving}=frame(station);
  rr.push({station,p:[paving[0],paving[2]],bottom:paving[1]});
 }
 rails.push(rr);
}
chain(oldAt+1.48,branchWalkEvidence.railBreak[0],true);
chain(branchWalkEvidence.railBreak[1],branchWalkEvidence.end-.20);
export const branchRailRuns:readonly (readonly BranchPost[])[]=rails;
const railInk="blankDrum" as const,panel="publicPedestrianBarrier";
function rail(s:Survey,cell?:string):number{
 let count=0;
 for(const [run,line] of rails.entries())for(const [i,p] of line.entries()){
  const t=norm(line[Math.max(0,i-1)]!.p,line[Math.min(line.length-1,i+1)]!.p),n:XZ=[t[1],-t[0]],key=id+"section"+run+".";
  if(!p.previous&&(cell===undefined||stampCell(p.p)===cell)){
   s.box(key+"post"+i,panel,railInk,physical(p.p,(.93+p.bottom)*.5),t,n,.048,.93-p.bottom,.048);
   if(s.lod==="near")s.box(key+"shoe"+i,"publicPedestrianBarrierShoe",railInk,physical(p.p,p.bottom+.015),t,n,.098,.030,.098);
  }
  if(i===0)continue;
  const prev=line[i-1]!,mid=mix(prev.p,p.p,.50);
  if(cell!==undefined&&stampCell(mid)!==cell)continue;
  const a=prev.p,b=p.p,axis=norm(a,b),across:XZ=[axis[1],-axis[0]],l=Math.hypot(a[0]-b[0],a[1]-b[1]),stub=key+"frame"+i;
  s.box(stub+".top",panel,railInk,physical(mid,.892),axis,across,l+.003,.038,.036);
  if(s.lod!=="far"){
   s.box(stub+".bottom",panel,railInk,physical(mid,.282),axis,across,l+.003,.031,.034);
   const left=mix(a,b,.017),right=mix(a,b,.983);
   s.rod(stub+".crossA",panel,railInk,physical(left,.296),physical(right,.876),.0145,.0145,4);
   s.rod(stub+".crossB",panel,railInk,physical(left,.876),physical(right,.296),.0145,.0145,4);
  }
  count++;
 }
 return count;
}
/** Only the road-facing public side. A short rail panel is assigned by its
 * midpoint so a structural piece is never split or duplicated on a seam;
 * its shoes belong to their own support points. The existing axes and all
 * archived street/footway features stay unchanged. */
export const northeastBranchWalkCells:ReadonlySet<string>=new Set(surfaces.keys());
export function drawNortheastKamskayaBranchWalk(s:Survey,cell?:string):number{
 const geometry=cell===undefined?external:surfaces.get(cell);
 if(!geometry)return 0;
 for(const f of geometry)for(let i=2;i<f.v.length;i++)s.tri(f.tag,f.kind,f.ink,f.v[0]!,f.v[i-1]!,f.v[i]!,f.n);
 return rail(s,cell);
}
