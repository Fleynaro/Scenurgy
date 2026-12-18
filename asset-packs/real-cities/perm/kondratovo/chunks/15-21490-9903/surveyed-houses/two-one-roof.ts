import source from "./two-one.json";
import {sourcePoint} from "../../../coords";
import {gableProfile} from "../../../construction/gable-roof";
import type {Survey,XZ,XYZ} from "../../../../../construction/observed-model";

/** Existing archive has one continuous footprint. The roof sampled in three
 * public station pairs changes at the rust brick wing, not across the whole
 * main block. Clip the archived indexed plan first, not an axis-aligned box. */
const part=source.parts[0]!;
const ring=part.rings[0]!.map(p=>sourcePoint(source.anchorTile[1]!,p[0]!/source.units,p[1]!/source.units,source.anchorTile[0]!));
const [a,b]=[ring[29]!,ring[30]!], length=Math.hypot(b[0]-a[0],b[1]-a[1]);
const axial:XZ=[(b[0]-a[0])/length,(b[1]-a[1])/length],cross:XZ=[-axial[1],axial[0]];
const dot=(p:XZ,q:XZ)=>p[0]*q[0]+p[1]*q[1];
const split=(dot(ring[8]!,axial)+dot(ring[28]!,axial))*.5;
const section=(p:XZ)=>dot(p,axial)-split;
const clip=(tri:readonly XZ[])=>tri.flatMap((p,j)=>{
 const q=tri[(j+1)%3]!,a=section(p),b=section(q);
 const kept:XZ[]=a>=0?[p]:[];
 if(a*b<0){const t=a/(a-b);kept.push([p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t]);}
 return kept;
});
const facets:XZ[][]=[];
for(let i=0;i<part.roof.length;i+=3){
 const f=clip(part.roof.slice(i,i+3).map(k=>ring[k]!));
 if(f.length>=3)facets.push(f);
}
const hull=facets.flat(),crossLo=Math.min(...hull.map(p=>dot(p,cross))),crossHi=Math.max(...hull.map(p=>dot(p,cross)));
const crossMid=(crossLo+crossHi)/2,last=Math.max(...hull.map(section));
const centre=(d:0|1)=>(Math.min(...ring.map(p=>p[d]))+Math.max(...ring.map(p=>p[d])))*.5;
const edges=new Map<string,readonly [XZ,XZ]>();
for(const f of facets)for(let i=0;i<f.length;i++){
 const a=f[i]!,b=f[(i+1)%f.length]!;
 const key=[a,b].map(p=>p.map(t=>t.toFixed(5)).join(",")).sort().join(";");
 if(edges.has(key))edges.delete(key);else edges.set(key,[a,b]);
}
const stations=["1408421339_649002506_23_1691910377","1408423505_649003831_23_1691910388",
 "1408420421_649010400_23_1759224137","1408423534_649010590_23_1759224133"] as const;

export const twoOneRoofSightings=stations;
export const twoOneEaveM=15.8;
export const twoOneRidgeM=17.63;
export const twoOneMaxM=18.22;
export function drawTwoOneRedRoof(d:Survey,centred:boolean){
 const ox=centred?centre(0):0,oz=centred?centre(1):0,offset=(p:XZ):XZ=>[p[0]-ox,p[1]-oz];
 const roof="kondratovo.3303596845.3303596845.eastRoof";
 const profile=gableProfile({sourceHeightM:part.height,eaveM:twoOneEaveM,ridgeM:twoOneRidgeM,approximateRangeM:[16.4,19.5],
  across:cross,atticLights:false,material:"fadedZincRoof",stationIds:stations},hull.map(offset),roof,d);
 for(const tri of facets)for(let i=2;i<tri.length;i++)profile.slope([offset(tri[0]!),offset(tri[i-1]!),offset(tri[i]!)]);
 for(const [a,b] of edges.values()){
  const dx=b[0]-a[0],dz=b[1]-a[1];if(Math.hypot(dx,dz)<.0001)continue;
  // Triangulated source is not required to have one winding. Pick the actual
  // exposed side from the complete polygon covering this boundary.
  const key=(p:XZ)=>p.map(t=>t.toFixed(5)).join(",");
  const owner=facets.find(f=>f.some((p,i)=>key(p)===key(a)&&key(f[(i+1)%f.length]!)===key(b)));
  if(!owner)continue;
  const area=owner.reduce((sum,p,i)=>{const q=owner[(i+1)%owner.length]!;return sum+p[0]*q[1]-q[0]*p[1];},0),sign=Math.sign(area);
  profile.wall(roof+".roofEnd",offset(a),offset(b),"rust",[dz*sign,0,-dx*sign]);
 }
 const rs=(u:number,v:number,h:number):XYZ=>[(u+split)*axial[0]+v*cross[0]-ox,h,(u+split)*axial[1]+v*cross[1]-oz];
 const elev=(v:number)=>twoOneRidgeM-(twoOneRidgeM-twoOneEaveM)*Math.abs(v-crossMid)/((crossHi-crossLo)/2);
 // Small opposing zinc dormers are attached to the visible slope. Keep their
 // low side embedded in the roof; never place an isolated black pyramid.
 for(const side of [-1,1] as const)for(const [i,t] of (side>0?[.118,.266,.729,.897]:[.402,.694]).entries()){
  const u=t*last,base=crossMid+side*(crossHi-crossLo)*.32,ridge=base-side*1.52,w=.83;
  const lo=elev(base)-.022,hi=lo+.91;
  const lb=rs(u-w,base,lo),rb=rs(u+w,base,lo),p=rs(u,base,hi),end=rs(u,ridge,elev(ridge)-.025);
  const name=roof+".dormer."+side+"."+i;
  d.tri(name+".front","roofDormerFace","shopCharcoal",lb,rb,p,[side*cross[0],0,side*cross[1]]);
  d.tri(name+".left","roofDormerCap","fadedZincRoof",lb,p,end,[0,1,0]);
  d.tri(name+".right","roofDormerCap","fadedZincRoof",p,rb,end,[0,1,0]);
 }
 for(const [i,frac] of [.367,.473,.585].entries()){
  const u=frac*last,v=crossMid+.12,low=elev(v)-.19,top=twoOneMaxM-(i===1?0:.15);
  d.box(roof+".stack."+i,"roofStack","rust",rs(u,v,(low+top)*.5),axial,cross,.53,top-low,.63);
  if(d.lod==="near")d.box(roof+".stackCap."+i,"roofFlashing","darkBrick",rs(u,v,top-.0265),axial,cross,.62,.053,.71);
 }
}
