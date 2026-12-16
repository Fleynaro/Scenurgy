import { Draft,type Mesh,type V } from "@scenurgy/asset-sdk/skinned-mesh";
import { bodyPigment,smooth,along,claw,speciesBody,prefix } from "@scenurgy/characters-deprecated-pack/kit";
import { type Measurements } from "./parameters";
import { Anatomy,xyz } from "./anatomy";
import { basis,read,regions } from "./atlas";
import { partition } from "./partition";
import { bind,skin } from "./rig";
import { Portrait,face } from "./facial";

/** @param shape - Current adult. @param id - Persistent source sample.
 * Keep pigmentation independent of the biological shape coefficients. */
function tint(shape:Anatomy,id:number):V|undefined{
  const [x,y,z]=xyz(basis(),id);
  if(y<6.11||z<0.55)return;
  const u=Math.abs(x);
  const cheek=smooth(0.15,0.36,u)*smooth(0.61,0.42,u)*smooth(0.5,0.06,Math.abs(y-6.99));
  const tint=shape.p.complexion*cheek;
  const {spots,stripes,feline}=shape.traits;
  const dark=1-0.71*cheek*spots*Math.max(0,Math.sin(id*3.19))**9-
      0.64*cheek*stripes*Math.max(0,Math.cos(39*y-14*u))**2-
      0.7*feline*smooth(1.51,1.65,z)*smooth(0.2,0.08,u);
  // The measured seam is at 660.7 mm. A tapered vermilion field
  // follows the cupid’s bow and fades before the chin. Do not use a
  // material seam: duplicated corners made the old patch razor sharp.
  const seam=y-6.607;
  const wide=Math.max(0,1-(u/0.264)**1.84);
  const span=seam>=0?0.081+0.024*Math.exp(-((u-0.081)**2)/0.0024):0.113;
  const lip=smooth(1.34,1.46,z)*smooth(0.26,0.19,u)*smooth(span*wide+0.016,span*wide-0.034,Math.abs(seam));
  const pigment=(shift:number)=>{
    const skin=(shape.p.skinColor>>shift)&255;
    const dye=(shape.p.lipColor>>shift)&255;
    const ratio=Math.min(1.55,(14+skin+0.5*(dye-skin))/(14+skin));
    return 1+lip*(ratio**2-1);
  };
  return [dark*(1+0.16*tint)*pigment(16),dark*(1-0.19*tint)*pigment(8),dark*(1-0.18*tint)*pigment(0)];
}

/** @param shape - Current mesh. @param ids - Triangles of a measured patch.
 * @returns World-space centroid of its bounding box for gear registration. */
function center(shape:Anatomy,ids:number[]):V{
  let l=Infinity,r=-Infinity,b=Infinity,t=-Infinity,n=Infinity,f=-Infinity;
  for(const id of ids){
    const [x,y,z]=shape.point(id);
    l=Math.min(l,x);r=Math.max(r,x);b=Math.min(b,y);t=Math.max(t,y);n=Math.min(n,z);f=Math.max(f,z);
  }
  return [(l+r)/2,(b+t)/2,(n+f)/2];
}

/** @param p - Final phenotype. This provider has no dependency on any
 * historical vertex, posed surface, renderer or third-party app instance. */
export function araDraft(p:Measurements){
  const shape=new Anatomy(p), t=shape.traits;
  const draft=new Draft(["hair","brows"],bodyPigment(p,t));
  const at=bind(draft,shape),portrait=new Portrait(shape);
  draft.group("body","Body",null,at("hips"));
  draft.group("torso","Torso","body",at("chest"));
  draft.group("head","head","neck",at("head"));
  draft.group("mouth","mouth","head",shape.lips);
  const indices=new WeakMap<Mesh,Map<number,number>>();
  const vertices=(mesh:Mesh,id:number)=>{
    let batch=indices.get(mesh);
    if(!batch){batch=new Map();indices.set(mesh,batch);}
    const index=batch.get(id);
    if(index!==undefined)return index;
    const value=mesh.vertex(shape.point(id),skin(id),read(regions(),id)===0?portrait.actions(id):{},tint(shape,id));
    batch.set(id,value);
    return value;
  };
  for(const [id,area] of partition(0)){
    const joint=draft.joints.find(j=>j.id===id);
    const datum=joint?.at??center(shape,area.indices);
    const last=partition(2).has(id)?2:partition(1).has(id)?1:0;
    draft.part(id,area.type,area.parent,datum,"skin",last,(mesh,level)=>{
      const local=partition(level).get(id);
      if(!local)throw Error("Missing Ara area "+id);
      for(let i=0;i<local.indices.length;i+=3){
        const corner=(k:number)=>vertices(mesh,read(local.indices,i+k));
        mesh.tri(corner(0),corner(1),corner(2));
      }
    });
  }
  face(draft,portrait);
  if(t.claws>=0.005)for(const s of [1,-1] as const){
    const name=prefix(s), finger=name+"Index3";
    const root=at(finger);
    const tip=along(at(name+"Index2"),root,1.9+1.2*t.claws);
    claw(draft,name+"Hand",finger,root,tip,0.04*shape.scale,s);
  }
  if(Math.max(t.fur,t.scales,t.tail,t.dorsal)>=0.005)appendages(draft,shape,at);
  return draft;
}

/** @param draft - Current declarations. @param shape - Native mesh.
 * @param at - Active joint map. Select local anchors on the new form;
 * no retained Studio attachment IDs enter this path. */
function appendages(draft:Draft,shape:Anatomy,at:(name:string)=>V){
  const unit=1760/shape.p.height;
  const mm=([x,y,z]:V):V=>[unit*x,unit*y,unit*z];
  const surface=(point:V,direction:V,ids:readonly number[])=>{
    let best=Infinity,index=-1;
    for(const id of ids){
      const [x,y,z]=shape.point(id);
      const score=(x-point[0])**2+(y-point[1])**2+(z-point[2])**2-
        shape.scale*0.45*(direction[0]*x+direction[2]*z);
      if(score<best){index=id;best=score;}
    }
    return index;
  };
  const backIds=Array.from(partition(0).values()).filter(x=>["chest","abdomen","pelvis"].includes(x.id)).flatMap(x=>x.indices);
  const spine=(y:number)=>{
    const id=surface([0,y,-shape.scale],[0,0,-1],backIds);
    return [mm(shape.point(id)),skin(id)] as const;
  };
  const rear=spine(at("hips")[1]);
  speciesBody(draft,shape.p,shape.traits,{
    sacrum:rear[0],
    back(v){return spine((1005+396*v)/unit);},
    limb(s,arm,u,v){
      const id=prefix(s)+(arm?"Forearm":"Shin");
      const start=at(id),end=at(prefix(s)+(arm?"Hand":"Foot"));
      const dir:V=[s*Math.sin(u*Math.PI*2),0,Math.cos(u*Math.PI*2)];
      const area=partition(0).get(id);
      if(!area)throw Error("Missing limb patch "+id);
      const sample=surface(along(start,end,v-1),dir,area.indices);
      return [shape.point(sample),skin(sample)];
    }
  });
}
