import {observedCard,Survey,type XZ,type XYZ} from "../../../../construction/observed-model";
import {nativeModel} from "../../native-frame";
import type {AreaTile,CM} from "../../area/types";
import {greenContains} from "./kama-public-planting";

/** One visible raised metal span on the long shop-side verge, not the opposite
 * traffic-island rail. Public close and oblique views agree on its silhouette.
 * Positions are approximate relative to native turf and sidewalk, not an
 * engineering survey or a record of what is below the turf. */
export const kamaVergeSpanEvidence={
 sourceTile:"15/21491/9903",cell:"x3-z-2",green:"3873338",road:"20308041",walk:"14531948",
 id:"kama.green3873338.raisedSilverSpan", uncertaintyM:1,
 witnesses:["1408442277_649011870_23_1759224104","1408439157_649011657_23_1759224109","1408444037_649010927_23_1759224098"],
 lowFoot:[322.88,-156.09],highFoot:[326.66,-156.24],
 axisHeight:.65,radius:.155,bendR:.23,
} as const;
const witness=kamaVergeSpanEvidence, dx=witness.highFoot[0]-witness.lowFoot[0],dz=witness.highFoot[1]-witness.lowFoot[1];
const length=Math.hypot(dx,dz), xAxis=dx/length,zAxis=dz/length;
const en=(along:number):XZ=>[witness.lowFoot[0]+xAxis*along,witness.lowFoot[1]+zAxis*along];

/** Horizontal distance to the clipped source centerline in the same frame.
 * Empty or degenerate line means that its reference cannot support a fit. */
function distanceToLine([x,z]:XZ,lines:readonly (readonly CM[])[]){
 let best=Infinity;
 for(const line of lines)for(let i=1;i<line.length;i++){
  const [a,b]=[line[i-1]!,line[i]!],ax=a[0]/100,az=a[1]/100,ux=(b[0]-a[0])/100,uz=(b[1]-a[1])/100,d2=ux*ux+uz*uz;
  if(d2<1e-8)continue;
  const t=Math.max(0,Math.min(1,((x-ax)*ux+(z-az)*uz)/d2));
  best=Math.min(best,Math.hypot(x-ax-ux*t,z-az-uz*t));
 }
 return best;
}
const stub={kamaPublicVergeSpans:0,kamaPublicVergeSpanM:0};
type Frame=readonly [along:number,y:number,alongTangent:number,verticalTangent:number,radius:number];
/** Single connected smooth tube. Analytic ring normals avoid flat shading along
 * the bends. Wall/ground intersections are buried only at the two visible feet. */
function span(s:Survey, offset:XZ=[0,0]){
 const {axisHeight:y,radius:r,bendR:b,id}=witness,belowGround=-.025,bendSteps=s.lod==="near"?7:s.lod==="mid"?5:3,sector=s.lod==="near"?16:s.lod==="mid"?12:8;
 const knots:Frame[]=[[0,belowGround,0,1,r]];
 for(let i=0;i<=bendSteps;i++){
  const p=Math.PI/2*i/bendSteps,c=Math.cos(p),t=Math.sin(p);
  knots.push([b*(1-c),y-b+b*t,t,c,r]);
 }
 // Two low relief sheath seams, visible up close. They share topology with the
 // surface instead of intersecting a second cylinder or adding a draw call.
 if(s.lod!=="far")for(const u of [.25,.79]){
  const o=length*u;
  knots.push([o-.040,y,1,0,r],[o-.025,y,1,0,r+.011],[o+.020,y,1,0,r+.011],[o+.037,y,1,0,r]);
 }
 for(let i=0;i<=bendSteps;i++){
  const p=Math.PI/2*i/bendSteps,c=Math.cos(p),t=Math.sin(p);
  knots.push([length-b+b*t,y-b+b*c,c,-t,r]);
 }
 knots.push([length,belowGround,0,-1,r]);
 const tube=knots.map(([along,h,alongT,verticalT,rr])=>{
  const [e,n]=en(along),center:XYZ=[e-offset[0],h,n-offset[1]];
  return {center,ring:Array.from({length:sector},(_,k)=>{
   const p=Math.PI*2*k/sector,c=Math.cos(p),t=Math.sin(p);
   const normal:XYZ=[verticalT*xAxis*c-zAxis*t,-alongT*c,verticalT*zAxis*c+xAxis*t];
   const p3:XYZ=[center[0]+rr*normal[0],center[1]+rr*normal[1],center[2]+rr*normal[2]];
   return {normal,p:p3};
  })};
 });
 for(let i=1;i<tube.length;i++)for(let j=0;j<sector;j++){
  const k=(j+1)%sector,a=tube[i-1]!.ring[j]!,b=tube[i-1]!.ring[k]!,c=tube[i]!.ring[j]!,d=tube[i]!.ring[k]!,
   away:XYZ=[a.normal[0]+d.normal[0],a.normal[1]+d.normal[1],a.normal[2]+d.normal[2]];
  s.tri(id+".tube","raisedVergeSteel","fadedZincRoof",a.p,b.p,d.p,away,[a.normal,b.normal,d.normal]);
  s.tri(id+".tube","raisedVergeSteel","fadedZincRoof",a.p,d.p,c.p,away,[a.normal,d.normal,c.normal]);
 }
 for(const v of [tube[0]!,tube.at(-1)!])for(let i=0;i<sector;i++)
  s.tri(id+".buriedFoot","groundContact","fadedZincRoof",v.center,v.ring[i]!.p,v.ring[(i+1)%sector]!.p,[0,-1,0]);
}
/** Draw once in the designated game cell, or once in a full survey. VMap still
 * owns the road, walk and lawn; none are replaced. Validate the entire small
 * envelope against those native inputs so a refit cannot block a path. */
export function drawKamaVergeSpan(s:Survey,tiles:readonly AreaTile[],cell?:string){
 if(cell&&cell!==witness.cell)return stub;
 const tile=tiles.find(t=>t.available&&t.key===witness.sourceTile);
 if(!tile)return stub;
 const turf=tile.streets.filter(f=>f.id===witness.green&&f.kind==="green").flatMap(f=>f.polys??[]);
 const road=tile.streets.find(f=>f.id===witness.road&&f.kind==="road"&&f.cls==="7")?.lines;
 const walk=tile.streets.find(f=>f.id===witness.walk&&f.kind==="walk")?.lines;
 if(!turf.length||!road?.length||!walk?.length)return stub;
 const radius=witness.radius+.045; // Conservative outline including seams. Half widths in area/draw.ts: 3.25m road, 0.8m walk.
 for(let i=0;i<=10;i++)for(let a=0;a<8;a++){
  const p=Math.PI*a/4,[e,n]=en(length*i/10),probe:XZ=[e+radius*Math.cos(p),n+radius*Math.sin(p)];
  const rd=distanceToLine(probe,road),wd=distanceToLine(probe,walk);
  if(!turf.some(q=>greenContains(q.rings,...probe))||!Number.isFinite(rd+wd)||rd<=3.25||wd<=.80)return stub;
 }
 span(s);
 return {kamaPublicVergeSpans:1,kamaPublicVergeSpanM:+length.toFixed(2)};
}

export const kamaVergeSpanCard=observedCard(
 "perm-kondratovo-kama-verge-span","Кондратово • металлическая дуга у Камской","Пермь / Кондратово / Улица",
 "Низкая металлическая дуга на газоне у торгового ряда. Положение и размер приближены по наружным видам; дорожные слои не изменены.",
 lod=>{const d=new Survey(lod);span(d,en(length*.5));return nativeModel(d.model({"Видимых деталей":1,"Пролёт, м":+length.toFixed(2)}));},
);
