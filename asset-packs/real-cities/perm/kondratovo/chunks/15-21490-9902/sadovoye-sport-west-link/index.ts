import type {Survey,XYZ,XZ,Ink} from "../../../../../construction/observed-model";
import source from "./source.json";
import geometry from "./link.generated.json";

type Box=readonly [number,number,number,number];
type Geometry=Readonly<Partial<Record<"walk"|"apron"|"lawn"|"curb"|"rail",readonly number[][][]>>>;
const p=(v:readonly number[]):XZ=>[v[0]!,v[1]!];
const cells=geometry.cells as Readonly<Record<string,Geometry>>;
export const sadovoyeSportWestLinkSource=source, sadovoyeSportWestLinkGeometry=geometry;
const bounds:Record<string,Box>={};
for(const [id,g] of Object.entries(cells)){
 const points=Object.values(g).flat(2);
 const x=points.map(t=>t[0]!),z=points.map(t=>t[1]!);
 bounds[id]=[Math.min(...x)-.12,Math.min(...z)-.12,Math.max(...x)+.12,Math.max(...z)+.12];
}
export const sadovoyeSportWestLinkBounds=Object.freeze(bounds);
const key="kondratovo.sadovoye.sportsWest14227912";
const spec:{
 readonly [K in "walk"|"apron"|"lawn"]:{readonly y:number;readonly ink:Ink;readonly surface:string}
}={
 walk:{y:.100,ink:"footwayLinkPaving",surface:"archivedPublicSidewalk"},
 apron:{y:.037,ink:"roadWingTarmac",surface:"observedSportsFrontageApron"},
 lawn:{y:.078,ink:"roadsideTurf",surface:"observedNarrowVerge"},
};
/** Right-hand pale vertical steel enclosure from the western public 360s.
 * Fence trace is the paired archived ring. Span widths/rails are photo estimates. */
function rail(s:Survey,a:XZ,b:XZ,n:number){
 const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz),u:XZ=[dx/l,dz/l],v:XZ=[-u[1],u[0]];
 const at=(d:number,Y:number):XYZ=>[a[0]+u[0]*d,Y,a[1]+u[1]*d];
 const name=key+".fence";
 const tone:Ink=n%7===0?"panelConcrete":"shutterBuff";
 s.box(name+".post","sportsFencePost",tone,at(.027,.76),u,v,.078,1.49,.077);
 for(const yy of s.lod==="near"?[.319,1.106]:[.34,1.095])
  s.box(name+".rails","sportsFenceRails",tone,at(l*.5,yy),u,v,l,.022,.025);
 const count=Math.floor(l/(s.lod==="near"?.195:.32));
 const outward:XYZ=[v[0],0,v[1]];
 for(let i=1;i<=count;i++){
  const t=i*l/(count+1),top=1.337-.07*Math.sin(i/(count+1)*Math.PI);
  if(s.lod==="near")s.box(name+".vertical","sportsFenceSpindles",tone,at(t,(top+.14)*.5),u,v,.017,top-.14,.017);
  else{
   const [x0,x1,y0,y1]=[at(t-.013,.15),at(t+.013,.15),at(t-.013,top),at(t+.013,top)] as const;
   s.quad(name+".vertical","sportsFenceSpindles",tone,x0,x1,y1,y0,outward);
   s.quad(name+".vertical","sportsFenceSpindles",tone,x1,x0,y0,y1,[-outward[0],0,-outward[2]]);
  }
 }
}
export function drawSadovoyeSportWestLink(s:Survey,cell?:string,detailed=true){
 let surfaceTriangles=0,railSections=0,curbSections=0;
 for(const id of cell!==undefined?[cell]:Object.keys(cells)){
  const g=cells[id];if(!g)continue;
  for(const kind of ["walk","apron","lawn"] as const){
   const {y,ink,surface}=spec[kind],at=(p:readonly number[]):XYZ=>[p[0]!,y,p[1]!];
   for(const [a,b,c] of g[kind]??[]){
    if(!a||!b||!c)throw Error("Invalid triangulated sports frontage");
    s.tri(key+"."+kind+"."+id,surface,ink,at(a),at(b),at(c),[0,1,0]);
    surfaceTriangles++;
   }
  }
  if(!detailed||s.lod==="far")continue;
  for(const [a,b] of g.curb??[]){
   if(!a||!b)continue;
   const dx=b[0]!-a[0]!,dz=b[1]!-a[1]!,l=Math.hypot(dx,dz),u:XZ=[dx/l,dz/l],n:XZ=[-u[1],u[0]];
   s.box(key+".curb","lowObservedCurb",curbSections%9===3?"panelConcrete":"sill",[(a[0]!+b[0]!)*.5,.052,(a[1]!+b[1]!)*.5],u,n,l,.103,.124);
   curbSections++;
  }
  for(const [a,b] of g.rail??[]){if(a&&b)rail(s,p(a),p(b),railSections++);}
 }
 return {surfaceTriangles,railSections,curbSections,noRoutingChange:true};
}