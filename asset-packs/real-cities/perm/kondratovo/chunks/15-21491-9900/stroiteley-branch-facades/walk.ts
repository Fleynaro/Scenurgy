import type {Survey,XZ,XYZ} from "../../../../../construction/observed-model";

/** Original pedestrian lane west of the page seam; adjacent covered
 * asphalt/concrete edge in the public street views. Width is illustrative,
 * not an archive attribute. No unobserved terminal connection is added. */
export const stroiteleyBranchWalk={
 source:["15/21491/9900",92,"14212001"],
 refs:[1691905392,1691905406],
 owner:"x9-z13",from:[893.323,1273.868] as XZ,to:[869.519,1303.809] as XZ,width:1.55,
} as const;
type Bounds=readonly [number,number,number,number];
const s=stroiteleyBranchWalk;
const dx=s.to[0]-s.from[0],dz=s.to[1]-s.from[1],l=Math.hypot(dx,dz),nx=dz/l,nz=-dx/l;
const w=s.width/2;
const e=[s.from[0]-Math.abs(nx)*w,s.to[0]-Math.abs(nx)*w,s.from[0]+Math.abs(nx)*w,s.to[0]+Math.abs(nx)*w];
const n=[s.from[1]-Math.abs(nz)*w,s.to[1]-Math.abs(nz)*w,s.from[1]+Math.abs(nz)*w,s.to[1]+Math.abs(nz)*w];
export const stroiteleyBranchWalkBounds:Readonly<Record<string,Bounds>>={
 [s.owner]:[Math.min(...e),Math.min(...n),Math.max(...e),Math.max(...n)],
};
export function drawStroiteleyBranchWalk(d:Survey,cell?:string):number{
 if(cell!==undefined&&cell!==s.owner)return 0;
 const name="kondratovo.stroiteley.branch.14212001";
 const p=(a:XZ,b:number,y:number):XYZ=>[a[0]+nx*b,y,a[1]+nz*b];
 d.quad(name,"archivedPedestrianLane","pavement",p(s.from,-w,.029),p(s.from,w,.029),p(s.to,w,.029),p(s.to,-w,.029),[0,1,0]);
 if(d.lod==="far")return 2;
 const curb=.085;
 d.quad(name+".curb","lowObservedCurbTop","sill",p(s.from,w-curb,.065),p(s.from,w,.065),p(s.to,w,.065),p(s.to,w-curb,.065),[0,1,0]);
 d.quad(name+".curb.face","lowObservedCurbFace","sill",p(s.from,w-curb,.029),p(s.from,w-curb,.065),p(s.to,w-curb,.065),p(s.to,w-curb,.029),[-nx,0,-nz]);
 return 6;
}
