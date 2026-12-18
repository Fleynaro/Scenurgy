import type { ArchiveBuilding, CM } from "../../../area/types";
import type { Ink, Survey, XYZ, XZ } from "../../../../../construction/observed-model";

/** Four actual source walls in a stable local frame. Photo owners may add exterior finish,
 * but this helper never estimates a corner or derives a new floor plan from pixels. */
export type Direction="north"|"east"|"south"|"west";
export interface ObservedWall {
 readonly a:XZ; readonly b:XZ; readonly normal:XYZ; readonly length:number;
 at(u:number,y:number,offset?:number):XYZ;
}
const metres=([x,z]:CM):XZ=>[x/100,z/100];
const average=(a:XZ,b:XZ):XZ=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
const cross=(a:XZ,b:XZ,c:XZ)=>(b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]);
export function nativeRectangle(g:ArchiveBuilding,id:string) {
 const part=g.parts[0],poly=part?.polys[0],ring=poly?.rings[0];
 if(g.id!==id||g.parts.length!==1||part?.id!==id||part.polys.length!==1||poly?.rings.length!==1||ring?.length!==4)return;
 const p=ring.map(metres), turns=p.map((a,i)=>cross(a,p[(i+1)%4]!,p[(i+2)%4]!));
 if(turns.some(n=>Math.sign(n)!==Math.sign(turns[0]!)||Math.abs(n)<.01))return;
 const c=average(average(p[0]!,p[1]!),average(p[2]!,p[3]!));
 const walls={} as Partial<Record<Direction,ObservedWall>>;
 for(let i=0;i<4;i++){
  const start=p[i]!,end=p[(i+1)%4]!, mid=average(start,end), dx=mid[0]-c[0], dz=mid[1]-c[1];
  const direction:Direction=Math.abs(dx)>Math.abs(dz)?dx>0?"east":"west":dz>0?"north":"south";
  if(walls[direction])return;
  // Coordinate u is west-to-east on broad faces and south-to-north on the ends,
  // independent of source winding/order and stable against LOD changes.
  const k=direction==="north"||direction==="south"?0:1;
  const [a,b]=start[k]<end[k]?[start,end]:[end,start],diff=[b[0]-a[0],b[1]-a[1]] as const;
  const length=Math.hypot(...diff);if(length<.1)return;
  const sign=(diff[1]*dx-diff[0]*dz)>0?1:-1;
  const normal:XYZ=[sign*diff[1]/length,0,-sign*diff[0]/length];
  walls[direction]={a,b,normal,length,at:(u,y,d=0)=>[a[0]+diff[0]*u+normal[0]*d,y,a[1]+diff[1]*u+normal[2]*d]};
 }
 return {p,c,walls:walls as Record<Direction,ObservedWall>};
}
export function across(s:Survey,w:ObservedWall,id:string,kind:string,ink:Ink,u0:number,u1:number,y0:number,y1:number,d=0){
 if(y1<=y0||u1<=u0)return;
 s.quad(id,kind,ink,w.at(u0,y0,d),w.at(u1,y0,d),w.at(u1,y1,d),w.at(u0,y1,d),w.normal);
}
const yz=([x,z]:XZ,y:number):XYZ=>[x,y,z];
export function shallowRoof(s:Survey, id:string, ring:readonly XZ[], center:XZ, eave:number, peak:number, overhang:number, ink:Ink, under:Ink){
 for(let i=0;i<4;i++){
  const offset=(p:XZ):XZ=>{const x=p[0]-center[0],z=p[1]-center[1],d=overhang/Math.hypot(x,z);return [p[0]+x*d,p[1]+z*d];};
  const a=offset(ring[i]!),b=offset(ring[(i+1)%4]!),apex=yz(center,peak);
  const mid=average(a,b),out:XYZ=[mid[0]-center[0],0,mid[1]-center[1]];
  s.tri(id+".roof","partialPhotoRoof",ink,yz(a,eave+.09),yz(b,eave+.09),apex,[0,1,0]);
  s.quad(id+".fascia","partialPhotoRoofEdge",under,yz(a,eave-.15),yz(b,eave-.15),yz(b,eave+.09),yz(a,eave+.09),out);
  s.tri(id+".soffit","partialPhotoRoofEdge",under,yz(a,eave-.15),yz(b,eave-.15),yz(center,eave-.15),[0,-1,0]);
 }
}
