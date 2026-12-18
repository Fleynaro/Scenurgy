import type {Survey,XYZ,Ink} from "../../../../../../construction/observed-model";
import source from "./source.json";
import geometry from "./link.generated.json";

type Box=readonly [number,number,number,number];
type Geometry=Readonly<Partial<Record<"walk"|"gravel",readonly number[][][]>>>;
const cells=geometry.cells as Readonly<Record<string,Geometry>>;
export const sadovoeSouthFootwaySource=source, sadovoeSouthFootwayGeometry=geometry;
const bounds:Record<string,Box>={};
for(const [id,g] of Object.entries(cells)){
 const p=Object.values(g).flat(2),xs=p.map(t=>t[0]!),zs=p.map(t=>t[1]!);
 bounds[id]=[Math.min(...xs),Math.min(...zs),Math.max(...xs),Math.max(...zs)];
}
export const sadovoeSouthFootwayBounds=Object.freeze(bounds);
const key="kondratovo.sadovoe.southFootwayJoin";
const up:XYZ=[0,1,0];
const frac=(i:number)=>{const a=Math.sin(i*41.779+7.61)*29461.135;return a-Math.floor(a);};
/** Photo-supported surface roughness near both accessible mouths, with
 * deterministic visual aggregate and no alteration of road physics. */
function grains(s:Survey,p:readonly XYZ[],seed:number,foot:boolean){
 const [a,b,c]=p;if(!a||!b||!c)return 0;
 const area=Math.abs((b[0]-a[0])*(c[2]-a[2])-(c[0]-a[0])*(b[2]-a[2]))*.5;
 const density=(s.lod==="near"?6.5:2.9)*(foot?.91:1);
 const count=Math.floor(area*density),id=key+(foot?".pathGrain":".wheelTrackGrain");
 for(let i=0;i<count;i++){
  const k=seed*163+i*37,v=Math.sqrt(.14+.72*frac(k+23)),u=.15+.70*frac(k+73);
  const x=a[0]*(1-v)+v*(b[0]*(1-u)+c[0]*u),z=a[2]*(1-v)+v*(b[2]*(1-u)+c[2]*u);
  const r=.009+.022*frac(k+13),size=.003+.007*frac(k+83),spin=frac(k+6)*Math.PI*2;
  const g=(i:number,dy:number):XYZ=>[x+Math.cos(i+spin)*r,a[1]+dy,z+Math.sin(i+spin)*r];
  const ink:Ink=frac(k+42)<.42?"stone":frac(k+42)<.72?"seamConcrete":"vergeDirtTread";
  s.tri(id,"visualAggregateGrain",ink,g(0,.001),g(2.094,size),g(4.189,.002),up);
 }
 return count;
}
export function drawSadovoeSouthFootwayJoin(s:Survey,cell?:string,detailed=true){
 let surfaceTriangles=0,aggregateGrains=0;
 for(const id of cell!==undefined?[cell]:Object.keys(cells)){
  const g=cells[id];if(!g)continue;
  for(const kind of ["walk","gravel"] as const){
   const foot=kind==="walk",at=(p:readonly number[]):XYZ=>[p[0]!,foot?.037:.031,p[1]!];
   for(const [a,b,c] of g[kind]??[]){
    if(!a||!b||!c)throw Error("Invalid triangulated Sadovoe footway");
    const P=[at(a),at(b),at(c)] as const;
    s.tri(key+"."+kind+"."+id,foot?"mappedUnpavedFootway":"observedAggregateOnExistingLane","vergeDirtTread",P[0],P[1],P[2],up);
    if(detailed&&s.lod!=="far")aggregateGrains+=grains(s,P,surfaceTriangles,foot);
    surfaceTriangles++;
   }
  }
 }
 return {surfaceTriangles,aggregateGrains,noRoutingChange:true};
}