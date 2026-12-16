import {
  composePoses,applyPose,type AssetRig,type GalleryMesh,type LocalPose,
  type MotionFrame,type MotionProgram,type MotionRequest,type MotionVec,
} from "@scenurgy/asset-sdk";

const marker="seat-left-thigh-surface";
const handName="leftHand",thighName="leftThigh";
const fixed=[0,1,2] as const;
type Weighted={at:MotionVec;weights:readonly (readonly [number,number])[]};
type Tri=readonly [Weighted,Weighted,Weighted];
type SceneTri=readonly [MotionVec,MotionVec,MotionVec];
type SignedHand={vertices:Tri;part:string;face:number};
type Bound=readonly [MotionVec,MotionVec];
type PairWitness=(face:Readonly<{part:string;face:number}>)=>void;
const skinContactCap=1100,edgeEpsilon=1e-9;
const add=(a:MotionVec,b:MotionVec,k:number):MotionVec=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k];
const minus=(a:MotionVec,b:MotionVec)=>add(a,b,-1);
function at<T>(rows:ArrayLike<T>,i:number):T{
  const v=rows[i];if(v===undefined)throw Error("Invalid seated contact witness");return v;
}

/** An observer marker is data, never a physical or visible prop. Require
 * all three identities before activating so other actions are unchanged. */
function authored(request:MotionRequest){
  return request.props?.some(p=>p.id===marker&&p.solid===false&&p.opacity===0)&&
    request.tracks.some(t=>t.kind==="reach"&&t.joint===handName&&t.target.space==="prop"&&t.target.id===marker)&&
    request.events?.some(e=>e.id==="seated");
}
export function seatedContactScene(request:MotionRequest):MotionRequest{
  return authored(request)?{...request,props:request.props?.filter(p=>p.id!==marker)??[]}:request;
}

function palette(rig:AssetRig,frame:MotionFrame){
  const out:LocalPose[]=[];
  for(const [i,j] of rig.joints.entries()){
    const p=at(frame.positions,i),q=at(frame.rotations,i),parent=out[j.parent];
    out.push({position:p,rotation:parent?composePoses(parent,{position:[0,0,0],rotation:q}).rotation:q});
  }
  return out;
}
const pose=(w:Weighted,bind:AssetRig,joints:LocalPose[])=>{
  const p:[number,number,number]=[0,0,0];
  for(const [i,k] of w.weights){
    if(!k)continue;
    const q=applyPose(minus(w.at,at(bind.joints,i).at),at(joints,i));
    for(const d of fixed)p[d]+=q[d]*k;
  }
  return p;
};

function chart(rig:AssetRig,meshes:readonly GalleryMesh[]){
  const thigh=rig.joints.findIndex(j=>j.id===thighName),wrist=rig.joints.findIndex(j=>j.id===handName);
  const shin=rig.joints.findIndex(j=>j.id==="leftShin");
  if(thigh<0||shin<0||wrist<0)return;
  const hip=at(rig.joints,thigh).at,knee=at(rig.joints,shin).at,span=minus(knee,hip);
  const squared=span.reduce((s,n)=>s+n*n,0);
  if(squared<.04)return;
  const hand:SignedHand[]=[],support:Tri[]=[];
  const thighRig=rig.joints.map((_,i)=>{
    for(let p=i;p>=0;p=at(rig.joints,p).parent)if(p===thigh)return true;
    return false;
  });
  const ratio=(rig.stature??1.74)/1.74;
  for(const m of meshes){
    const skin=m.skin;
    if(!skin||m.background||m.unlit||(m.opacity??1)<.98)continue;
    const packed=new Map<number,Weighted>();
    let accepted=0;
    function get(i:number){
      let row=packed.get(i);
      if(row)return row;
      const p:MotionVec=[at(m.positions,3*i),at(m.positions,3*i+1),at(m.positions,3*i+2)];
      const weights=Array.from({length:4},(_,j)=>[at(skin!.indices,4*i+j),at(skin!.weights,4*i+j)] as const).filter(x=>x[1]>0);
      row={at:p,weights};
      packed.set(i,row);return row;
    }
    const row=(i:number):Tri=>[get(at(m.indices,i)),get(at(m.indices,i+1)),get(at(m.indices,i+2))];
    // Wholly retain each signed part, including the whole skin seam at
    // the forearm. Never select a vertex prefix merely because the wrist
    // is detailed, infer parts from tint, or skin an accessory as a hand.
    for(const range of m.surfaces??[{part:m.part,firstIndex:0,indexCount:m.indices.length}]){
      if(range.part!=="leftHand"&&range.part!=="leftForearm")continue;
      for(let i=range.firstIndex;i<range.firstIndex+range.indexCount;i+=3)
        hand.push({vertices:row(i),part:range.part,face:i/3});
    }
    for(let i=0;i<m.indices.length;i+=3){
      const tri=row(i);
      const c=fixed.map(d=>(tri[0].at[d]+tri[1].at[d]+tri[2].at[d])/3) as unknown as MotionVec;
      const ray=minus(c,hip);
      const t=fixed.reduce<number>((n,d)=>n+ray[d]*span[d],0)/squared;
      // Keep the already bounded, signed middle-thigh chart. Nothing about
      // the skirt, shin or a separate chair can grant wrist support.
      if(t<.16||t>.84||Math.hypot(...add(ray,span,-t))>.18*ratio)continue;
      const thighInfluence=tri.reduce((sum,p)=>sum+p.weights.reduce((num,[j,w])=>num+(thighRig[j]?w:0),0),0);
      if(thighInfluence>1.56){support.push(tri);accepted++;}
      if(accepted>3400||support.length>6200)return;
    }
  }
  if(!hand.length||!support.length)return;
  return {hand,support,ratio};
}
const bounds=([a,b,c]:SceneTri):Bound=>[
  [Math.min(a[0],b[0],c[0]),Math.min(a[1],b[1],c[1]),Math.min(a[2],b[2],c[2])],
  [Math.max(a[0],b[0],c[0]),Math.max(a[1],b[1],c[1]),Math.max(a[2],b[2],c[2])],
];
const surrounds=(a:Bound,b:Bound,y:number)=>fixed.every(d=>{
  const pad=d===1?y:edgeEpsilon;
  return a[0][d]<=b[1][d]+pad&&b[0][d]<=a[1][d]+pad;
});
function clip(poly:readonly MotionVec[],side:(p:MotionVec)=>number):MotionVec[]{
  const next:MotionVec[]=[];
  for(let i=0;i<poly.length;i++){
    const a=at(poly,i),b=at(poly,(i+1)%poly.length),d=side(a),e=side(b);
    if(d>=0)next.push(a);
    if((d<0&&e>0)||(d>0&&e<0))next.push(add(a,minus(b,a),d/(d-e)));
  }
  return next;
}

/** Exact overlap of an indexed skin triangle with an upward trouser
 * triangle. Clip the original 3D skin triangle by vertical planes; this
 * retains its full height even if its XZ projection is an edge or point.
 * On the resulting convex polygon, support Y minus skin Y is affine, so
 * its maximum occurs at a polygon vertex. No sampled wrist proxy or
 * assumption that an original skin vertex projects inside the cloth. */
export function seatedTriangleDepth(hand:SceneTri,thigh:SceneTri,maxDistance:number):number|undefined{
  const e=minus(thigh[1],thigh[0]),f=minus(thigh[2],thigh[0]),up=e[2]*f[0]-e[0]*f[2];
  if(up<=1e-8||up/Math.max(1e-8,Math.hypot(...e)*Math.hypot(...f))<.17)return;
  let poly:readonly MotionVec[]=hand;
  for(let i=0;i<3;i++){
    const a=at(thigh,i),b=at(thigh,(i+1)%3),x=b[0]-a[0],z=b[2]-a[2];
    poly=clip(poly,p=>z*(p[0]-a[0])-x*(p[2]-a[2])+edgeEpsilon);
    if(!poly.length)return;
  }
  const a=thigh[0];
  const depth=(p:MotionVec)=>{
    const x=p[0]-a[0],z=p[2]-a[2];
    const s=(f[0]*z-f[2]*x)/up,t=(e[2]*x-e[0]*z)/up;
    return a[1]+s*e[1]+t*f[1]-p[1];
  };
  // Do not infer support outside the same bounded physical reach used
  // by the observer. Clip, not round or reject an entire continuous face.
  poly=clip(poly,p=>maxDistance-depth(p));if(!poly.length)return;
  poly=clip(poly,p=>maxDistance+depth(p));if(!poly.length)return;
  return poly.reduce((max,p)=>Math.max(max,depth(p)),-Infinity);
}

/** Native indexed skin and fitted thigh polygons. Both exact bounds and
 * intersection are sampled anew after each actual IK solve, so there is no
 * assumption that changing target Y simply translates that hand in Y. */
export function prepareSeatedHandContact(request:MotionRequest,rig:AssetRig,meshes:readonly GalleryMesh[],witness?:PairWitness){
  if(!authored(request))return;
  const data=chart(rig,meshes);
  if(!data)return;
  const settled=request.events?.find(e=>e.id==="seated")?.time??0;
  const {hand,support,ratio}=data;
  const pitch=.045*ratio,distance=.12*ratio;
  const cell=(n:number)=>Math.floor(n/pitch);
  const code=(x:number,z:number)=>x*4096+z;
  return (program:MotionProgram,time:number):MotionFrame=>{
    let frame=program.sample(time);
    const baseline=frame;
    if(time<settled-.16)return frame;
    const fallback=frame.props.find(p=>p.id===marker)?.at;
    if(!fallback)return frame;
    const fade=Math.max(0,Math.min(1,(time-settled+.16)/.31));
    let amount=0;
    for(let pass=0;pass<2;pass++){
      const joints=palette(rig,frame),poseCache=new Map<Weighted,MotionVec>();
      function point(p:Weighted){
        let v=poseCache.get(p);
        if(!v){v=pose(p,rig,joints);poseCache.set(p,v);}
        return v;
      }
      const scene=(tri:Tri):SceneTri=>[point(tri[0]),point(tri[1]),point(tri[2])];
      const bins=new Map<number,number[]>();
      const posed=support.map(source=>{const face=scene(source);return {face,box:bounds(face)};});
      for(const [i,{box:[lo,hi]}] of posed.entries()){
        for(let x=cell(lo[0]-edgeEpsilon);x<=cell(hi[0]+edgeEpsilon);x++)
          for(let z=cell(lo[2]-edgeEpsilon);z<=cell(hi[2]+edgeEpsilon);z++){
            const key=code(x,z),bucket=bins.get(key);
            if(bucket)bucket.push(i);else bins.set(key,[i]);
          }
      }
      const involved=new Set<Weighted>();
      let need=-Infinity;
      for(const signed of hand){
        const a=scene(signed.vertices),box=bounds(a),[lo,hi]=box,candidates=new Set<number>();
        // XZ overlap is exact for this solved pose. A correction can rotate
        // an arm as well as translate its target; rebuild after each real
        // sample rather than assume those bounds hold for another pose.
        for(let x=cell(lo[0]-edgeEpsilon);x<=cell(hi[0]+edgeEpsilon);x++)
          for(let z=cell(lo[2]-edgeEpsilon);z<=cell(hi[2]+edgeEpsilon);z++)
            for(const id of bins.get(code(x,z))??[])candidates.add(id);
        let deepest=-Infinity;
        for(const id of candidates){
          const b=at(posed,id);
          if(!surrounds(box,b.box,distance))continue;
          const delta=seatedTriangleDepth(a,b.face,distance);
          if(delta!==undefined)deepest=Math.max(deepest,delta);
        }
        if(!Number.isFinite(deepest))continue;
        // Charge original indexed vertices only when their skin triangle
        // has real overlap, including contact between original vertices.
        for(const v of signed.vertices)involved.add(v);
        if(involved.size>skinContactCap)return baseline;
        witness?.({part:signed.part,face:signed.face});
        need=Math.max(need,deepest+.007*ratio);
      }
      if(!Number.isFinite(need)||Math.abs(need)<.001*ratio)break;
      if(pass&&need<=0)break;
      const proposed=Math.max(-.085*ratio,Math.min(.095*ratio,amount+need*fade*fade*(3-2*fade)));
      if(Math.abs(proposed-amount)<.0008*ratio)break;
      amount=proposed;
      frame=program.sample(time,0,[{id:marker,at:[fallback[0],fallback[1]+amount,fallback[2]],turn:[0,0,0]}]);
    }
    return frame;
  };
}
