import {drawSadovyyVerge} from "./sadovyy-verge";
import type {Survey,XYZ} from "../../../../../../construction/observed-model";
import data from "./sadovyy-mouth.json";
export const southCentralStreetCell=data.cell;
export const southCentralStreetSources=Object.freeze({lane:data.owner,main:data.main,walk:data.footway,verges:data.vergeSources});
type P=readonly number[];
const vertex=(v:P,y:number):XYZ=>[v[0]!,y,v[1]!];
/**
 * The two native lawn tips and the genuine matched Sadovyy Lane centreline
 * locate this little paved splay. Both public street photographs show an open
 * asphalt mouth between raised grass strips and a continuous unpainted footway.
 * No guess about private driveways, public parking stalls or their orientation.
 */
export function drawSouthCentralStreets(s:Survey) {
 drawSadovyyVerge(s);
 const stem="sc.road20324980.sadovyyMouth";
 // This is the polygon difference of the observed splay minus *all three*
 // existing source ribbons. No coplanar second road, and cars are not drawn.
 for(const a of data.shoulders){s.tri(stem+".wear","roadShoulder","roadWingTarmac",vertex(a[0]!,.024),vertex(a[1]!,.024),vertex(a[2]!,.024),[0,1,0]);}
 for(const [side,corner] of [["west",data.west],["east",data.east]] as const){
  // The mapped lawn boundary continues along the main road. End this small
  // survey at its last locally observed portion, not one block into the bend.
  const source=side==="west"?[6.64,-352.86]:[158.77,-366.19],x=side==="west"?38:95.75,first=corner[0]!,t=(x-first[0]!)/(source[0]!-first[0]!);
  const end=[x,first[1]!+t*(source[1]!-first[1]!)],line=[end,corner[0]!.map((c,i)=>c*.02+end[i]!*.98),...corner];
  const orientation=side==="west"?-1:1,span=s.lod==="far"?.15:.19;
  // Joins use a bounded miter of consecutive surveyed segments. This keeps
  // both rounded returns connected and prevents the usual open wedge at a
  // sharp elbow. Grass-side inset only: the curb does not obstruct the lane.
  const norm=(a:P,b:P):P=>{const x=b[0]!-a[0]!,z=b[1]!-a[1]!,l=Math.hypot(x,z)||1;return [orientation*(-z/l),orientation*x/l];};
  const edges=line.slice(1).map((b,i)=>norm(line[i]!,b));
  const inner=line.map((p,i)=>{const a=edges[Math.max(0,i-1)]!,b=edges[Math.min(edges.length-1,i)]!,x=a[0]!+b[0]!,z=a[1]!+b[1]!,l=Math.hypot(x,z)||1,k=span/Math.max(.5,x/l*b[0]!+z/l*b[1]!);return [p[0]!+x/l*k,p[1]!+z/l*k];});
  const height=(i:number)=>i===0?.04:i===line.length-1?.058:.136;
  for(let i=1;i<line.length;i++){const a=line[i-1]!,b=line[i]!,u=inner[i-1]!,v=inner[i]!,id=stem+"."+side+".kerb"+i,nn=edges[i-1]!;
   s.quad(id+".top","publicKerb","sill",vertex(a,height(i-1)),vertex(b,height(i)),vertex(v,height(i)),vertex(u,height(i-1)),[0,1,0]);
   s.quad(id+".face","publicKerb","seamConcrete",vertex(a,.018),vertex(b,.018),vertex(b,height(i)),vertex(a,height(i-1)),[-nn[0]!,0,-nn[1]!]);
   if(s.lod==="near")s.quad(id+".inside","publicKerb","stone",vertex(u,.012),vertex(v,.012),vertex(v,height(i)),vertex(u,height(i-1)),[nn[0]!,0,nn[1]!]);
  }
 }
}
