import type {Survey,XYZ,XZ,Ink} from "../../../../../construction/observed-model";

/** MapToGame 15/21491/9902#146, a visible ground trace only.
 * s is metres from the original west endpoint, not from the verge.
 * No intervention near the sidewalk or the separate 11976381 endpoint. */
export const vodDirt19168465Source={
 id:"19168465",ref:"15/21491/9902#146",
 a:[435.347161,334.360231],b:[460.423135,312.780738],
 coverage:[6.189,29.3],
 panoramaIds:["1408452669_648964070_23_1758789073","1408451905_648964934_23_1758789075","1408454124_648965967_23_1758790629"],
 evidence:{selected:3,usable:3,firstRank:1,ranking:"distance to western source endpoint"},
 noNewNavigation:true,
} as const;
const {a,b}=vodDirt19168465Source,L=Math.hypot(b[0]-a[0],b[1]-a[1]);
const t:XZ=[(b[0]-a[0])/L,(b[1]-a[1])/L],n:XZ=[-t[1],t[0]];
export const vodDirt19168465Point=(s:number,w=0):XZ=>[a[0]+s*t[0]+w*n[0],a[1]+s*t[1]+w*n[1]];
const point=vodDirt19168465Point;
const cell="x4-z3", root="kondratovo.vodDirt19168465.";
// Ordered cross-sections from bare centre to verge. Left and right widths
// follow the visible irregular shoulders; ends fade on the witnessed strip.
type Section=readonly [number,number,number,number,number,number,number];
const profile:readonly Section[]=[
 // longitudinal, left scrub, left dust, left rut, right rut, right dust, right scrub
 [6.189,-1.03,-.57,-.21,.20,.63,1.30],
 [9.6,-1.62,-.91,-.44,.47,1.17,2.01],
 [12.4,-2.35,-1.14,-.46,.65,1.25,2.46],
 [15.7,-2.68,-1.02,-.64,.52,1.43,2.64],
 [18.5,-2.45,-1.02,-.55,.59,1.13,2.33],
 [21.8,-1.92,-.94,-.49,.55,1.04,1.99],
 [25.0,-1.63,-.83,-.44,.45,.87,1.74],
 [27.5,-1.37,-.72,-.34,.30,.71,1.56],
 [29.3,-.89,-.42,-.19,.17,.39,1.07],
];
const all=profile.flatMap(p=>p.slice(1).map(w=>point(p[0],w)));
const bounds=Object.freeze({
 [cell]:[Math.min(...all.map(x=>x[0]))-.05,Math.min(...all.map(x=>x[1]))-.05,
 Math.max(...all.map(x=>x[0]))+.05,Math.max(...all.map(x=>x[1]))+.05] as const,
});
export const vodDirt19168465Bounds=bounds;
const stock:readonly [Ink,string][]=[
 ["roadsideTurf","scrubEdge"],["soil","brokenDirtShoulder"],["vergeDirtTread","wornDirtTrace"],
 ["soil","brokenDirtShoulder"],["roadsideTurf","scrubEdge"],
];
const V=(p:XZ,y:number):XYZ=>[p[0],y,p[1]];
function blades(s:Survey,x:XZ,j:number){
 const rise=.065+(j%8)*.015,rot=j*2.39;
 for(let h=0;h<(s.lod==="near"?3:2);h++){
  const a=rot+h*2.1,d:XZ=[Math.cos(a),Math.sin(a)],w=.018+h*.003;
  const p:XYZ=[x[0]-d[1]*w,.012,x[1]+d[0]*w],q:XYZ=[x[0]+d[1]*w,.012,x[1]-d[0]*w],
   r:XYZ=[x[0]+d[0]*rise*.38,.012+rise,x[1]+d[1]*rise*.38];
  const kind=j%4?"leaf2":"canopyFadedOchre";
  s.tri(root+"scrub"+j,"grassOnObservedGroundEdge",kind,p,q,r,[d[0],.22,d[1]]);
  if(s.lod==="near")s.tri(root+"scrub"+j,"grassOnObservedGroundEdge",kind,q,p,r,[-d[0],.22,-d[1]]);
 }
}
export function drawVodDirt19168465(s:Survey,active?:string,detailed=true){
 let surfaceTriangles=0,tuftCount=0;
 if(active&&active!==cell)return {surfaceTriangles,tuftCount};
 for(let i=1;i<profile.length;i++){
  const a=profile[i-1]!,b=profile[i]!;
  for(let k=1;k<6;k++){
   const [ink,kind]=stock[k-1]!;
   // Adjacent bands are topologically disjoint and share their exact seams.
   s.quad(root+kind+"."+cell,kind,ink,V(point(a[0],a[k]!),.011),V(point(b[0],b[k]!),.011),
    V(point(b[0],b[k+1]!),.011),V(point(a[0],a[k+1]!),.011),[0,1,0]);
   surfaceTriangles+=2;
  }
  if(!detailed||s.lod==="far")continue;
  const m=s.lod==="near"?9:3;
  for(let j=0;j<m;j++)for(const [branch,columns] of [[0,[1,2]],[1,[5,6]]] as const){
   const f=(j+((i*97+j*19)%53)*.018)/m,k=.22+((j*97+i*23+branch*29)%65)*.0085;
   const mix=(a:number,b:number,q:number)=>a+(b-a)*q;
   const edge=(x:Section)=>mix(x[columns[0]],x[columns[1]],k);
   blades(s,point(mix(a[0],b[0],f),mix(edge(a),edge(b),f)),i*50+j*2+branch);tuftCount++;
  }
 }
 return {surfaceTriangles,tuftCount};
}
