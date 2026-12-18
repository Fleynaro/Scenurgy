import sample from "./coarse-grid.json";
/** A local *relative* ground study. Horizontal datum is WGS84, but the source has no
 * vertical CRS or units tag. Interpret deltas as MapToGame does; never market this as
 * survey or sea level or automatically stretch a roof to touch this surface. */
export type EN=readonly [number,number];export type XYZ=readonly [number,number,number];
export type GridTriangle=readonly [XYZ,XYZ,XYZ];
export const terrainEvidence=Object.freeze({columns:sample.columns,rows:sample.rows,sha:sample.sha256,datum:sample.verticalCrs,units:sample.verticalUnits,anchor:sample.anchor,step:sample.sourceStepDegrees});
const pts:readonly XYZ[]=sample.points.map(q=>[q[0]!/100,q[2]!/100,q[1]!/100]),C=sample.columns,R=sample.rows,o=pts[0]!,right=pts[C-1]!,bottom=pts[(R-1)*C]!;
const ex=(right[0]-o[0])/(C-1),ez=(right[2]-o[2])/(C-1),sx=(bottom[0]-o[0])/(R-1),sz=(bottom[2]-o[2])/(R-1),det=ex*sz-ez*sx;
const approximate=(e:number,n:number):EN=>[((e-o[0])*sz-(n-o[2])*sx)/det,(ex*(n-o[2])-ez*(e-o[0]))/det];
export function trianglesAt(c:number,r:number):readonly GridTriangle[]{if(c<0||r<0||c>=C-1||r>=R-1)return [];
 const i=r*C+c,a=pts[i]!,b=pts[i+1]!,p=pts[i+C]!,q=pts[i+C+1]!;return [[a,b,p],[b,q,p]];}
export function finiteGridCandidates(bounds:readonly [number,number,number,number]):readonly GridTriangle[]{
 const [e0,n0,e1,n1]=bounds,ij=[approximate(e0,n0),approximate(e0,n1),approximate(e1,n0),approximate(e1,n1)],out:GridTriangle[]=[];
 const c0=Math.max(0,Math.floor(Math.min(...ij.map(v=>v[0])))-1),c1=Math.min(C-2,Math.floor(Math.max(...ij.map(v=>v[0])))+1);
 const r0=Math.max(0,Math.floor(Math.min(...ij.map(v=>v[1])))-1),r1=Math.min(R-2,Math.floor(Math.max(...ij.map(v=>v[1])))+1);
 for(let r=r0;r<=r1;r++)for(let c=c0;c<=c1;c++)for(const t of trianglesAt(c,r))out.push(t);return out;}
export function barycentric(t:GridTriangle,e:number,n:number):readonly [number,number,number]{const [a,b,c]=t;
 const x=b[0]-a[0],z=b[2]-a[2],u=c[0]-a[0],v=c[2]-a[2],inv=1/(x*v-z*u);
 const s=((e-a[0])*v-(n-a[2])*u)*inv,h=(x*(n-a[2])-z*(e-a[0]))*inv;return [1-s-h,s,h];}
function base(e:number,n:number):number|undefined{
 const approx=approximate(e,n),i=Math.floor(approx[0]),j=Math.floor(approx[1]);
 for(const a of [0,-1,1])for(const b of [0,-1,1])for(const t of trianglesAt(i+a,j+b)){
 const w=barycentric(t,e,n);if(Math.min(...w)>=-1e-9)return w[0]*t[0][1]+w[1]*t[1][1]+w[2]*t[2][1];}return;
}
const datum=base(0,0);if(datum===undefined)throw Error("The registered street anchor has no valid ground sample.");
export const relativeReference=datum;
export function relativeHeight(e:number,n:number):number|undefined{const a=base(e,n);return a===undefined?undefined:a-relativeReference;}
export const planeHeight=(t:GridTriangle,e:number,n:number):number=>{const w=barycentric(t,e,n);return w[0]*t[0][1]+w[1]*t[1][1]+w[2]*t[2][1]-relativeReference;};
