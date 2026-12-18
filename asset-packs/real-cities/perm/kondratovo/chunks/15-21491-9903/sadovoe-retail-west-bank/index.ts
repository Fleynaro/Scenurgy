import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import {measuredFoliage} from "../../../../../construction/foliage-envelope";
import source from "./source.json";
import geometry from "./surface.generated.json";

export const sadovoeRetailWestBankEvidence=source;
export const sadovoeRetailWestBankGeometry=geometry;
const xz=(p:readonly number[]):XZ=>[p[0]!,p[1]!];
const cell=source.cell;
const stem="sadovoe.retailWestBank.";
const up:XYZ=[0,1,0];
const tint={
 tarmac:["roadWingTarmac","restoredStreetSidewalkAsphalt",.058],
 earth:["vergeDirtTread","observedGravelPedestrianApproach",.057],
} as const satisfies Record<string,readonly [Ink,string,number]>;

/** The visible north bank is a simple wear-surface correction. These 5–6 mm
 * caps intentionally leave the archive path deck, collision and connectivity
 * alone. The older archive street stays disjoint. */
export function drawSadovoeRetailWestBank(s:Survey,id?:string){
 const counts={westBankPavingTriangles:0,westBankDirtTriangles:0,westBankRailBays:0,westBankRailPosts:0};
 if(id && id!==cell)return counts;
 for(const kind of ["tarmac","earth"] as const){
  const [ink,part,y]=tint[kind],at=(p:readonly number[]):XYZ=>[p[0]!,y,p[1]!];
  for(const [a,b,c] of geometry.materials[kind])if(a&&b&&c){
   s.tri(stem+"wear."+kind,part,ink,at(a),at(b),at(c),up);
   if(kind==="tarmac")counts.westBankPavingTriangles++;
   else counts.westBankDirtTriangles++;
  }
 }
 const posts=geometry.railPosts.map(xz);
 const bar=(tag:string,a:XYZ,b:XYZ,r:number,part:string)=>{
  s.rod(stem+tag,part,"zinc",a,b,r,r,s.lod==="near"?6:4);
 };
 for(let i=0;i<posts.length;i++){
  const a=posts[i]!,height=source.rail.topM+(i%3===1?.018:0);
  bar("post"+i,[a[0],.011,a[1]],[a[0],height+.035,a[1]],.021,"northVergeRailPost");
  counts.westBankRailPosts++;
  const b=posts[i+1];if(!b)continue;
  const at=(t:number,y:number):XYZ=>[a[0]+(b[0]-a[0])*t,y,a[1]+(b[1]-a[1])*t];
  const next=source.rail.topM+((i+1)%3===1?.018:0);
  bar("upper"+i,at(0,height),at(1,next),.011,"northVergeTopRail");
  if(s.lod!=="far"){
   bar("lower"+i,at(0,.122),at(1,.122),.010,"northVergeBottomRail");
   const corners=[at(.11,.285),at(.50,.416),at(.88,.285),at(.50,.154),at(.11,.285)];
   for(let j=1;j<corners.length;j++)
    bar("diamond"+i+"."+j,corners[j-1]!,corners[j]!,.009,"northVergeDiamondInfill");
  }
  counts.westBankRailBays++;
 }
 // The one tall silhouette seen from both directions stands on the house
 // side of the footway. Its envelope, not each leaf or species, is fitted.
 const e=source.seenTree.trunk[0]!,n=source.seenTree.trunk[1]!,tree:XYZ=[e,.012,n];
 s.rod(stem+"tree.trunk","witnessedCornerTree","bark",tree,[e-.27,4.0,n-.04],.111,.048,s.lod==="near"?7:5);
 measuredFoliage(s,stem+"tree.crown",[[e-1.6,n-.10,.42,4.4,1.3],[e-.82,n+.03,1.08,6.6,.6],
    [e-.18,n+.21,1.22,7.9,1.37],[e+.54,n+.06,.84,6.35,1.15],[e+1.30,n-.16,.44,4.85,1.48]],"warm");
 return counts;
}
