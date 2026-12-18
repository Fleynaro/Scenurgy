import type {ArchiveBuilding, CM, Shape} from "../../../area/types";
import type {Survey, XYZ, Ink} from "../../../../../construction/observed-model";

/** Metadata is frozen per geographic source identity, not randomized per scene or seed.
 * Source-only components deliberately use neutral study finishes. A visible neighbour is not
 * evidence for this owner's windows, entrance, eaves, floor count or height. */
export interface SouthwestRecipe {
 id:string;
 number?:string;
 parts:Readonly<Record<string,"residential"|"structure">>;
}
export type SouthwestDraw=(s:Survey,g:ArchiveBuilding,mode?:"panorama"|"archive")=>void;
const v=(p:CM,y:number):XYZ=>[p[0]/100,y,p[1]/100];
const up:XYZ=[0,1,0];

/** Draw the immutable source footprint including its inner rings and interlocking appendages.
 * A shallow edge band and plinth visually separate volumes, without adding any material
 * outside their walls or any height above the archive envelope. These are schematic material
 * regions, not a reconstruction of actual colours/construction. No doors/windows are invented. */
export function southwestDraft(recipe:SouthwestRecipe):SouthwestDraw {
 return (s,g)=>{
  if(g.id!==recipe.id)throw Error("Source assigned to the wrong southwest exterior: "+g.id);
  for(const p of g.parts){
   const role=recipe.parts[p.id];if(!role)throw Error("Unrecognised building part: "+p.id);
   for(const [pi,poly] of p.polys.entries()){
    if(!poly.rings[0]?.length)continue;
    const tag="swDraft.g"+g.id+".p"+p.id+".v"+pi;
    const resident=role==="residential",h=p.h;
    const cap=p.h===null?.013:p.h;
    const points=[...poly.rings.flat(),...(poly.extra??[])];
    for(let i=0;i<poly.roof.length;i+=3){
     const a=points[poly.roof[i]!]!,b=points[poly.roof[i+1]!]!,c=points[poly.roof[i+2]!]!;
     s.tri(tag+(h===null?".unmeasured":".roof"),h===null?"sourceOnlyFootprint":"sourceDraftRoof",h===null?"stone":resident?"roof":"fadedZincRoof",v(a,cap),v(b,cap),v(c,cap),up);
    }
    if(h===null||h<=0)continue;
    drawSides(s,poly,tag,h,resident);
   }
  }
 };
}
function drawSides(s:Survey,poly:Shape,tag:string,h:number,resident:boolean){
 const wall:Ink=resident?"pale":"stone";
 for(const [ri,ring] of poly.rings.entries()){
  const twice=ring.reduce((sum,a,i)=>{const b=ring[(i+1)%ring.length]!;return sum+a[0]*b[1]-b[0]*a[1]},0);
  const orient=Math.sign(twice)*(ri===0?1:-1);
  for(let i=0;i<ring.length;i++){
   const a=ring[i]!,b=ring[(i+1)%ring.length]!;
   if(a[0]===b[0]&&a[1]===b[1])continue;
   const normal:XYZ=[orient*(b[1]-a[1]),0,orient*(a[0]-b[0])];
   const band=(name:string,finish:Ink,lo:number,hi:number)=>{
    if(hi>lo)s.quad(tag+"."+name,name,finish,v(a,lo),v(b,lo),v(b,hi),v(a,hi),normal);
   };
   const foundation=s.lod==="near"?Math.min(.29,h*.07):0;
   const trim=s.lod==="far"?0:Math.min(resident?.115:.065,h*.035);
   band("draftBase", "seamConcrete",0,foundation);
   band(resident?"draftResidentialWall":"draftAncillaryWall",wall,foundation,h-trim);
   band("draftEdge","fadedZincRoof",h-trim,h);
  }
 }
}
