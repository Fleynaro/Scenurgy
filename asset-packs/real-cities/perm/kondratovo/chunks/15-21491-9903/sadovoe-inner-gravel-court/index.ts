import type {Survey,XYZ,Ink,XZ} from "../../../../../construction/observed-model";
import {multiStemDeciduous} from "../../../../../construction/multi-stem-deciduous";
import type {AreaTile,CM} from "../../../area/types";
import source from "./source.json";
import geometry from "./court.generated.json";

export const sadovoeInnerGravelCourtSource=source, sadovoeInnerGravelCourtGeometry=geometry;
export const sadovoeInnerGravelCourtCells=["x2-z-4","x3-z-3","x3-z-4"] as const;
type Surface="west"|"inner"|"walk"|"soil"|"rail";
const cells:Readonly<Record<string,Partial<Record<Surface,number[][][]>>>>=geometry.cells;
const inks:Readonly<Record<"west"|"inner"|"walk"|"soil",readonly [number,Ink,string]>>={
 west:[.027,"stone","dustyCourtGravel"],
 inner:[.024,"sill","observedPaleRoadsideAggregate"],
 walk:[.063,"pavement","protectedWalkShoulder"],soil:[.017,"soil","exposedTreeFoot"],
};
const key="sadovoe.innerGravelCourt", up:XYZ=[0,1,0];
const cellAt=(e:number,n:number)=>"x"+Math.floor(e/96)+"-z"+Math.floor(n/96);
const point=(p:readonly number[]):XZ=>[p[0]!,p[1]!];
const frac=(i:number)=>{const a=Math.sin(i*44.721+2.6)*38754.28;return a-Math.floor(a);};
function scatter(s:Survey,[a,b,c]:readonly [XYZ,XYZ,XYZ],seed:number,rich:boolean){
 if(s.lod==="far")return 0;
 const area=Math.abs((b[0]-a[0])*(c[2]-a[2])-(c[0]-a[0])*(b[2]-a[2]))*.5;
 const count=Math.floor(area*(s.lod==="near"?3.2:1.04)),tag=key+".aggregate";
 for(let j=0;j<count;j++){
  const k=seed*117+j*37,u=Math.sqrt(.14+.72*frac(k+23)),v=.09+.82*frac(k+73);
  const x=a[0]*(1-u)+u*(b[0]*(1-v)+c[0]*v),z=a[2]*(1-u)+u*(b[2]*(1-v)+c[2]*v);
  const r=.022+.036*frac(k+13),size=.003+.007*frac(k+83),spin=frac(k+6)*Math.PI*2;
  const p=(a0:number,h:number):XYZ=>[x+Math.cos(a0+spin)*r,a[1]+h,z+Math.sin(a0+spin)*r];
  const shade=frac(k+51),ink:Ink=shade<.33?"stone":shade<.67?"sill":rich?"chalk":"shutterBuff";
  s.tri(tag,"proceduralOpenAggregateGrain",ink,p(0,.001),p(2.094,size),p(4.189,.002),up);
 }
 return count;
}
/** Paired low X-spans found along the original lane, open at both ends.
 * The diagonal is decorative across each lateral panel, never across the footway. */
function rail(s:Survey,a:XZ,b:XZ,j:number){
 const tag=key+".guard",dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz),u:XZ=[dx/l,dz/l],n:XZ=[-u[1],u[0]];
 const at=(t:number,y:number):XYZ=>[a[0]+u[0]*t,y,a[1]+u[1]*t];
 const paint:Ink=j%7===4?"warmBand":"shutterJoint";
 s.box(tag+".post","squarePaleGuardPost",paint,at(.027,.37),u,n,.063,.74,.069);
 if(j%10===9)s.box(tag+".post","squarePaleGuardPost",paint,at(l-.028,.37),u,n,.063,.74,.069);
 s.box(tag+".top","plainPaleTopGuard",paint,at(l*.5,.706),u,n,l,.036,.034);
 s.box(tag+".bottom","weatheredLowerGuard",paint,at(l*.5,.155),u,n,l,.033,.031);
 if(s.lod!=="far")for(const sign of [-1,1]){
  const h=sign===1?.18:.653,H=sign===1?.653:.18;
  s.rod(tag+".brace","crossedSteelGuardBrace",paint,at(.065,h),at(l-.065,H),.016,.016,s.lod==="near"?5:4);
 }
}
export function drawSadovoeInnerGravelCourt(s:Survey,cell?:string){
 let triangles=0,sections=0,trees=0,grains=0;
 for(const id of cell!==undefined?[cell]:sadovoeInnerGravelCourtCells){
  const piece=cells[id];if(!piece)continue;
  for(const kind of ["west","inner","walk","soil"] as const){
   const [height,ink,part]=inks[kind],p=(v:readonly number[]):XYZ=>[v[0]!,height,v[1]!];
   for(const [a,b,c] of piece[kind]??[])if(a&&b&&c){
    const tri=[p(a),p(b),p(c)] as const;
    s.tri(key+"."+kind+"."+id,part,ink,...tri,up);triangles++;
    if(kind==="west"||kind==="inner")grains+=scatter(s,tri,triangles,kind==="inner");
   }
  }
  for(const [i,[a,b]] of (piece.rail??[]).entries())if(a&&b){rail(s,point(a),point(b),i);sections++;}
  for(const [i,t] of source.treeIslands.entries()){
   const at=point(t.at);if(cellAt(...at)!==id)continue;
   multiStemDeciduous(s,key+".tree"+i,{at,spread:point(t.crown),height:t.height,crownBase:i===3?1.57:2.20,
     stems:i%2===0?3:2,phase:1.21+i*.91,seed:537+i*248,drift:[-.16,.19]});
   trees++;
  }
 }
 return {triangles,sections,trees,grains};
}

/** Trim only the exact old axial tail that currently appears over the asphalt.
 * Rounded coordinates match the archive point in its owner cell and full tile. */
export function sadovoeInnerGravelCourtTiles(tiles:readonly AreaTile[]):readonly AreaTile[]{
 const [x,z]=source.southPathEndCM,nEdge=source.southClipNorthCM;
 const atOld=(p:CM)=>p[0]===x&&p[1]===z;
 return tiles.map(t=>{
  if(t.key!=="15/21491/9903")return t;
  const keep=t.streets.map(f=>{
   if(f.id!==source.centralPath||f.kind!=="walk"||!f.lines)return f;
   const lines=f.lines.map(l=>{
    if(l.length<2)return l;
    const direct=atOld(l[l.length-1]!),reverse=atOld(l[0]!);
    if(!direct&&!reverse)return l;
    const first=direct?l[l.length-2]!:l[1]!,last=direct?l[l.length-1]!:l[0]!;
    if(first[1]<=nEdge)return l;
    const h=(nEdge-first[1])/(last[1]-first[1]),q:CM=[Math.round(first[0]+h*(last[0]-first[0])),nEdge];
    return direct?[...l.slice(0,-1),q]:[q,...l.slice(1)];
   });
   return lines.every((l,j)=>l===f.lines![j])?f:{...f,lines};
  });
  return keep.every((f,j)=>f===t.streets[j])?t:{...t,streets:keep};
 });
}
