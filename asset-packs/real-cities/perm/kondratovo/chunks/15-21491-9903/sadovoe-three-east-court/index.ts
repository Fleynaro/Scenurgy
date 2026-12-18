import type {Survey,XYZ,XZ,Ink} from "../../../../../construction/observed-model";
import {deciduousCrown} from "../../../../../construction/multi-stem-deciduous";
import type {AreaTile} from "../../../area/types";
import house from "../southeast-first-pass/residential-three.source.json";
import source from "./source.json";
import geometry from "./walk.generated.json";

export const sadovoeThreeEastCourtEvidence=source, sadovoeThreeEastCourtGeometry=geometry;
export const sadovoeThreeEastCourtCells=["x4-z-5"] as const;
const cell=sadovoeThreeEastCourtCells[0],root="sadovoe.no3.eastCourt",up:XYZ=[0,1,0];
const to=(p:readonly number[]):XZ=>[p[0]!,p[1]!];
const ring=house.parts[0]!.polys[0]!.rings[0]!;
const frame=(a:XZ,b:XZ)=>{
 const l=Math.hypot(b[0]-a[0],b[1]-a[1]),u:XZ=[(b[0]-a[0])/l,(b[1]-a[1])/l],n:XZ=[-u[1],u[0]];
 return {l,u,n};
};
function face(w:typeof source.porchApproaches[number]){
 const a=to(ring[w.edge]!.map(x=>x/100)),b=to(ring[(w.edge+1)%ring.length]!.map(x=>x/100));
 const {u,n}=frame(a,b),origin:XZ=[a[0]+u[0]*w.atM,a[1]+u[1]*w.atM];
 return {u,n,origin};
}
function threshold(s:Survey,p:typeof source.porchApproaches[number]){
 const id=root+".entrance."+p.entrance,{u,n,origin}=face(p);
 const at=(d:number,h:number,t:number):XYZ=>[origin[0]+u[0]*d+n[0]*t,h,origin[1]+u[1]*d+n[1]*t];
 const box=(tag:string,part:string,ink:Ink,d:number,y:number,t:number,w:number,h:number,depth:number)=>s.box(id+tag,part,ink,at(d,y,t),u,n,w,h,depth);
 // №4 has its own existing white canopy and landing in the original house builder.
 if(p.capDepth===0)return;
 const w=p.roofWidth,depth=p.capDepth,edge=w/2;
 box(".cap","projectingWhiteConcretePorchCap","chalk",0,2.935,depth/2,w,.365,depth);
 for(const sign of [-1,1]){
  box(".jam","slottedConcreteSidePier","chalk",sign*(edge-.145),1.46,depth*.53,.29,2.68,depth*.84);
  if(w>3&&s.lod!=="far")box(".jambInner","slenderInsetSidePier","sill",sign*(edge-.485),1.47,depth*.58,.226,2.54,depth*.72);
 }
 // The grey doors stay painted by the surveyed owner; do not generate a
 // second panel or change individual panel layout. The stairs are roofed.
 box(".landing","observedConcreteEntranceLanding","stone",0,.098,(p.landingDepth-.32)/2,w,.193,p.landingDepth-.32);
 box(".bottomTread","publicLowEntranceTread","sill",0,.049,p.landingDepth-.16,w,.096,.32);
 if(s.lod!=="far")box(".dripEdge","canopyDripEdge","sill",0,2.773,depth-.005,w,.042,.044);
}
function curb(s:Survey,k:number,a:XZ,b:XZ){
 const {l,u,n}=frame(a,b),id=root+".curb"+k;
 const at=(d:number,y:number,r:number):XYZ=>[a[0]+u[0]*d+n[0]*r,y,a[1]+u[1]*d+n[1]*r];
 const h=.083+(k%7===2?.007:0);
 s.quad(id+".face","publicConcreteCurbFace","panelConcrete",at(0,.026,.057),at(l,.026,.057),at(l,h,.057),at(0,h,.057),[n[0],0,n[1]]);
 s.quad(id+".crown","roughConcreteCurbCrown",k%9===1?"stone":"sill",at(0,h,.057),at(l,h,.057),at(l,h+.013,-.064),at(0,h+.013,-.064),up);
 s.quad(id+".back","publicConcreteCurbBack","seamConcrete",at(0,.017,-.064),at(l,.017,-.064),at(l,h+.013,-.064),at(0,h+.013,-.064),[-n[0],0,-n[1]]);
}
function shrubs(s:Survey,row:readonly number[],k:number){
 const [x,z,r,h]=row;if(x===undefined||z===undefined||r===undefined||h===undefined)return;
 const id=root+".garden."+k,c=s.lod==="near"?8:s.lod==="mid"?5:3;
 for(let j=0;j<c;j++){
  const a=2.39996*j+.81*k,t=.17+r*.20*(j%3),xx=x+Math.sin(a)*t,zz=z+Math.cos(a)*t*.83,y=h*(.38+.10*(j%6));
  if(j<4)s.rod(id+".stem","streetfrontShrubStem","bark",[x,.012,z],[xx,y,zz],.018,.009,s.lod==="near"?5:4);
  deciduousCrown(s,id,[xx,y,zz],[r*(.39+(j%3)*.035),h*.35,r*.44],a,j%5===3?"canopyFadedOchre":j%3===0?"canopyCool":"canopyOlive",true);
 }
}
function seat(s:Survey){
 const [a,b]=source.bench.ends.map(to);if(!a||!b)return;
 const {u,n,l}=frame(a,b),id=root+".thresholdBench";
 const at=(d:number,y:number,r:number):XYZ=>[a[0]+u[0]*d+n[0]*r,y,a[1]+u[1]*d+n[1]*r];
 for(const d of [.15,l-.15])for(const r of [-.135,.135])s.box(id+".leg","weatheredBenchLeg","seamConcrete",at(d,.216,r),u,n,.059,.414,.067);
 for(const edge of [-.139,-.043,.053,.149])s.box(id+".seat","weatheredGreenBenchSlat",edge===.149?"weatheredTealRoof":"weatheredGreenRoof",at(l/2,.435,edge),u,n,l,.045,.086);
}
export function drawSadovoeThreeEastCourt(s:Survey,id:string=cell){
 if(id!==cell)return {aprons:0,portals:0,curbs:0,shrubs:0,benches:0,roadTriangles:0};
 const emit=(p:readonly number[][][],y:number,key:string,role:string,ink:Ink)=>{
  const at=(q:readonly number[]):XYZ=>[q[0]!,y,q[1]!];
  for(const [a,b,c] of p)if(a&&b&&c)s.tri(root+key,role,ink,at(a),at(b),at(c),up);
 };
 emit(geometry.grass.tris,.019,".eastGreens","archiveGrassEdgePastVisualCutoff","roadsideTurf");
 emit(geometry.road.tris,.027,".roadJoin","exactSourceCourtRoadContinuation","roadWingTarmac");
 for(const [path,p] of Object.entries(geometry.aprons))emit(p,.063,".path."+path,"photographedDoorApproach","pavement");
 for(const [k,[a,b]] of geometry.curbs.entries())if(a&&b)curb(s,k,to(a),to(b));
 for(const entrance of source.porchApproaches)threshold(s,entrance);
 for(const [k,p] of source.shrubs.entries())shrubs(s,p,k);
 if(s.lod!=="far")seat(s);
 return {aprons:source.porchApproaches.length,portals:source.porchApproaches.filter(p=>p.capDepth>0).length,
  curbs:geometry.curbs.length,shrubs:source.shrubs.length,benches:s.lod==="far"?0:1,roadTriangles:geometry.road.tris.length};
}
/** Change only the painter's copy: leave the routing/archive source intact. */
export function sadovoeThreeEastCourtTiles(tiles:readonly AreaTile[]):readonly AreaTile[]{
 const masked=new Set(source.porchApproaches.map(p=>p.path));
 return tiles.map(t=>t.key!=="15/21491/9903"||!t.streets.some(f=>f.kind==="walk"&&masked.has(f.id))?t:
   {...t,streets:t.streets.filter(f=>f.kind!=="walk"||!masked.has(f.id))});
}
