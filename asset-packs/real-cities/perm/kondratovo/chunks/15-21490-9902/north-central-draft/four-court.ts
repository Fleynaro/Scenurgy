import {drawFourCourtPlanting} from "./four-court-planting";
import type {Survey,Ink,XZ,XYZ} from "../../../../../construction/observed-model";
import type {AreaTile} from "../../../area/types";
export const northCentralFourCourtCells=["x0-z-1","x1-z-1"] as const;
const upper="15/21490/9902",lower="15/21490/9903";
/** Local ENU in metres. These three arms are the actual road 10660544 in the archive.
 * The loop turns in the original street graph; we add neither a centreline nor a duplicate
 * ribbon. Imagery has a site-dependent translation, so the two innermost ribbon edges
 * always remain determined by the map. */
export const fourPublicArms={
 west:[[33.98,-31.47],[104.48,-37.18]],centre:[[115.27,-46.70],[115.28,-72.45]],east:[[147.97,-69.59],[153.05,-11.75]],
} as const;
type Arm=keyof typeof fourPublicArms;
// The nominal end-to-end chord deviates by up to 2.6 cm at the archive row.
const P=(name:Arm,u:number,v:number):XZ=>{
 const [a,b]=fourPublicArms[name],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz),y=a[1]+u*dz/l;
 if(name==="west")return[a[0]+(dx*u+dz*v)/l,y-dx*v/l];
 const split=name==="east"?148.64:115.27,upperEnd=-61.62,lowerEnd=-61.66;
 const hi:XZ=name==="east"?b:a,lo:XZ=name==="east"?a:b;
 const slope=y>=upperEnd?(hi[0]-split)/(hi[1]-upperEnd):(split-lo[0])/(lowerEnd-lo[1]);
 const x=y>=upperEnd?split+(y-upperEnd)*slope:y<=lowerEnd?split+(y-lowerEnd)*slope:split;
 const dir=name==="east"?1:-1,z=dir/Math.sqrt(1+slope*slope);return [x+v*z,y-v*slope*z];
};

type Face=Readonly<{id:string;k:string;h:number;ink:Ink;ring:XZ[]}>;
const ground:Face[]=[],faces:{id:string;a:XZ;b:XZ;bottom:number;top:number;normal:XYZ}[]=[];
const band=(leg:Arm,id:string,kind:string,ink:Ink,h:number,u:number,v:number,l:number,r:number,m=l,n=r)=>{
 if(r<=l||n<=m||v<=u)return;
 ground.push({id:"fourcourt."+leg+"."+id,k:kind,h,ink,ring:[P(leg,u,l),P(leg,v,m),P(leg,v,n),P(leg,u,r)]});
};
const riser=(leg:Arm,u:number,v:number,p:number,q:number,id:string,top:number,side:number)=>{
 const a=P(leg,u,p),b=P(leg,v,q),dx=b[0]-a[0],dz=b[1]-a[1],n=Math.hypot(dx,dz);
 faces.push({id:"fourcourt."+leg+"."+id,a,b,bottom:.025,top,normal:[side*dz/n,0,-side*dx/n]});
};
// Measured road-side kerb and back of the footway at selected chainages from
// 15 western, five central and 12 eastern available road stations. Different runs
// have visibly different widths. The narrow grass seams are verge strips, not
// generated surface over an entire urban plot.
type Profile=readonly (readonly [number,number,number,number])[];
const left:Record<Arm,Profile>={
 west:[[3.9,7.15,8.48,9.24],[8.5,7.4,8.88,10.31],[14,7.03,8.81,10.46],[23.8,6.69,8.42,10.20],[34.3,6.28,7.95,9.87],[45.2,5.97,7.81,9.48],[55.7,5.70,7.68,9.36],[64.2,5.40,7.36,9.02],[68.5,5.42,7.36,8.96]],
 centre:[[1.2,3.54,4.75,5.13],[4.6,3.67,4.94,5.79],[10,3.59,4.92,5.81],[15.1,3.61,4.87,5.25],[18.2,3.1,4.27,4.61],[20.1,2.38,3.48,3.92]],
 east:[[3.7,3.35,4.56,5.31],[7.3,3.82,5.15,6.88],[14.6,4.11,5.49,6.96],[22.4,4.00,5.41,6.92],[31.9,3.86,5.30,6.87],[40.6,3.75,5.20,6.72],[45.3,3.76,5.13,6.65],[48.4,3.34,4.71,5.62],[50.5,2.63,3.93,4.62]],
};
for(const leg of Object.keys(left) as Arm[]){// In every western-frame capture the image rig is 3.5–3.9 m north of the map road. Peg the outer curb to the actual archived house, never run it under its walls.
 const pf:Profile=leg==="west"?left.west.map(([u,p,k,v])=>[u,Math.max(2.12,p-3.65),k-3.65,v-3.65] as const):left[leg];for(let i=1;i<pf.length;i++){
 const [u,p,a,t]=pf[i-1]!,[v,q,b,w]=pf[i]!;
 band(leg,"left-extension","driveShoulder","roadWingTarmac",.025,u,v,-p,-2.1,-q,-2.1);
 band(leg,"footway","publicFootway","pavement",.108,u,v,-a,-p-.105,-b,-q-.105);
 band(leg,"lip","footwayCurb","stone",.118,u,v,-p-.105,-p,-q-.105,-q);
 band(leg,"verge","residentialStrip","roadsideTurf",.085,u,v,-t,-a,-w,-b);
 riser(leg,u,v,-p,-q,"lip.riser",.118,1);
}}
type Bounds=readonly (readonly [number,number])[];
const apron=(leg:Arm,name:string,edges:Bounds)=>{for(let i=1;i<edges.length;i++){
 const [u,a]=edges[i-1]!,[v,b]=edges[i]!;
 band(leg,name,"unmarkedParkingApron","roadWingTarmac",.025,u,v,2.1,a,2.1,b);
}};
// The residential path 14217893 at western chainage ~42 m reaches the original
// road untouched. Do not copy the open asphalt behind every parked vehicle;
// the large adjacent green polygons and irregular courtyard lanes already exist.
apron("west","west-pocket",[[6.2,3.48],[8.85,5.98],[11.3,6.65],[15.4,6.63],[18.45,5.78],[20.0,2.22]]);
apron("west","middle-pocket",[[24.06,2.23],[25.3,4.39],[27.58,4.55],[29.21,3.55],[30.4,2.16]]);
apron("west","east-pocket",[[61.6,2.17],[63.2,3.85],[65.4,4.18],[67.42,3.27],[68.16,2.16]]);
apron("centre","near-pocket",[[1.1,2.19],[3.3,3.24],[5.3,3.57],[7,2.15]]);
apron("east","tree-side",[[4.0,2.25],[12.6,2.86],[20.9,2.72],[26.5,2.97],[33,2.62],[40.1,2.58],[45.7,2.34],[48.2,2.15]]);
/** Each corner is inset in the gap between the actual registered green outlines
 * 3873100, 2073400 and 3873442. Six public views also see this unpainted hard
 * court. We do not paste a standard marked or full regulation basketball court
 * into this gap. It crosses the archive row, but not the centreline of any road. */
export const fourBallCourt=[ [76.85,-51.87],[101.98,-54.06],[100.82,-69.58],[78.94,-68.73] ] as const;
ground.push({id:"fourcourt.sport.asphalt",k:"publicSportSurface",h:.061,ink:"pavement",ring:fourBallCourt.slice()});
const groundPoint=(a:XZ,y:number):XYZ=>[a[0],y,a[1]];
function clip(input:XZ[],axis:0|1,cut:number,greater:boolean):XZ[]{
 const out:XZ[]=[];for(let i=0;i<input.length;i++){const a=input[i]!,b=input[(i+1)%input.length]!;
  const A=greater?a[axis]>=cut:a[axis]<=cut,B=greater?b[axis]>=cut:b[axis]<=cut;
  if(A)out.push(a);if(A!==B){const t=(cut-a[axis])/(b[axis]-a[axis]);out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);}}return out;}
type Plane=readonly [0|1,number,boolean];
const local=(p:XZ[],planes:Plane[])=>planes.reduce((arr,[axis,bound,greater])=>clip(arr,axis,bound,greater),p);
function linepart(a:XZ,b:XZ,planes:Plane[]):XZ[]{
 let low=0,hi=1;for(const [axis,cut,greater] of planes){const d=b[axis]-a[axis],k=greater?1:-1;
 if(Math.abs(d)<1e-10){if(k*(a[axis]-cut)<0)return [];continue;}
 const t=(cut-a[axis])/d;if(k*d>0)low=Math.max(t,low);else hi=Math.min(t,hi);if(hi-low<.00001)return [];}
 return [low,hi].map(t=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);}
/** Independent tile sheet (Z15) and gameplay 96-m cell clipping, including
 * both types of seam. There is deliberately no artificial curb across either. */
export function drawNorthCentralFourCourt(s:Survey,tiles:readonly Pick<AreaTile,"key"|"available">[],gameCell?:string){
 const a=tiles.some(x=>x.key===upper&&x.available),b=tiles.some(x=>x.key===lower&&x.available); if(!a&&!b||gameCell&&!northCentralFourCourtCells.some(k=>k===gameCell))return;
 const planes:Plane[]=[];if(a!==b)planes.push([1,-61.64,a]);if(gameCell)planes.push([0,96,gameCell==="x1-z-1"]);
 for(const f of ground){const poly=local(f.ring,planes);
  for(let i=2;i<poly.length;i++)s.tri(f.id,f.k,f.ink,groundPoint(poly[0]!,f.h),groundPoint(poly[i-1]!,f.h),groundPoint(poly[i]!,f.h),[0,1,0]);}
 for(const f of faces){const [p,q]=linepart(f.a,f.b,planes);if(!p||!q)continue;
  s.quad(f.id,"streetKerbFace","stone",groundPoint(p,f.bottom),groundPoint(q,f.bottom),groundPoint(q,f.top),groundPoint(p,f.top),f.normal);}
 // Closest three eastern road stations register the one clearly visible board.
 // A northern-angle holdout shifts its position several metres; retain that
 // uncertainty rather than giving it a surveyed height or assuming a second goal.
 if(a){drawFourCourtPlanting(s,gameCell);if(!gameCell||gameCell==="x1-z-1")drawBasket(s);}
}
function drawBasket(s:Survey){
 const x=100.90,z=-55.30,dx=.996,dz=-.089,t:XZ=[-dz,dx],n:XZ=[dx,dz];
 const P=(u:number,v:number,y:number):XYZ=>[x+t[0]*u+n[0]*v,y,z+t[1]*u+n[1]*v],r=s.lod==="near"?8:5;
 const bar=(id:string,a:XYZ,b:XYZ,rad:number)=>s.rod("fourcourt.sport."+id,"ballCourtHardware","weatheredGreenRoof",a,b,rad,rad,r);
 // Backplate and braced post are green metal as seen from the road. No made-up
 // net, team colours or surrounding audience. Upper edges visually estimated.
 bar("post",P(0,0,.061),P(0,0,3.14),.046);bar("arm",P(0,0,2.65),P(0,-.52,3.05),.036);
 s.box("fourcourt.sport.board","basketBackboard","weatheredGreenRoof",P(0,-.54,3.04),t,n,1.30,.87,.057);
 if(s.lod!=="far"){bar("brace",P(0,0,2.55),P(-.48,-.51,3.23),.019);bar("brace",P(0,0,2.55),P(.48,-.51,3.23),.019);}
 // Build the open circular rim segment by segment so it does not become an opaque disk.
 const steps=s.lod==="near"?18:s.lod==="mid"?12:8;
 for(let i=0;i<steps;i++){const a=2*Math.PI*i/steps,b=2*Math.PI*(i+1)/steps;
  bar("rim",P(Math.cos(a)*.219,-.779+Math.sin(a)*.219,2.82),P(Math.cos(b)*.219,-.779+Math.sin(b)*.219,2.82),.015);}
}
