import type { V } from "@scenurgy/asset-sdk/skinned-mesh";
import { morphology } from "@scenurgy/characters-deprecated-pack/appearance";
import { smooth } from "@scenurgy/characters-deprecated-pack/kit";
import { basis, deltas, read, regions } from "./atlas";
import { controls, marks } from "./generated";
import { parameters, resolveSpecies, type Measurements } from "./parameters";

const names=["african","asian","caucasian"] as const;

/** @param p - Raw, independent lattice weights.
 * An all-zero vector means neutral, not a collapsed head. */
export function ancestry(p:Measurements) {
  const sum=p.african+p.asian+p.caucasian;
  return names.map(name=>[name,sum?p[name]/sum:1/3] as const);
}

/** @param value - Bipolar axis with the authored default at 0.5. */
function lattice(value:number){
  return value<0.5?[["min",1-2*value],["average",2*value]] as const:
    [["average",2-2*value],["max",2*value-1]] as const;
}

/** @param p - Final unquantized shape. Evaluate adult and weight corner
 * combinations in author space; only then normalize the final stature.
 * No authoring preset can accidentally enter the baby or child lattices. */
export function fieldsOf(p:Measurements){
  const field=new Map<string,number>();
  function add(key:string,weight:number){if(weight>0)field.set(key,weight);}
  const m=lattice(p.muscle), fat=lattice(0.08+0.92*p.fat);
  const age=p.maturity**2;
  for(const [sex,s] of [["female",p.femininity],["male",1-p.femininity]] as const)
    for(const [years,y] of [["young",1-age],["old",age]] as const){
      for(const [name,w] of ancestry(p))add(name+":"+sex+":"+years,w*y*s);
      for(const [muscle,u] of m)for(const [weight,v] of fat)
        if(muscle!=="average"||weight!=="average")add(sex+":"+years+":"+muscle+":"+weight,u*v*s*y);
    }
  for(const key of controls){
    const amount=p[key]*2-1;
    // Bound combinations of several already large source targets. An
    // endpoint can change multiple handles, e.g. four arm circumference axes.
    const span=["armSize","armLength","legLength","eyeSpacing","eyeTilt"].includes(key)?0.42:0.65;
    add(key+(amount<0?":min":":max"),Math.abs(amount)*span);
  }
  return field;
}

/** @param points - XYZ tuple buffer. @param id - Native source ID. */
export const xyz=(points:ArrayLike<number>,id:number):V=>[read(points,3*id),read(points,3*id+1),read(points,3*id+2)];

/** Stateless morph result. Positions and semantic source datums are
 * deliberately independent of the selected armature or garment system. */
export class Anatomy {
  readonly points=new Float64Array(basis());
  readonly scale:number;
  readonly traits;
  readonly left:V;
  readonly right:V;
  readonly lips:V;
  readonly jaw:V;
  /** @param p - One fully blended phenotype. No mutable actor state. */
  constructor(readonly p:Measurements){
    const mesh=this.points;
    for(const [name,amount] of fieldsOf(p)){
      const rows=deltas(name);
      const factor=amount*0.001;
      for(let k=0;k<rows.length;k+=4){
        const index=read(rows,k)*3;
        for(let axis=0;axis<3;axis++)
          mesh[index+axis]=read(mesh,index+axis)+factor*read(rows,k+1+axis);
      }
    }
    const t=this.traits=p[morphology];
    const source=basis(), n=regions().length;
    let floor=Infinity,crown=-Infinity;
    // Edit both visible vertices and helper loops by their immutable rest
    // coordinates. Articulations therefore follow stylized proportions too.
    for(let i=0;i<mesh.length/3;i++){
      const [x,y,z]=xyz(source,i), u=Math.abs(x);
      const a=i*3;
      const px=read(mesh,a),py=read(mesh,a+1),pz=read(mesh,a+2);
      const head=smooth(5.82,6.57,y);
      const waist=smooth(0.32,1.86,y)*smooth(3.62,1.86,y)*smooth(2.65,1.7,u);
      const span=smooth(2.1,4.8,y)*smooth(6.1,5.42,y)*smooth(0.2,1.45,u);
      const arm=smooth(1.33,2.4,u)*smooth(0.8,1.7,y);
      const long=arm*0.17*t.longArms;
      const width=0.26*(p.shoulderWidth-0.5)+0.12*t.broadFrame;
      const skull=head*0.19*(p.headSize-0.5);
      const ear=smooth(0.54,0.78,u)*head*smooth(0.98,0.6,z);
      const face=head*smooth(0.86,1.35,z);
      const dome=smooth(7.39,8.48,y)*t.cranium;
      const bridge=face*smooth(7.41,6.94,y)*smooth(0.55,0.2,u);
      const socket=face*smooth(0.26,0.08,Math.abs(y-7.28))*smooth(0.27,0.14,Math.abs(u-0.31))*t.largeEyes;
      const frame=0.39*(p.waistWidth-0.5)*waist;
      const shoulder=width*Math.max(span,arm)*Math.sign(px)*Math.min(Math.abs(px),1.72);
      const sway=face*p.asymmetry*(0.014*Math.sin(11*y)+0.006*Math.cos(4*z));
      mesh[a]=px*(1+frame+skull+0.18*dome)+shoulder+long*(px-Math.sign(px)*1.68)+
        ear*Math.sign(px)*(0.27*t.pointedEars+0.28*t.finEars-0.14*t.catEars)+
        socket*(px-0.31*Math.sign(px))*0.23+sway;
      mesh[a+1]=py+head*0.52*t.longNeck+skull*(py-6.18)+dome*0.29+long*(py-5.25)+
        ear*(0.36*t.pointedEars+1.07*t.catEars+0.16*t.finEars)*smooth(6.52,7.33,y)+
        socket*(y-7.28)*0.8;
      mesh[a+2]=pz+frame*(pz-0.15)*0.6+skull*(pz-0.4)+long*(pz-0.14)-dome*0.2-
        ear*(0.32*t.finEars+0.17*t.pointedEars)+bridge*(0.33*t.muzzle+0.14*t.reptile)+
        face*smooth(0.15,0.04,Math.abs(y-7.46))*0.09*t.brow;
      if(i<n){floor=Math.min(floor,read(mesh,a+1));crown=Math.max(crown,read(mesh,a+1));}
    }
    const scale=this.scale=p.height/(crown-floor);
    // Native X/Z sign conventions agree with the Scenurgy right-handed
    // +Z-facing frame. Anchor Y to actual sole contact, not a helper vertex.
    for(let i=0;i<mesh.length;i+=3){
      mesh[i]=read(mesh,i)*scale;
      mesh[i+1]=(read(mesh,i+1)-floor)*scale;
      mesh[i+2]=(read(mesh,i+2)-0.145)*scale;
    }
    this.left=this.mean(marks["eye.L"]);this.right=this.mean(marks["eye.R"]);
    // oris01 is the infralabial anchor below the mouth. The authored
    // outer commissure is between these two persistent central lip loops.
    this.lips=this.mean([493,474,523,520]);this.jaw=this.mean(marks.jaw);
  }
  /** @param id - Original visible or helper ID. @returns Asset metres. */
  point(id:number):V{return xyz(this.points,id);}
  /** @param loop - One landmark, possibly sampled by a multi-point cage. */
  mean(loop:readonly number[]):V {
    let x=0,y=0,z=0;
    for(const id of loop){const v=this.point(id);x+=v[0]; y+=v[1]; z+=v[2];}
    return [x/loop.length,y/loop.length,z/loop.length];
  }
}

/** @param raw - Raw actor appearance. Camera and gear both use the same
 * deformed landmarks as gaze geometry, not an averaged height estimate. */
export function characterEyes(raw:unknown){
  const {left,right}=new Anatomy(resolveSpecies(parameters(raw)));
  return {left,right};
}
