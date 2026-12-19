import throat from "./vod-slobodskaya-throat.generated.json";
import {drawVodDirt19168465,vodDirt19168465Bounds} from "./vod-19168465-open";
import type {Survey,XYZ,XZ,Ink} from "../../../../../construction/observed-model";
import source from "./source.json";
import geometry from "./verge.generated.json";
type Box=readonly [number,number,number,number];
type Lane="soil"|"turf"|"patch";
interface RenderCell {
 readonly soil?:readonly number[][][];
 readonly turf?:readonly number[][][];
 readonly patch?:readonly number[][][];
 readonly curb?:readonly number[][][];
 readonly tuft?:readonly number[][];
}
const cells=geometry.cells as Readonly<Record<string,RenderCell>>;
export const lowerSlobodskayaVergeSource=source,lowerSlobodskayaVergeGeometry=geometry;
export const vodSlobodskayaThroat=throat;
const throatTufts=new Set(throat.keepTuftIndices);
const spec={
 soil:{y:.008,ink:"vergeDirtTread",kind:"photographedEarthShoulder"},
 turf:{y:.012,ink:"roadsideTurf",kind:"photographedTurfShoulder"},
 patch:{y:.031,ink:"roadWearDark",kind:"observedAsphaltRepair"},
} as const satisfies Record<Lane,{y:number;ink:Ink;kind:string}>;
const key="kondratovo.lowerSlobodskaya.northOfGate";
const bounds:Record<string,Box>={};
for(const [id,p] of Object.entries(cells)){
 const raw=[...(p.soil??[]),...(p.turf??[]),...(p.patch??[]),...(p.curb??[])].flat();
 const e=raw.map(p=>p[0]!),n=raw.map(p=>p[1]!);
 bounds[id]=[Math.min(...e)-.16,Math.min(...n)-.16,Math.max(...e)+.16,Math.max(...n)+.16];
}
for(const [id,p] of Object.entries(vodDirt19168465Bounds)){
 const a=bounds[id];bounds[id]=a?[Math.min(a[0],p[0]),Math.min(a[1],p[1]),Math.max(a[2],p[2]),Math.max(a[3],p[3])]:p;
}
const apronPoints=[...throat.paved,...throat.dryWear].flat();
const previous=bounds[throat.cell]!;
bounds[throat.cell]=[
 Math.min(previous[0],...apronPoints.map(p=>p[0]!)),Math.min(previous[1],...apronPoints.map(p=>p[1]!)),
 Math.max(previous[2],...apronPoints.map(p=>p[0]!)),Math.max(previous[3],...apronPoints.map(p=>p[1]!)),
];
export const lowerSlobodskayaVergeBounds=Object.freeze(bounds);

/** Actual small 3D leaves. Stem densities stand in for observed mixed plants;
 * they aren't supposed to be identities or positions of particular weeds. */
function blades(s:Survey,x:number,z:number,h:number,spin:number,seed:number){
 const kind="shoulderGrassBlade",ground=.015,stem=key+".grass";
 const color:Ink=seed%9<2?"canopyFadedOchre":seed%4===0?"leaf3":"leaf2";
 const count=s.lod==="near"?4:2;
 for(let i=0;i<count;i++){
  const a=spin+i*2.39,b=.020+.003*(i%3),rise=h*(.81+.08*i),dir:XZ=[Math.cos(a),Math.sin(a)];
  const lean=rise*(.21+.068*i);
  const a0:XYZ=[x-dir[1]*b,ground,z+dir[0]*b],a1:XYZ=[x+dir[1]*b,ground,z-dir[0]*b];
  const m0:XYZ=[x+dir[0]*lean*.51-dir[1]*b*.53,ground+rise*.57,z+dir[1]*lean*.51+dir[0]*b*.53];
  const m1:XYZ=[x+dir[0]*lean*.51+dir[1]*b*.53,ground+rise*.57,z+dir[1]*lean*.51-dir[0]*b*.53];
  const tip:XYZ=[x+dir[0]*lean,ground+rise,z+dir[1]*lean];
  const n:XYZ=[dir[0],.28,dir[1]],nn:XYZ=[-dir[0],.13,-dir[1]];
  s.quad(stem,kind,color,a0,a1,m1,m0,n);
  s.tri(stem,kind,color,m0,m1,tip,n);
  if(s.lod==="near"){
   s.quad(stem,kind,color,a1,a0,m0,m1,nn);
   s.tri(stem,kind,color,m1,m0,tip,nn);
  }
 }
}
export function drawLowerSlobodskayaVerge(s:Survey,cell?:string,detailed=true){
 let surfaceTriangles=0,tuftCount=0,curbSections=0;
 for(const id of cell===undefined?Object.keys(cells):[cell]){
  const m=cells[id];if(!m)continue;
  for(const kind of ["soil","turf","patch"] as const){
   const z=spec[kind],pt=(p:readonly number[]):XYZ=>[p[0]!,z.y,p[1]!];
   const rows=id===throat.cell&&kind!=="patch"?throat.clipped[kind]:m[kind]??[];
   for(const [a,b,c] of rows){
    if(!a||!b||!c)throw Error("Invalid shoulder triangle");
    s.tri(key+"."+kind+"."+id,z.kind,z.ink,pt(a),pt(b),pt(c),[0,1,0]);
    surfaceTriangles++;
   }
  }
  if(id===throat.cell){
   // Share nominal road height with the old carriageway, while the
   // generated plan excludes the adjacent asphalt, walk, apron and curb.
   const pt=(p:readonly number[]):XYZ=>[p[0]!,.025,p[1]!];
   for(const [rows,ink,kind] of [[throat.paved,"pavement","observedPaleThroat"],[throat.dryWear,"roadWearDry","observedThroatWear"]] as const){
    for(const [a,b,c] of rows){s.tri("kondratovo.vodSlobodskayaThroat."+kind+"."+id,kind,ink,pt(a!),pt(b!),pt(c!),[0,1,0]);surfaceTriangles++;}
   }
  }
  if(!detailed||s.lod==="far")continue;
  for(const [a,b] of m.curb??[]){
   if(!a||!b)continue;
   const dx=b[0]!-a[0]!,dz=b[1]!-a[1]!,l=Math.hypot(dx,dz);
   if(l<.005)continue;
   const u:XZ=[dx/l,dz/l],n:XZ=[-u[1],u[0]],base=source.curb.heightM;
   const ink=curbSections%9===4?"panelConcrete":"sill";
   s.box(key+".curb."+id,"observedWestCurb",ink,[(a[0]!+b[0]!)*.5,base*.5,(a[1]!+b[1]!)*.5],u,n,l,base,source.curb.widthM);
   curbSections++;
  }
  for(const [i,r] of (m.tuft??[]).entries()){
   if(id===throat.cell&&!throatTufts.has(i))continue;
   if(s.lod==="mid"&&r[4]!%3!==0)continue;
   blades(s,r[0]!,r[1]!,r[2]!,r[3]!,r[4]!);
   tuftCount++;
  }
 }
 const openPath=drawVodDirt19168465(s,cell,detailed);
 return {surfaceTriangles:surfaceTriangles+openPath.surfaceTriangles,tuftCount:tuftCount+openPath.tuftCount,curbSections,noNewCarriageway:true};
}