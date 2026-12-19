import { Draft, type Mesh, type Skin, type Level, type V } from "@scenurgy/asset-sdk/skinned-mesh";
import { cross, interp, minus, norm, plus, times } from "./rig";

export type Paint = "shell"|"green"|"seal"|"lens"|"iron"|"claret"|"fabric"|"sole";
export type Surface = (angle:number,t:number,lift?:number)=>V;
export type JointField = Skin | ((t:number,angle:number)=>Skin);
export type Row = readonly [t:number,halfWidth:number,halfDepth:number,foreOffset?:number];
type Emitter = (m:Mesh,l:Level)=>void;
const tau=Math.PI*2;
const scalar=(a:number,b:number,t:number)=>a+(b-a)*t;
const signPow=(x:number,p:number)=>Math.sign(x)*Math.abs(x)**p;

/** A closed transverse profile interpolated between human-readable stations.
 * @param rows Axial fraction, width, depth and optional forward offset in m.
 * @param t Normalized distance along the part. @returns Local half axes and offset. */
export function rowAt(rows:readonly Row[],t:number):readonly [number,number,number] {
  const a=rows[0],b=rows[rows.length-1]; if(!a||!b)throw Error("Empty ring profile");
  for(let i=1;i<rows.length;i++){
    const p=rows[i-1]!,q=rows[i]!;
    if(t<=q[0]||i===rows.length-1){
      const blend=Math.max(0,Math.min(1,(t-p[0])/(q[0]-p[0])));
      return [scalar(p[1],q[1],blend),scalar(p[2],q[2],blend),scalar(p[3]??0,q[3]??0,blend)];
    }
  }
  return [a[1],a[2],a[3]??0];
}

/** @param low Distal or bottom centre. @param high Proximal or top centre.
 * @param rows Sculpted radial profile; lengths in metres, not scaled by axial length.
 * @param exponent Superellipse exponent: 1 = circular, below 1 = flatter faces.
 * @param deform Optional local detail in world axes; e.g. a raised crest or arched cuff.
 * @returns Continuous pinning chart shared by shell, trims and markings. */
export function contour(low:V,high:V,rows:readonly Row[],exponent=1,
   deform?:(at:V,a:number,t:number)=>V):Surface {
  const axis=norm(minus(high,low));
  // A nearly lateral canister uses world Z as the alternate helper. For
  // vertical limbs the default basis stays aligned with actor left and front.
  const ref:V=Math.abs(axis[0])>.90?[0,0,1]:[1,0,0];
  const front=norm(cross(ref,axis)),left=norm(cross(axis,front));
  return (a,t,lift=0)=>{
    const [wx,dz,off]=rowAt(rows,t);
    const p=plus(interp(low,high,t),plus(times(left,(wx+lift)*signPow(Math.sin(a),exponent)),times(front,(dz+lift)*signPow(Math.cos(a),exponent)+off)));
    return deform?deform(p,a,t):p;
  };
}

/** A labeled surface is emitted directly into an SDK material batch. Its
 * parent/slot/joint identity is decided here, never recovered by clustering vertices. */
export class Atelier {
  readonly d=new Draft();
  constructor(readonly scale:number,readonly quality:number=1){}
  count(n:number,l:Level):number{return Math.max(4,Math.round(n*[1,.62,.34][l]!*this.quality));}
  pos(p:V):V {return times(p,this.scale);}
  group(id:string,parent:string|null,p:V){this.d.group(id,"Assembly",parent,this.pos(p));}
  emit(id:string,kind:string,parent:string,p:V,paint:Paint,draw:Emitter,last:Level=2){
    this.d.part(id,kind,parent,this.pos(p),paint,last,draw);
  }
  /** @param f Continuous chart with a radial positive offset. @param skin
   * Either one plate owner or a varying seal blend across a joint. */
  shell(id:string,kind:string,parent:string,paint:Paint,f:Surface,skin:JointField,
    stations:readonly number[],sectors=32,last:Level=2){
    const influence=(t:number,a:number)=>typeof skin==="function"?skin(t,a):skin;
    this.emit(id,kind,parent,f(0,.5),paint,(m,l)=>{
      const n=this.count(sectors,l);
      m.grid(n,stations.length-1,(u,v)=>{
        const t=stations[Math.round(v*(stations.length-1))]!,a=tau*u;
        return m.vertex(this.pos(f(a,t)),influence(t,a));
      },true);
      // A plate has a real underside. Keep bevel cap vertices independent of
      // the outer wall so silhouettes shade cleanly and end faces stay flat.
      for(const [ti,down] of [[stations[0]!,true],[stations[stations.length-1]!,false]] as const){
        let centre:V=[0,0,0];const ring:number[]=[];
        for(let i=0;i<n;i++){const a=i*tau/n,p=f(a,ti);centre=plus(centre,p);ring.push(m.vertex(this.pos(p),influence(ti,a)));}
        const mid=m.vertex(this.pos(times(centre,1/n)),influence(ti,0));
        for(let i=0;i<n;i++){const j=(i+1)%n;if(down)m.tri(mid,ring[j]!,ring[i]!);else m.tri(mid,ring[i]!,ring[j]!);}
      }
    },last);
  }
  /** Build a conforming painted region. @param bounds Angle interval per
   * vertical position; signed width allows the same construction on either side. */
  patch(id:string,kind:string,parent:string,paint:Paint,f:Surface,bone:Skin,t0:number,t1:number,
    bounds:(t:number)=>readonly [number,number],rows=8,cols=10,lift=.0012,last:Level=2){
    const b=bounds((t0+t1)/2);
    this.emit(id,kind,parent,f((b[0]+b[1])/2,(t0+t1)/2,lift),paint,(m,l)=>{
      m.grid(this.count(cols,l),this.count(rows,l),(u,v)=>{
        const t=scalar(t0,t1,v),[x,y]=bounds(t);return m.vertex(this.pos(f(scalar(x,y,u),t,lift)),bone);
      },false,b[1]<b[0]);
    },last);
  }
  /** Closed, smooth gasket/dome on a fixed or blended joint. */
  oval(id:string,kind:string,parent:string,paint:Paint,c:V,r:V,bone:Skin,last:Level=2){
    this.emit(id,kind,parent,c,paint,(m,l)=>m.ellipsoid(this.pos(c),this.pos(r),this.count(24,l),this.count(13,l),bone),last);
  }
  /** Extrude a convex or star-shaped planar outline with an inset shoulder
   * along its edge. @param outer Viewed in its outward-facing CCW order.
   * @param depth Vector pointing from front to back; plates have genuine returns. */
  plate(id:string,kind:string,parent:string,paint:Paint,outer:readonly V[],depth:V,bone:Skin,
    bevel=.09,last:Level=2){
    const center=times(outer.reduce<V>((s,p)=>plus(s,p),[0,0,0]),1/outer.length);
    this.emit(id,kind,parent,center,paint,(m)=>{
      const face=outer.map(p=>m.vertex(this.pos(interp(p,center,bevel)),bone));
      const shoulder=outer.map(p=>m.vertex(this.pos(plus(p,times(depth,.24))),bone));
      const back=outer.map(p=>m.vertex(this.pos(plus(interp(p,center,bevel*.6),depth)),bone));
      const fc=m.vertex(this.pos(center),bone),bc=m.vertex(this.pos(plus(center,depth)),bone);
      for(let i=0;i<face.length;i++){const k=(i+1)%face.length;
        m.tri(fc,face[i]!,face[k]!);m.quad(face[k]!,face[i]!,shoulder[i]!,shoulder[k]!);
        m.quad(shoulder[k]!,shoulder[i]!,back[i]!,back[k]!);m.tri(bc,back[k]!,back[i]!);}
    },last);
  }
}
/** Distinct stock layers use genuine radial stations, including bevels. */
export const stations=(rows:readonly Row[])=>rows.map(r=>r[0]);
