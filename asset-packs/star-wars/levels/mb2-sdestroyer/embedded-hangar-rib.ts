import type { Vec3 } from "@scenurgy/contracts";
import { Structure, wallLift, type Detail, type Paint, type Plane } from "./modules";

/** Coordinates on the wall chart: along the wall, height, and positive
 * distance into the room. A sign changes the chart's handedness, not
 * which half of the support is illuminated. */
type P = readonly [u:number,y:number,d:number];
type Station = Readonly<{ y:number; front:number; back:number }>;
type Span = Readonly<{ a:Station; b:Station; id:string; lenses:number; start:number; end:number }>;
const paint={skin:"refit-panel",edge:"refit-shoulder",shadow:"refit-gasket",light:"refit-diffuser"} as const;
const frame={
  side:.266, frontChamfer:.021,
  // The face is 0.53 m wide around a cheek only 0.27 m deep. The inset
  // optic is 34 mm behind the cheek's outer plane, not in the front face.
  inset:.034, lensWidth:.165, trackFront:.031, trackBack:.224, bevel:.014,
  upperSeam:5.48, seamWidth:.072, joinGap:.09,
} as const;

/** Patch orientation is checked against the requested outward direction
 * after mapping both signs of both wall axes. Only the optic's actual
 * lit side is rendered; no double-sided emissive material cheats depth. */
class Rib {
  private readonly lift;
  private readonly across: Vec3;
  private readonly forward: Vec3;
  constructor(private readonly w:Structure,private readonly optics:Structure,q:Plane,private readonly u:number) {
    this.lift=wallLift(q);
    this.across=q.axis===0?[0,0,1]:[1,0,0];
    this.forward=q.axis===0?[q.sign,0,0]:[0,0,q.sign];
  }
  lightSide(sign:1|-1):Vec3 { return [this.across[0]*sign,this.across[1]*sign,this.across[2]*sign]; }
  front():Vec3 {return this.forward;}
  /** Normalize normals at the geometry builder. A triangle fan consumes
   * no duplicated opaque faces underneath its own capsule. */
  face(id:string,mat:Paint,poly:readonly P[],normal:Vec3) {
    const points=poly.map(([u,y,d])=>this.lift(this.u+u,y,-d));
    const a=points[0]!, drawer=mat===paint.light?this.optics:this.w;
    for(let i=1;i<points.length-1;i++) {
      const b=points[i]!,c=points[i+1]!;
      const ax=b[0]-a[0],ay=b[1]-a[1],az=b[2]-a[2];
      const bx=c[0]-a[0],by=c[1]-a[1],bz=c[2]-a[2];
      const aligned=(ay*bz-az*by)*normal[0]+(az*bx-ax*bz)*normal[1]+(ax*by-ay*bx)*normal[2];
      if(aligned<0)drawer.facet(id,mat,a,c,b);else drawer.facet(id,mat,a,b,c);
    }
  }
}

// Mid carries the same body but merges the narrow throat into its side silhouette.
const edgeU=(lod:Detail,side:1|-1)=>side*(frame.side-(lod===0?0:frame.inset));
const at = (a:Station,b:Station,y:number):Station=>{
  const t=(y-a.y)/(b.y-a.y);
  return {y,front:a.front+(b.front-a.front)*t,back:a.back+(b.back-a.back)*t};
};

/** Horizontal wall brackets join the long upright to a shorter vertical
 * segment, a shallow ankle bend and the flared toe. The exact lower
 * outline retains the old compact footprint of the kick plate. */
function ribSpans(top:number):readonly Span[] {
  const post=top-.18;
  const foot={y:0, front:1.017,back:0};
  const ankle={y:1.08,front:.493,back:0};
  const lower={y:2.43,front:.415,back:0};
  const seamA={y:frame.upperSeam,front:.400,back:0};
  const seamB={...seamA,y:seamA.y+frame.seamWidth};
  const ceiling={y:post,front:.395,back:0};
  return [
    {a:foot,b:ankle,id:"boot.shoe-lens",lenses:1,start:.105,end:.045},
    {a:ankle,b:lower,id:"boot.stem-lens",lenses:1,start:.045,end:.045},
    {a:lower,b:seamA,id:"light.lower",lenses:1,start:.045,end:.012},
    {a:seamA,b:seamB,id:"light.gasket",lenses:0,start:0,end:0},
    {a:seamB,b:ceiling,id:"light.upper",lenses:3,start:.012,end:.093},
  ];
}

/** Front-facing sheet stays 100% opaque, also across the inset. Near
 * keeps individual metal bevel facets and the panel seating; at a
 * distance, stock still covers exactly the same projected silhouette. */
function ribFace(r:Rib,id:string,{a,b,lenses}:Span,lod:Detail) {
  const left=edgeU(lod,-1),right=edgeU(lod,1);
  const B=frame.frontChamfer,S=(s:Station,u:number,d=s.front-B):P=>[u,s.y,d];
  const F=[S(a,left),S(a,right),S(b,right),S(b,left)] as const;
  if(!lenses){r.face(id+".split",paint.shadow,F,r.front());return;}
  if(lod===0) {
    const lo=at(a,b,a.y+.081),hi=at(a,b,b.y-.081);
    const I=[S(lo,left+.057,lo.front-B-.020),S(lo,right-.036,lo.front-B-.020),
      S(hi,right-.036,hi.front-B-.020),S(hi,left+.057,hi.front-B-.020)] as const;
    for(let k=0;k<4;k++){
      const j=(k+1)%4;
      r.face(id+".perimeter",paint.edge,[F[k]!,F[j]!,I[j]!,I[k]!],r.front());
    }
    r.face(id+".front-insert",paint.skin,I,r.front());
  } else r.face(id+".front-insert",paint.skin,F,r.front());

  // A short paired dark mechanical vent belongs to the ankle's steel
  // face. Its few millimetres of recess are outside the glowing cheek.
  if(id.endsWith("stem-lens") && lod===0)for(const [i,lo] of [1.32,1.57].entries()) {
    const bot=at(a,b,lo),hi=at(a,b,lo+.096), lift=(s:Station)=>s.front-B-(lod===0?.017:-.003);
    r.face(id+".intake"+i,paint.shadow,
      [S(bot,-.154,lift(bot)),S(bot,.154,lift(bot)),S(hi,.154,lift(hi)),S(hi,-.154,lift(hi))],r.front());
  }
}

/** The capsule lives in an orthonormal two-dimensional chart measured
 * along this part of the continuous cheek rail. Therefore the rounded
 * end measures the same clearance across each bend, rather than a pair
 * of unrelated offsets in world Y. The tangent never has an along-wall
 * component: both cheek spines keep exactly the same U across all spans. */
function glass(r:Rib,id:string,{a,b}:Span,t0:number,t1:number,lod:Detail,side:1|-1) {
  const H=b.y-a.y,D=b.front-a.front,len=Math.hypot(H,D),Y=H/len,Z=D/len;
  const radius=frame.lensWidth*.5*Y;
  const U=edgeU(lod,side)-side*(lod===0?frame.inset-.004:-.004);
  const mid=(frame.trackFront+frame.trackBack)/2,dStart=a.front-mid;
  const segments=lod===0?(Y<.96?4:3):1;
  // The actual chord tips, not an unsampled circle extremum, meet the
  // specified station. Odd tessellation otherwise adds an unplanned
  // r * (1 - cos(pi/(2n))) gap to each nearest fitted end.
  const cap=segments%2===0?radius:radius*Math.cos(Math.PI/(2*segments));
  const lo=t0+cap,hi=t1-cap;
  if(!(hi>lo))throw new RangeError("Capsule too short");
  const loop:P[]=[];
  for(const [t0,theta] of [[lo,Math.PI],[hi,0]] as const)for(let i=0;i<=segments;i++) {
    const angle=theta+Math.PI*i/segments,x=radius*Math.cos(angle),s=t0+radius*Math.sin(angle);
    loop.push([U,a.y+Y*s-Z*x,dStart+Z*s+Y*x]);
  }
  r.face(id+(side===1?"":".opposite"),paint.light,loop,r.lightSide(side));
}

/** Emit each span's optic. The stock can use fewer integrated faces at
 * distance, but every narrow lens still faces the same along-wall side. */
function emitLenses(r:Rib,id:string,s:Span,lod:Detail) {
  const {a,b,lenses}=s;
  if(!lenses)return;
  const len=Math.hypot(b.y-a.y,b.front-a.front);
  const width=(len-s.start-s.end-frame.joinGap*(lenses-1))/lenses;
  for(let i=0;i<lenses;i++) {
    const t0=s.start+i*(width+frame.joinGap);
    const lit=s.lenses===3?id.replace(".light.upper",".light")+".lens"+i:id+".lens";
    glass(r,lit,s,t0,t0+width,lod,1);
    glass(r,lit,s,t0,t0+width,lod,-1);
  }
}

/** Corresponding chevron cheeks of every span have the same fitted
 * polycarbonate lens line. The asymmetric lower boot is tilted on both
 * sides; the longitudinal crease does not send one optic through its cap. */
function shellSide(r:Rib,id:string,s:Span,lod:Detail,side:1|-1) {
  const {a,b,lenses}=s,B=frame.frontChamfer;
  const suffix=side===1?"":".opposite";
  const S=(p:Station,u:number,d:number):P=>[u,p.y,d];
  const edge=()=>edgeU(lod,side);
  const lip=()=>edge()-side*frame.inset;
  const open=id+".seat"+suffix;
  const strip=(name:string,mat:Paint,U0:(p:Station)=>number,D0:(h:Station)=>number,
   U1:(p:Station)=>number,D1:(h:Station)=>number)=>{
    r.face(open+name,mat,[S(a,U0(a),D0(a)),S(a,U1(a),D1(a)),S(b,U1(b),D1(b)),S(b,U0(b),D0(b))],r.lightSide(side));
  };
  if(!lenses||lod!==0) strip("",lenses?paint.edge:paint.shadow,edge,h=>h.back,edge,h=>h.front-B);
  else {
    // At Near: two rails and the actual return of a narrow trough
    // under each cheek. The broad opaque face joins the metal at the
    // foremost edge of both housings; a ray into either opening must
    // meet that cheek's own diffuser/backing first.
    const d0=(h:Station)=>h.front-frame.trackBack,d1=(h:Station)=>h.front-frame.trackFront;
    const t=frame.bevel;
    strip("",paint.edge,edge,h=>h.back,edge,d0);
    strip(".front",paint.edge,edge,d1,edge,h=>h.front-B);
    strip(".return-rear",paint.edge,edge,d0,lip,h=>d0(h)+t);
    strip(".return-front",paint.edge,lip,h=>d1(h)-t,edge,d1);
    strip(".trough",paint.shadow,lip,h=>d0(h)+t,lip,h=>d1(h)-t);
  }
}

/** Real opaque body, closed into the original backing instead of adding
 * two hidden wall-facing sheets. The front metal never carries a lens. */
function section(r:Rib,id:string,s:Span,lod:Detail) {
  ribFace(r,id,s,lod);
  shellSide(r,id,s,lod,1);
  shellSide(r,id,s,lod,-1);
}

/** Keep the wider cast foot BEHIND the optic tracks. Neighbouring
 * service covers retain their existing placement, and neither of these
 * braces can occlude, bend or displace its cheek lens. */
function shoeBraces(r:Rib,id:string,a:Station,b:Station) {
  const y=.86,t=(y-a.y)/(b.y-a.y),df=a.front+(b.front-a.front)*t;
  const start=a.front-.26,finish=df-.26;
  for(const [side,toe] of [[-1,-.640],[1,.360]] as const) {
    const u=edgeU(0,side), A:P=[u,a.y,start],B:P=[toe,a.y,start],C:P=[u,y,finish];
    const part=id+".boot.cast-brace-"+(side===1?"right":"left");
    r.face(part,paint.edge,[A,B,C],r.front());
    r.face(part,paint.edge,[B,[toe,a.y,a.back],[u,y,0],C],r.lightSide(side));
  }
}

/** Equal along-wall placement for the same reusable supports at all LODs. */
export function hangarRibCenter(a:number,b:number) {
  const width=b-a;
  return a+Math.max(.79,Math.min(width*.26,width-.40));
}

/** The module supplies zero room contact changes: all articulated rib
 * optics and hardware sit on the standing architecture's own stock. */
export function hangarWallRib(w:Structure,q:Plane,id:string,centre:number,top:number,lod:Detail,optics:Structure=w) {
  const r=new Rib(w,optics,q,centre),spans=ribSpans(top);
  // Collapse the three upper steel sections into one solid extrusion
  // at distance. Keep both lower bends and all six optics on each
  // cheek, without new contact or a photo on the distant facade.
  if(lod!==0){
    section(r,id+"."+spans[0]!.id,spans[0]!,lod);
    section(r,id+"."+spans[1]!.id,spans[1]!,lod);
    section(r,id+".light.upright",{...spans[2]!,b:spans[4]!.b},lod);
  } else for(const s of spans)section(r,id+"."+s.id,s,lod);
  if(lod===0)shoeBraces(r,id,spans[0]!.a,spans[0]!.b);
  const lamps:readonly Span[]=lod===0?spans:lod===1
    ?[spans[0]!,spans[1]!,spans[2]!,{...spans[4]!,lenses:1}]
    :[spans[0]!,spans[1]!,{...spans[2]!,b:spans[4]!.b,end:spans[4]!.end}];
  // Thin individual gaps are resolvable nearby. At distance the three
  // upper diffusers share one continuous optical guide per side; the
  // Far guide also spans the lower vertical run. Both lower angled
  // lamps remain separate because their actual directions are different.
  for(const s of lamps)emitLenses(r,id+"."+s.id,s,lod);
  const p=spans.at(-1)!.b;
  const l=edgeU(lod,-1),h=edgeU(lod,1);
  r.face(id+".light.head",paint.edge,[[l,p.y,p.back],[h,p.y,p.back],
    [h,p.y,p.front-frame.frontChamfer],[l,p.y,p.front-frame.frontChamfer]],[0,1,0]);
}
