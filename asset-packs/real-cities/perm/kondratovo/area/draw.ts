import type {GalleryMesh,GalleryModel,GalleryStock} from "@scenurgy/asset-sdk";
import {parseLocalId,parseSymbol} from "@scenurgy/contracts";
import type {AreaTile,Shape,CM,ArchiveSeamJoin} from "./types";
import {sourceSeams,sourceSeamPatch,type SourceSeamOverride} from "./source-seam";
type Vec=readonly [number,number,number];
type V2=readonly [number,number];
type Range=NonNullable<GalleryMesh["surfaces"]>[number];
type Color=readonly [number,number,number];
type Surface="walls"|"roofs"|"footprints"|"roads"|"walks"|"greens"|"crossings"|"parking";
const stock:Record<Surface,readonly [Color,GalleryStock|undefined,string]>={
 walls:[[.53,.54,.54],"concrete","archiveShellWall"],roofs:[[.48,.50,.51],"concrete","archiveShellRoof"],
 footprints:[[.54,.55,.53],undefined,"unmeasuredFootprint"],roads:[[.423,.416,.398],"asphalt","road"],
 walks:[[.476,.469,.435],"paving","walk"],greens:[[.366,.425,.239],"turf","green"],
 parking:[[.41,.407,.393],"asphalt","mappedParkingArea"],crossings:[[.659,.646,.604],"marking","crossingAxis"]
};
const qual=(s:string)=>parseSymbol("real-cities:"+s,"/area");
const pigments:{[k:string]:ReturnType<typeof qual>}={};
const symbol=(v:string)=>pigments[v]??(pigments[v]=qual(v));
class Buffer {
 p:number[]=[]; n:number[]=[]; ix:number[]=[]; ranges:Range[]=[];
 constructor(private key:string,private type:Surface){}
 /** One indexed immutable selection range per source part rather than one renderer draw per house. */
 range(id:string,start:number){const count=this.ix.length-start;if(!count)return;
  this.ranges.push({part:id,firstIndex:start,indexCount:count,slot:parseLocalId(id,"/real-cities/area"),
    partType:symbol(stock[this.type][2]),substance:symbol(this.type==="greens"?"vegetation":this.type==="roads"?"asphalt":this.type==="crossings"?"paint":"mineral")});}
 tri(a:Vec,b:Vec,c:Vec,direction:Vec){let ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];
  let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,len=Math.hypot(nx,ny,nz);if(len<1e-7)return;
  if(nx*direction[0]+ny*direction[1]+nz*direction[2]<0){[b,c]=[c,b];nx=-nx;ny=-ny;nz=-nz;}
  const i=this.p.length/3;this.p.push(...a,...b,...c);for(let n=0;n<3;n++)this.n.push(nx/len,ny/len,nz/len);this.ix.push(i,i+1,i+2);}
 quad(a:Vec,b:Vec,c:Vec,d:Vec,n:Vec){this.tri(a,b,c,n);this.tri(a,c,d,n);}
 mesh():GalleryMesh{const [color,finish,tag]=stock[this.type];return {part:"region/"+this.key+"/"+this.type,material:"real-cities-region:"+tag,
   color,roughness:.94,metallic:0,...(finish?{stock:finish,stockStrength:this.type==="greens"?.77:.37}:{}),positions:new Float32Array(this.p),normals:new Float32Array(this.n),
   indices:this.p.length/3>65535?new Uint32Array(this.ix):new Uint16Array(this.ix),surfaces:this.ranges};}
}
const flat=(a:CM,h:number):Vec=>[a[0]/100,h,a[1]/100];
function top(b:Buffer,poly:Shape,h:number){
 const vertices=[...poly.rings.flat(),...(poly.extra??[])];
 for(let i=0;i<poly.roof.length;i+=3){const a=vertices[poly.roof[i]!]!,c=vertices[poly.roof[i+1]!]!,d=vertices[poly.roof[i+2]!]!;
  b.tri(flat(a,h),flat(c,h),flat(d,h),[0,1,0]);}
}
function walls(b:Buffer,poly:Shape,h:number){for(const [ri,ring] of poly.rings.entries()){
 let twice=0;for(let i=0;i<ring.length;i++){const a=ring[i]!,c=ring[(i+1)%ring.length]!;twice+=a[0]*c[1]-a[1]*c[0];}
 const outside=Math.sign(twice)*(ri===0?1:-1);
 for(let i=0;i<ring.length;i++){const a=ring[i]!,c=ring[(i+1)%ring.length]!;
   b.quad(flat(a,0),flat(c,0),flat(c,h),flat(a,h),[outside*(c[1]-a[1]),0,outside*(a[0]-c[0])]);}
}}
const normalFor=(a:CM,b:CM):V2|undefined=>{
 const dx=(b[0]-a[0])/100,dz=(b[1]-a[1])/100,m=Math.hypot(dx,dz);
 return m<.035?undefined:[-dz/m,dx/m];
};
const ribbonPoint=(p:CM,n:V2,side:number,width:number,h:number):Vec=>
 [p[0]/100+n[0]*width*.5*side,h,p[1]/100+n[1]*width*.5*side];
function outsideBevel(b:Buffer,p:CM,prior:V2,next:V2,width:number,h:number){
 const turn=prior[0]*next[1]-prior[1]*next[0],side=turn>0?-1:1;
 if(Math.abs(turn)>.001)b.tri(ribbonPoint(p,prior,side,width,h),flat(p,h),ribbonPoint(p,next,side,width,h),[0,1,0]);
}
function seamBevel(b:Buffer,[prev,p,next]:ArchiveSeamJoin,width:number,h:number){
 const a=normalFor(prev,p),c=normalFor(p,next);if(a&&c)outsideBevel(b,p,a,c,width,h);
}
/** Segment profiles describe only ordinary source centrelines (no HD curb survey).
 * The same join geometry is used both within lines and where their gameplay owners meet. */
function ribbon(b:Buffer,line:readonly CM[],width:number,h:number){
 let old:V2|undefined;
 for(let i=1;i<line.length;i++){const a=line[i-1]!,q=line[i]!,norm=normalFor(a,q);if(!norm)continue;
  const pt=(p:CM,side:number):Vec=>ribbonPoint(p,norm,side,width,h);
  b.quad(pt(a,1),pt(q,1),pt(q,-1),pt(a,-1),[0,1,0]);
  if(old)outsideBevel(b,a,old,norm,width,h);
  old=norm;}
}
const roadW=(cls:string)=>cls==="1"||cls==="2"?12:cls==="3"||cls==="4"?9.3:cls==="5"||cls==="6"?7.4:cls==="7"?6.5:4.2;
/** A first pass through actual map parts is gray by design. It is not substituted
 * for any of the registered photo-checked address builders below; expanding a
 * neighboring chunk cannot recolour, rescale, duplicate or randomly swap an address. */
import {reviewedSourceFragment} from "../chunks/15-21490-9902/reviewed-corridor-ids";
export function archiveDistrict(tiles:readonly AreaTile[],exclude:ReadonlySet<string>,northComparison:boolean,
 onlyTile?:string, showBuildings=true,promoteReviewedNorth=false,replacedCrossingAxes?:ReadonlySet<string>,authoredSeam?:SourceSeamOverride,overviewCapsOnly=false):GalleryModel{
 let groupCount=0,partCount=0,featureCount=0,emptyHeight=0;const meshes:GalleryMesh[]=[];const ids=new Set<string>();
 const active=tiles.filter(t=>t.available&&(!onlyTile||t.key===onlyTile)).map(tile=>({...tile,streets:tile.streets.filter(f=>
   !(f.kind==="crossing"&&replacedCrossingAxes?.has(f.id))&&
   !(northComparison&&f.ref||promoteReviewedNorth&&reviewedSourceFragment(tile.key,f.id,f.ref)))}));
 const bridges=sourceSeams(active,authoredSeam);
 for(const tile of active){
  const buffers=new Map<Surface,Buffer>();
  const get=(type:Surface)=>{let b=buffers.get(type);if(!b){b=new Buffer(tile.key,type);buffers.set(type,b);}return b;};
  for(const g of (showBuildings?tile.buildings:[])){if(exclude.has(g.id))continue;
   if(ids.has(g.id))throw Error("Region source group has multiple owners: "+g.id);ids.add(g.id);groupCount++;
   for(const p of g.parts){const stem="source.g"+g.id+".p"+p.id;partCount++;
    const tr=get(p.h===null?"footprints":"roofs"),r0=tr.ix.length;
    for(const poly of p.polys)top(tr,poly,p.h??.013);tr.range(stem+".top",r0);
    if(p.h===null)emptyHeight++;else if(!overviewCapsOnly){const w=get("walls"),start=w.ix.length;for(const poly of p.polys)walls(w,poly,p.h);w.range(stem+".side",start);}}}
  for(const f of tile.streets){
    // The active inventory already suppresses every reviewed replacement.
    const type:Surface=f.kind==="road"?"roads":f.kind==="green"?"greens":f.kind==="walk"?"walks":f.kind==="parking"?"parking":"crossings";
    const b=get(type),start=b.ix.length;
    if(f.kind==="green"||f.kind==="parking")for(const p of f.polys??[])top(b,p,f.kind==="parking"?.027:.004);
    else{
      // A crossing renders its actual source axis, not unobserved zebra paint.
      const width=f.kind==="crossing"?.24:f.kind==="walk"?1.6:roadW(f.cls),h=f.kind==="road"?.025:f.kind==="crossing"?.044:.052;
      for(const line of f.lines??[])ribbon(b,line,width,h);
      for(const join of f.joins??[])seamBevel(b,join,width,h);
    }
    const id="source.t"+tile.key.replaceAll("/",".")+".f"+f.id+"."+f.kind+"."+f.ref;
    b.range(id,start);featureCount++;
    const patchStart=b.ix.length;
    for(const join of bridges.get(f)??[]){
      const h=f.kind==="walk"?.052:.025,poly=sourceSeamPatch(join,f.kind==="walk"?1.6:roadW(f.cls));
      const at=([x,z]:V2):Vec=>[x,h,z];
      for(let k=2;k<poly.length;k++)b.tri(at(poly[0]!),at(poly[k-1]!),at(poly[k]!),[0,1,0]);
    }
    b.range(id+".geoSeam",patchStart);
  }
  for(const b of buffers.values())if(b.ix.length)meshes.push(b.mesh());
 }
 return {meshes,facts:{"Unverified gray source buildings":groupCount,"Source building parts":partCount,
  "Parts with unknown height (flat only)":emptyHeight,"Area physical surface segments":featureCount,
  "Map output":"Verified address builders + separately identifiable gray source volumes, not finished facades"}};
}
