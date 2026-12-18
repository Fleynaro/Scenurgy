import type { Survey, XYZ, XZ } from "../../../../../construction/observed-model";
import source from "./site.generated.json";

type Tri=readonly [XZ,XZ,XZ];
type Seg=readonly [XZ,XZ];
type Patch={parking?:readonly Tri[];turf?:readonly Tri[];wire?:readonly Seg[];gate?:readonly Seg[]};
type Bound=readonly [number,number,number,number];
const cells=source.cells as unknown as Readonly<Record<string,Patch>>;
export const shosseynayaLinkYardBounds=source.bounds as unknown as Readonly<Record<string,Bound>>;
export const shosseynayaLinkYardEvidence=source;
const k="kondratovo.shosseynaya.footlink.yard";
const xyz=(p:XZ,y:number):XYZ=>[p[0],y,p[1]];
const blend=(a:XZ,b:XZ,t:number):XZ=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];

/** An archived paved lot bordered by light open fencing. The adjacent public
 * footpath already belongs to the source network. Nothing changes its alignment
 * or connects the closed gate to the car graph. Asphalt and wire are procedural. */
export function drawShosseynayaLinkYard(s:Survey,cell?:string){
 let parking=0,turf=0,fenceRuns=0,gates=0,tufts=0;
 for(const [id,p] of Object.entries(cells)){
  if(cell!==undefined&&cell!==id)continue;
  const owner=k+"."+id;
  for(const [a,b,c] of p.parking??[]){
   s.tri(owner+".244260","observedParkingApron","pavement",xyz(a,.009),xyz(b,.009),xyz(c,.009),[0,1,0]);
   parking++;
  }
  for(const [a,b,c] of p.turf??[]){
   s.tri(owner+".verge","observedTurf","roadsideTurf",xyz(a,.015),xyz(b,.015),xyz(c,.015),[0,1,0]);
   turf++;
   // Ground-facing views show coarse ungroomed vegetation along the fence, not mown lawn or trees.
   // Fixed positions within the narrow, clipped turf keep growth entirely out of the public walk.
   const cross=Math.abs((b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]));
   if(cross<.4||s.lod==="far")continue;
   for(const [u,v] of [[.24,.23],[.52,.23],[.20,.54]] as const){
    const x=a[0]+(b[0]-a[0])*u+(c[0]-a[0])*v,z=a[1]+(b[1]-a[1])*u+(c[1]-a[1])*v;
    const h=.19+.36*Math.abs(Math.sin(x*3.79+z*2.15));
    for(const dir of [-1,1]){
     const f:XYZ=[x-.071,.014,z+.038*dir],g:XYZ=[x+.069,.014,z-.038*dir],tip:XYZ=[x+h*.11*dir,h,z+h*.22*dir];
     s.tri(owner+".rough-grass","roughGrassStem","vergeAutumnLeaf",f,g,tip);
     s.tri(owner+".rough-grass","roughGrassStem","vergeAutumnLeaf",g,f,tip);
    }
    tufts++;
   }
  }
  for(const [kind,segments] of [["wire",p.wire??[]],["gate",p.gate??[]]] as const){
   for(const [i,[a,b]] of segments.entries()){
    const name=owner+"."+kind+"."+i,dx=b[0]-a[0],dz=b[1]-a[1],m=Math.hypot(dx,dz);
    const t:XZ=[dx/m,dz/m],n:XZ=[dz/m,-dx/m],ink="weatheredGreenRoof";
    const gate=kind==="gate",h=gate?1.55:1.60,sections=gate?2:Math.ceil(m/2.65);
    const stock="observedWireFence";
    // Rail and wire strips are drawn as two faces: lightweight and genuinely open at every LOD.
    function strap(f:XZ,y0:number,e:XZ,y1:number,w:number,label=stock){
     const xz0:XZ=[f[0]+t[0]*w,f[1]+t[1]*w],xz1:XZ=[e[0]+t[0]*w,e[1]+t[1]*w];
     const j:XYZ=[n[0],0,n[1]],l:XYZ=[-n[0],0,-n[1]];
     const [q,r,u,v]=[xyz(f,y0-w),xyz(xz0,y0+w),xyz(xz1,y1+w),xyz(e,y1-w)] as const;
     s.quad(name,label,ink,q,r,u,v,j);s.quad(name,label,ink,v,u,r,q,l);
    }
    function upright(at:XZ,y0:number,y1:number,w:number){
     const f:XZ=[at[0]-t[0]*w,at[1]-t[1]*w],e:XZ=[at[0]+t[0]*w,at[1]+t[1]*w],j:XYZ=[n[0],0,n[1]],l:XYZ=[-n[0],0,-n[1]];
     s.quad(name,stock,ink,xyz(f,y0),xyz(e,y0),xyz(e,y1),xyz(f,y1),j);
     s.quad(name,stock,ink,xyz(f,y1),xyz(e,y1),xyz(e,y0),xyz(f,y0),l);
    }
    for(let i=0;i<=sections;i++){
     if(gate&&i===1){upright(blend(a,b,.5),.09,h,.027);continue;}
     const q=blend(a,b,i/sections);
     if(s.lod==="far")upright(q,.01,h,.035);
     else s.box(name,stock,ink,xyz(q,h*.51),t,n,.073,h*1.02,.067);
    }
    for(const y of [.12,h-.085])strap(a,y,b,y,gate?.024:.017);
    if(gate){const m=blend(a,b,.5);strap(a,h-.105,m,.17,.025,"closedGateBrace");strap(m,.17,b,h-.105,.025,"closedGateBrace");gates++;}
    if(s.lod!=="far"){
     const wires=Math.ceil(m/(s.lod==="near"?.145:.32));
     for(let j=1;j<wires;j++)upright(blend(a,b,j/wires),.12,h-.085,s.lod==="near"?.0055:.009);
     for(const y of s.lod==="near"?[.31,.53,.76,.98,1.20]:[.56,1.09])strap(a,y,b,y,.006);
    }
    fenceRuns++;
   }
  }
 }
 return {parking,turf,fenceRuns,gates,tufts};
}
