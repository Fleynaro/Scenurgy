import {type Survey,type XYZ} from "../../../../construction/observed-model";
import {type CM} from "../../area/types";
/** The red roof behind the nearer orange-gable building is visible from three
 * separate street stations. Intersecting hue/bearing rays for all three places
 * 90% of matching support within one metre of this precise eight-corner outline
 * and none on another owner's footprint. The trees screen the lower elevation.
 * Values 6.05 / 9.0 m are estimates; the archive stays at 5.0 for comparison. */
export function drawNorthwestSixRoof(s:Survey,key:string,r:readonly CM[]){
 if(r.length!==8)return;
 const eave=6.05,ridge=9.0;
 const pts:XYZ[]=r.map(([x,z])=>[.01*x,eave,.01*z]);
 const a=r[6]!,b=r[1]!,c=r[7]!;
 for(const u of [.36,.60])pts.push([.01*(a[0]+u*(b[0]-a[0])+.52*(c[0]-a[0])),ridge,.01*(a[1]+u*(b[1]-a[1])+.52*(c[1]-a[1]))]);
 // The small projection at the front stays inside the same source ring and has
 // its own lower return. Avoid bridging the two concave corners with an AABB.
 const skin=[[5,8,9],[9,1,2],[5,3,4],[8,5,6],[3,5,2],[2,5,9],[6,7,8],[1,9,0],[7,0,9],[7,9,8]] as const;
 for(const [x,y,z]of skin)s.tri(key+".publicRedRoof","publicRoofSlope","wineSheetRoof",pts[x]!,pts[y]!,pts[z]!,[0,1,0]);
 const winding=Math.sign(r.reduce((v,p,i)=>{const q=r[(i+1)%r.length]!;return v+p[0]*q[1]-p[1]*q[0]},0));
 for(let i=0;i<8;i++){const A=pts[i]!,B=pts[(i+1)%8]!,nx=(B[2]-A[2])*winding,nz=-(B[0]-A[0])*winding;
  s.quad(key+".inferredEaveClosure","inferredEaveBacking","chalk",[A[0],5,A[2]],[B[0],5,B[2]],B,A,[nx,0,nz]);
  if(s.lod!=="far")s.rod(key+".eaveHem","roofHem","wineSheetRoof",A,B,.032,.032,s.lod==="near"?6:4);
 }
 if(s.lod!=="far")s.rod(key+".shortRidge","roofCapping","wineSheetRoof",pts[8]!,pts[9]!,s.lod==="near"?.06:.05,.048,s.lod==="near"?7:5);
}

