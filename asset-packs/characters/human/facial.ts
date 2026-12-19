import {dental} from "./teeth";
import {cosmetics} from "./tattoo";
import type { Draft,V } from "@scenurgy/asset-sdk/skinned-mesh";
import { Face, crown, expressions, facialHair, hairstyle, cheekFur, whiskers, ramp, smooth, prefix, type Side } from "@scenurgy/characters-deprecated-pack/kit";
import { Anatomy, ancestry, xyz } from "./anatomy";
import { basis, deltas, regions,read } from "./atlas";
import {HeadMap} from "./head-map";

const matched = ["eyeBlinkLeft","eyeBlinkRight","eyeWideLeft","eyeWideRight",
  "eyeSquintLeft","eyeSquintRight","browDownLeft","browDownRight","browOuterUpLeft",
  "browOuterUpRight","noseSneerLeft","noseSneerRight","browInnerUp","mouthPucker","mouthFunnel"];
type Offsets=Record<string,V>;

/** @param shape - One adult mesh, including its neutral eyelid folds.
 * @returns Source-correct sparse *actions* blended with the same ancestry
 * coefficients as the neutral surface. Never bake an expression into rest. */
function authored(shape:Anatomy){
  const result=new Map<number,Offsets>();
  for(const [base,weight] of ancestry(shape.p)){
    if(weight===0)continue;
    for(const name of matched){
      const data=deltas(base+":"+name);
      const scale=0.001*weight*shape.scale;
      for(let k=0;k<data.length;k+=4){
        const id=read(data,k);
        if(id>=regions().length||regions()[id]!==0)continue;
        const v=result.get(id)??{};
        const prev=v[name]??[0,0,0];
        v[name]=[prev[0]+read(data,k+1)*scale,prev[1]+read(data,k+2)*scale,prev[2]+read(data,k+3)*scale];
        result.set(id,v);
      }
    }
  }
  return result;
}

/** Bind portable groom and ARKit operators to the actual transformed mesh.
 * The old parametric skull is never drawn. A 230-mm local chart is used by
 * existing procedural trims; the measured eye line registers the frame. */
export class Portrait extends Face {
  private offsets?: Map<number,Offsets>;
  readonly scale:number;
  readonly center:V;
  readonly fringe:number;
  readonly map:HeadMap;
  /** @param shape - Deformed source identity before assigning a skeleton. */
  constructor(readonly shape:Anatomy){
    super(shape.p,true);
    const {left,right,p}=shape;
    this.scale=(p.height-(left[1]+right[1])/2)/120;
    this.center=[0,p.height-230*this.scale,(left[2]+right[2])/2-68*this.scale];
    this.fringe=1+0.07*(p.faceWidth-0.5);
    this.map=new HeadMap(shape);
  }
  override pos([x,y,z]:V):V{
    const size=this.scale;
    return [x*size*this.fringe,this.center[1]+size*y,this.center[2]+size*z*this.depth];
  }
  /** @param a - Hair azimuth. @param y - Standard portrait latitude.
   * Shape only the support; strand loft and combing remain procedural. */
  override shell(a:number,y:number):V{
    const sample=this.map.scalp(a,this.center[1]+this.scale*y);
    if(!sample)return super.shell(a,y);
    return [sample[0]/(this.fringe*this.scale),y,(sample[2]-this.center[2])/(this.depth*this.scale)];
  }

  /** @param x - Lateral follicle. @param y - Height, both in metres.
   * Recover expression displacements at the actual skinned triangle. */
  probe(x:number,y:number){
    const sample=this.map.front(x,y);
    if(!sample)return;
    const motion:Offsets={};
    for(const [id,w] of sample.weights)for(const [name,delta] of Object.entries(this.actions(id))){
      const current=motion[name]??[0,0,0];
      motion[name]=[current[0]+delta[0]*w,current[1]+delta[1]*w,current[2]+delta[2]*w];
    }
    return {z:sample.z,motion};
  }

  /** @param id - Persistent vertex irrespective of reduced LOD. A source
   * action replaces (never adds to) the matching analytical action. Scenurgy
   * alone drives jaw opening, the lip-seal product and side-specific smile. */
  actions(id:number):Offsets{
    const [x,y,z]=xyz(basis(),id);
    if(y<6.10||y>7.96||z<0.53)return {};
    const seam=(y-6.607)*100;
    const latitude=y>6.9?110+100*(y-7.28):this.mouth+seam;
    const seal=smooth(13,3,Math.abs(seam))*smooth(1.26,1.42,z)*smooth(0.30,0.19,Math.abs(x));
    const row=expressions(this,[100*x,latitude,100*z-55],100*x,
      seal>0?{lip:seam>=0?1:-1,seal}:{});
    for(const name of matched)delete row[name];
    const native=(this.offsets??=authored(this.shape)).get(id);
    return native?{...row,...native}:row;
  }
}

/** @param draft - One performer. @param f - Current face.
 * @param s - Anatomical left (+X) or right. Gaze moves only the optical cap;
 * rotating the socket too would double the displacement in first person. */
function eye(draft:Draft,f:Portrait,s:Side){
  const {p,shape}=f;
  const side=prefix(s), at=s===1?shape.left:shape.right;
  const scale=shape.scale/100;
  const radius=12.4*scale*(1+0.22*(p.eyeSize-0.5)+0.32*shape.traits.largeEyes);
  draft.part(side+"Eye","eye","head",at,"sclera",2,(m,l)=>{
    m.ellipsoid(at,[radius,radius,radius],([24,16,10] as const)[l],([14,10,7] as const)[l]);
  });
  for(const pupil of [false,true]){
    const id=side+(pupil?"Pupil":"Iris");
    const paint=pupil?"pupil":"iris";
    draft.part(id,paint,side+"Eye",at,paint,2,(m,l)=>{
      const size=radius*(0.38+0.2*p.irisSize)*(pupil?0.39:1);
      const lift=(pupil?0.41:0.19)*scale;
      const radial=(x:number,y:number)=>Math.sqrt(Math.max(0,radius*radius-x*x-y*y));
      m.grid(([26,16,10] as const)[l],([5,3,2] as const)[l],(u,v)=>{
        const angle=u*2*Math.PI;
        const a=Math.cos(angle)*size*(1-v)*(pupil?1-0.78*shape.traits.slit:1);
        const b=Math.sin(angle)*size*(1-v)*(pupil?1+0.66*shape.traits.slit:1);
        const z=radial(a,b);
        const target:Offsets={};
        for(const [key,x,y] of [["In",-s*3.5,0],["Out",s*3.5,0],["Up",0,2.9],["Down",0,-2.9]] as const){
          const dx=x*scale, dy=y*scale;
          target["eyeLook"+key+(s===1?"Left":"Right")]=[dx,dy,radial(a+dx,b+dy)-z+0.4*scale];
        }
        const hue=pupil?1:0.5+0.6*Math.sin(v*Math.PI)+0.25*Math.cos(angle*13)*(1-v);
        return m.weld([at[0]+a,at[1]+b,at[2]+z+lift],"head",target,[hue,hue,hue]);
      },true);
    });
  }
  // Unlike one-nearest rounding, barycentric projection preserves a
  // continuous helix over the outer ridge and keeps its expression weights.
  draft.part(side+"Brow","eyebrow","head",at,"brows",2,(m,l)=>{
    m.grid(([32,19,10] as const)[l],3,(u,v)=>{
      const arch=Math.sin(u*Math.PI);
      const x=at[0]+s*scale*(-20+42*u);
      const lift=15+7*(p.browHeight-0.5)+arch*(2+5*p.browArch);
      const y=at[1]+scale*(lift+(v-0.5)*(2+6*p.browThickness)*(1-0.65*u));
      const sample=f.probe(x,y);
      // Extremely wide authored orbits can reach past the temple seam.
      // Fall back to a nearby inward sample, never the other side of the head.
      const base=sample??f.probe(at[0],y);
      const z=base?.z??at[2]+radius;
      const shade=0.83+0.27*v+0.08*Math.cos(31*u);
      return m.weld([x,y,z+1.1*scale],"head",base?.motion,[shade,shade,shade]);
    },false,s===-1);
  });
}

/** @param draft - Native skin hierarchy. @param f - Projection chart.
 * Source mesh has no separate eyeball, hair card, or animated tongue. */
export function face(draft:Draft,f:Portrait){
  const {shape}=f,t=shape.traits;
  for(const side of [1,-1] as const){
    eye(draft,f,side);
    if(t.fur>=0.005)cheekFur(draft,f,side,t.fur);
    if(t.feline>=0.005)whiskers(draft,f,side,t.feline);
  }
  const [x,y,z]=shape.lips, mm=shape.scale/100;
  const center:V=[x,y+5*mm,z-22*mm];
  draft.part("tongue","tongue","head",center,"tongue",2,(m,l)=>{
    m.ellipsoid(center,[14*mm,5*mm,19*mm],([14,10,6] as const)[l],([8,6,4] as const)[l],"head",([,v,w])=>
      expressions(f,[0,34+(v-center[1])/mm,62+(w-center[2])/mm],0,
      {jaw:1,tongue:ramp(((w-center[2])/mm+19)/38)}));
  });
  dental(draft,f);
  crown(draft,shape.p,t,f);
  hairstyle(draft,f);
  facialHair(draft,f,(u,h)=>{
    const [x,,z]=f.skin(u,h);
    const v=h+(f.shape.lips[1]-f.center[1]-f.mouth*f.scale)/f.scale*smooth(96,48,h);
    const [wx,wy]=f.pos([x,v,z]);
    const probe=f.probe(wx,wy);
    return {at:[x,v,probe?(probe.z-f.center[2])/(f.depth*f.scale):z],motion:probe?.motion??{}};
  });
  cosmetics(draft,f);
}
