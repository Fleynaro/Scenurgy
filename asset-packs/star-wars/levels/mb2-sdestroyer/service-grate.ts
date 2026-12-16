import type { Vec3 } from "@scenurgy/contracts";
import type { GalleryMesh, GallerySurfaceMap } from "@scenurgy/asset-sdk";
import { deckModule, Structure, type Paint, type Profile } from "./modules";

type Bay = readonly [u0:number,u1:number,v0:number,v1:number];
type FloorStock=Readonly<{id:string;p:Profile;y:number;paint:Paint;depth:number}>;

export type ServiceGrate = Readonly<{
  id:string;
  /** Top deck datum; the visual collar extends down into the existing opening. */
  at:Vec3;
  yaw:number;
  width:number;
  length:number;
  inset:number;
  drop:number;
  returnHeight:number;
  pitch:number;
  bays:readonly Bay[];
  /** Source-backed unequal endpoints of the lower trim, not a lower deck. */
  westLongReturn:boolean;
  eastEndReturn:boolean;
}>;

const EPS=1e-7;
const near=(a:number,b:number)=>Math.abs(a-b)<EPS;
export function serviceGratePoint(g:ServiceGrate,[u,y,v]:Vec3):Vec3 {
  const c=Math.cos(g.yaw),s=Math.sin(g.yaw);
  return [g.at[0]+c*u+s*v,g.at[1]+y,g.at[2]-s*u+c*v];
}

function validate(g:ServiceGrate) {
  const b=g.width/2-g.inset,d=g.length/2-g.inset;
  if(![...g.at,g.yaw,b,d,g.inset,g.drop,g.returnHeight,g.pitch].every(Number.isFinite)
     ||!(b>0&&d>0&&g.inset>0&&g.drop>0&&g.returnHeight>0&&g.pitch>0&&g.bays.length>0))
    throw new RangeError("Invalid service grate");
  for(const [i,[x0,x1,z0,z1]] of g.bays.entries()){
    if(![x0,x1,z0,z1].every(Number.isFinite)||
       !(x1>x0&&z1>z0&&x0>=-b-EPS&&x1<=b+EPS&&z0>=-g.length/2-EPS&&z1<=g.length/2+EPS))
      throw new RangeError("Invalid service grate bay");
    for(const [a,b,c,d] of g.bays.slice(0,i))
      if(Math.min(x1,b)-Math.max(x0,a)>EPS&&Math.min(z1,d)-Math.max(z0,c)>EPS)
        throw new RangeError("Overlapping service grate bays");
  }
}

/** Match whole existing floor instances, never an intersecting floor or any
 * nearby grate by its material alone. The present deck adapter is axial. */
export function ownsServiceGrateBay(g:ServiceGrate,f:FloorStock):boolean {
  if(f.paint!=="grate"||!near(f.y,g.at[1])||Math.abs(Math.cos(g.yaw)*Math.sin(g.yaw))>EPS)return false;
  const [x0,x1,a,b,c,d]=f.p;
  if(!near(a,c)||!near(b,d))return false;
  return g.bays.some(([u0,u1,v0,v1])=>{
    const [x,,z]=serviceGratePoint(g,[u0,0,v0]),[q,,r]=serviceGratePoint(g,[u1,0,v1]);
    return near(x0,Math.min(x,q))&&near(x1,Math.max(x,q))&&near(a,Math.min(z,r))&&near(b,Math.max(z,r));
  });
}

export function boundServiceGrate(g:ServiceGrate,floors:readonly FloorStock[]):readonly FloorStock[] {
  validate(g);
  const seats=floors.filter(f=>ownsServiceGrateBay(g,f));
  if(seats.length!==g.bays.length
     ||g.bays.some(b=>seats.filter(f=>ownsServiceGrateBay({...g,bays:[b]},f)).length!==1))
    throw new RangeError("Service grate does not match native deck");
  return seats;
}

/** Keep the exact old physical backing stream, with no translucent World or
 * gameplay interpretation. Only the private native Gallery image changes. */
export function preserveGrateContact(w:Structure,f:FloorStock) {
  const stock=new Structure();
  deckModule(stock,f.id,f.p,f.y,f.paint,f.depth);
  w.contact.push(...stock.contact);
}

/** Authored analytic pattern: two periodically crossing bands. It shares one
 * 16 KiB pixel store across the five bays and does not copy any source UV,
 * image, per-vertex colour, shading or floor mask. */
function grateCoverage(mesh:GalleryMesh,g:ServiceGrate):GallerySurfaceMap {
  const side=64, rgba=new Uint8Array(side*side*4), uv=new Float32Array(mesh.positions.length/3*2);
  for(let y=0;y<side;y++)for(let x=0;x<side;x++){
    const j=(y*side+x)*4,s= x<25||y<19;
    const steel=174+((x*29+y*41+(x*y)%23)%22);
    rgba[j]=steel;rgba[j+1]=steel+5;rgba[j+2]=steel+11;rgba[j+3]=s?255:0;
  }
  const c=Math.cos(g.yaw),s=Math.sin(g.yaw);
  for(let i=0;i<mesh.positions.length;i+=3){
    const u=mesh.positions[i]!-g.at[0],v=mesh.positions[i+2]!-g.at[2],j=i/3*2;
    uv[j]=(u*c-v*s)/g.pitch;
    uv[j+1]=(u*s+v*c)/g.pitch;
  }
  return {width:side,height:side,rgba,uv,repeatV:true,alpha:true,alphaCutoff:.5};
}

export function serviceGratePreview(g:ServiceGrate,seats:readonly FloorStock[]):GalleryMesh {
  const b=new Structure();
  for(const f of seats){
    const [u0,u1,v0,v1,v2,v3]=f.p,y=f.y;
    const a=[u0,y,v0] as const,c=[u0,y,v1] as const,d=[u1,y,v3] as const,e=[u1,y,v2] as const;
    b.facet(f.id,"grate",a,c,d);
    b.facet(f.id,"grate",a,d,e);
  }
  const m=b.draws()[0];
  if(!m||m.indices.length!==seats.length*6)throw new RangeError("Service grate coverage has a missing bay");
  return {...m,color:[.27,.29,.33],roughness:.82,metallic:.38,surfaceMap:grateCoverage(m,g)};
}

/** Original lower perimeter as visible surfaces only. The central volume stays
 * open to the source sky boundary; no coverage is assigned below it. */
export function serviceGrateRim(w:Structure,g:ServiceGrate) {
  validate(g);
  const x=g.width/2,z=g.length/2,h=g.inset,a=x-h,b=z-h;
  const y=-g.drop, bot=y-g.returnHeight;
  const P=(u:number,y:number,v:number)=>serviceGratePoint(g,[u,y,v]);
  const q=(n:string,a:Vec3,b:Vec3,c:Vec3,d:Vec3)=>{
    const id=g.id+"."+n;
    w.facet(id,"plate",a,b,c);
    w.facet(id,"plate",a,c,d);
  };
  const strip=(n:string,u:number,v:number,c:number,d:number)=>
    q("rim."+n,P(u,y,c),P(u,y,d),P(v,y,d),P(v,y,c));
  strip("west",-x,-a,-z,z);
  strip("east",a,x,-z,z);
  strip("near",-a,a,-z,-b);
  strip("far",-a,a,b,z);
  const start=g.westLongReturn?-x:-a,end=g.eastEndReturn?z:b;
  q("return.near",P(start,bot,-b),P(a,bot,-b),P(a,y,-b),P(start,y,-b));
  q("return.far",P(a,bot,b),P(start,bot,b),P(start,y,b),P(a,y,b));
  q("return.west",P(-a,bot,b),P(-a,bot,-b),P(-a,y,-b),P(-a,y,b));
  q("return.east",P(a,bot,-b),P(a,bot,end),P(a,y,end),P(a,y,-b));
}

export function measuredServiceGrate(scale:number,origin:Vec3):ServiceGrate {
  const M=(n:number)=>n*scale;
  return {
    id:"structure.service-grate.east",
    at:[M(4812-origin[0]),M(8-origin[1]),M(-5272-origin[2])],yaw:0,
    width:M(2104),length:M(1216),inset:M(32),drop:M(40),returnHeight:M(24),
    pitch:.20,westLongReturn:true,eastEndReturn:true,
    bays:[
      [3792,4048,-5848,-4696],
      [4080,5232,-5400,-5144],
      [4560,4752,-5880,-5432],
      [4560,4752,-5112,-4664],
      [5264,5832,-5848,-4696],
    ].map(([a,b,c,d])=>[M(a!-4812),M(b!-4812),M(c!+5272),M(d!+5272)] as const),
  };
}
