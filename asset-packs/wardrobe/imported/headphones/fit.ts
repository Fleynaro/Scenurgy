import { araBinding } from "@scenurgy/characters-pack/ara-binding";
import { outwardTriangle,wearableColor,type EquipmentBody,type GalleryMesh,type GalleryValues } from "@scenurgy/asset-sdk";
import stock from "./generated/headphones";

type V = readonly [number,number,number];
type Triangle = readonly [number,number,number];
type Directions = readonly [0|1|2,0|1|2,0|1|2,1|-1];
const axes=[0,1,2] as const;
const add=(a:V,b:V,k=1):V=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k];
const sub=(a:V,b:V)=>add(a,b,-1);
const cross=(a:V,b:V):V=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const lerp=(a:V,b:V,t:number)=>add(a,sub(b,a),t);
function at<T>(xs:ArrayLike<T>,i:number):T{
  const x=xs[i];if(x===undefined)throw Error("Incomplete Ara headphone component");return x;
}
const point=(p:ArrayLike<number>,v:number):V=>[at(p,3*v),at(p,3*v+1),at(p,3*v+2)];
function bin(x:string){return Uint8Array.from(atob(x),v=>v.charCodeAt(0)).buffer;}
const triangleNormal=(p:ArrayLike<number>,[a,b,c]:Triangle)=>cross(sub(point(p,b),point(p,a)),sub(point(p,c),point(p,a)));
const groups=stock.parts.map(g=>{
  const positions=new Float32Array(bin(g.streams.positions)), quads=new Uint16Array(bin(g.streams.quads));
  const chart=new Uint16Array(bin(g.streams.cornerUV)), uv=new Float32Array(bin(g.streams.uv));
  const components=g.parts.map(c=>{
    const terminal=c.id==="seal.left"||c.id==="seal.right";
    const repeated=c.first+24*c.sides,closed=repeated+c.sides;
    const faces:{v:Triangle;uv:Triangle}[]=[];
    let stockCount=0,seamDiscard=0;
    if(terminal){
      if(c.sides!==10||c.stations!==26)throw Error("Unexpected original Ara seal topology");
      let first:V=[0,0,0],duplicate:V=[0,0,0];
      for(let k=0;k<c.sides;k++){
        const a=point(positions,c.first+k),b=point(positions,closed+k);
        if(!axes.every(axis=>Object.is(a[axis],b[axis])))
          throw Error("Original Ara closing crown does not match its first stock row");
        first=add(first,a,1/c.sides);
        duplicate=add(duplicate,point(positions,repeated+k),1/c.sides);
      }
      if(Math.hypot(...sub(first,duplicate))>1e-8)
        throw Error("Cannot repair a noncoincident Ara terminal seal");
    }
    // Ara supplied an already closed control path, then cord(closed) closed
    // it a second time. The two one-sided section frames on that repeated
    // centre make a folded, non-wall strip. Reference the exact existing
    // closing row only for the redundant terminal position IDs, keeping
    // original per-corner UVs and face sequence for every remaining face.
    const seam=(id:number)=>terminal&&id>=repeated&&id<closed?id+c.sides:id;
    for(let q=c.start;q<c.start+c.quads;q++)for(const t of [[0,1,2],[0,2,3]] as const){
      const original=t.map(i=>at(quads,4*q+i)) as unknown as Triangle;
      if(Math.hypot(...triangleNormal(positions,original))<=1e-10)continue;
      stockCount++;
      const v=original.map(seam) as unknown as Triangle;
      const zero=Math.hypot(...triangleNormal(positions,v))<=1e-10;
      const otherEnd=terminal&&q>=c.start+c.quads-c.sides;
      if(zero!==otherEnd)throw Error("Ara seam reseating collapsed a retained original face");
      if(zero){seamDiscard++;continue;}
      faces.push({v,uv:t.map(i=>at(chart,4*q+i)) as unknown as Triangle});
    }
    if(seamDiscard!==(terminal?20:0))throw Error("Unexpected Ara terminal seam fold count");
    return {...c,faces,stockCount,seamDiscard};
  });
  if(components.reduce((sum,c)=>sum+c.stockCount,0)!==g.drawable)throw Error("Ara source count changed");
  return {...g,positions,chart:uv,components};
});
type Component=typeof groups[number]["components"][number];
function component(id:Component["id"]){
  for(const [index,g] of groups.entries()){
    const c=g.components.find(c=>c.id===id);
    if(c)return {index,g,c};
  }
  throw Error("No original stock for "+id);
}

type P = {u:number;v:number;w:number;gain:number};
type Projected = {p:readonly [P,P,P];loU:number;hiU:number;loV:number;hiV:number;den:number};
const epsilon=1e-8;
function projection(a:P,b:P,c:P):Projected|undefined{
  const den=(b.u-a.u)*(c.v-a.v)-(b.v-a.v)*(c.u-a.u);
  // A face parallel to the witness ray has no projected area. Its edges
  // belong to incident triangles and are sampled by those owners instead.
  if(Math.abs(den)<1e-12)return;
  return {p:[a,b,c],loU:Math.min(a.u,b.u,c.u),hiU:Math.max(a.u,b.u,c.u),
    loV:Math.min(a.v,b.v,c.v),hiV:Math.max(a.v,b.v,c.v),den};
}
function bary(t:Projected,u:number,v:number){
  const [a,b,c]=t.p,x=u-a.u,y=v-a.v;
  const j=(x*(c.v-a.v)-y*(c.u-a.u))/t.den;
  const k=((b.u-a.u)*y-(b.v-a.v)*x)/t.den;
  return [1-j-k,j,k] as const;
}
function within(b:V){return b[0]>=-epsilon&&b[1]>=-epsilon&&b[2]>=-epsilon;}
function lerpField(p:Projected,b:V,key:"w"|"gain"){return b[0]*p.p[0][key]+b[1]*p.p[1][key]+b[2]*p.p[2][key];}
function planar(p:V,dir:Directions,gain=0):P{
  return {u:p[dir[0]],v:p[dir[1]],w:p[dir[2]]*dir[3],gain};
}
function facePlane(a:V,b:V,c:V,dir:Directions,gain:V=[0,0,0]){
  return projection(planar(a,dir,gain[0]),planar(b,dir,gain[1]),planar(c,dir,gain[2]));
}
function index(surface:readonly (readonly [V,V,V])[],dir:Directions){
  const step=.012,bins=new Map<number,Projected[]>();
  const cell=(v:number)=>Math.floor(v/step);
  const key=(i:number,j:number)=>i*8192+j;
  function cells(t:Projected,visit:(key:number)=>void){
    for(let i=cell(t.loU);i<=cell(t.hiU);i++)for(let j=cell(t.loV);j<=cell(t.hiV);j++)visit(key(i,j));
  }
  for(const [a,b,c] of surface){
    const t=facePlane(a,b,c,dir);
    if(t)cells(t,k=>{const group=bins.get(k);if(group)group.push(t);else bins.set(k,[t]);});
  }
  return (t:Projected)=>{
    const found=new Set<Projected>();
    cells(t,k=>{for(const q of bins.get(k)??[])found.add(q);});return found;
  };
}
/** Depth and gain are affine across each finite projected triangle. The
 * largest signed difference occurs at a vertex of the overlap polygon:
 * either an inside corner or an intersection of two actual edges. */
function differences(a:Projected,b:Projected,witness:(penetration:number,gain:number)=>void){
  if(a.loU>b.hiU||a.hiU<b.loU||a.loV>b.hiV||a.hiV<b.loV)return;
  function sample(u:number,v:number){
    const m=bary(a,u,v),n=bary(b,u,v);
    if(within(m)&&within(n))witness(lerpField(b,n,"w")-lerpField(a,m,"w"),lerpField(a,m,"gain"));
  }
  for(const p of a.p)sample(p.u,p.v);
  for(const p of b.p)sample(p.u,p.v);
  for(const i of axes)for(const j of axes){
    const p=at(a.p,i),q=at(a.p,(i+1)%3),r=at(b.p,j),s=at(b.p,(j+1)%3);
    const x=q.u-p.u,y=q.v-p.v,u=s.u-r.u,v=s.v-r.v,d=x*v-y*u;
    if(Math.abs(d)<1e-12)continue;
    const f=((r.u-p.u)*v-(r.v-p.v)*u)/d,h=((r.u-p.u)*y-(r.v-p.v)*x)/d;
    if(f>=-epsilon&&f<=1+epsilon&&h>=-epsilon&&h<=1+epsilon)sample(p.u+x*f,p.v+y*f);
  }
}
function faceList(body:EquipmentBody,owners:readonly string[]){
  const source=araBinding(body),out:(readonly [V,V,V])[]=[];
  // Align to the same Near charts for all camera LODs, then validate the
  // actual displayed surface and hair separately at the requested LOD.
  for(const id of owners){
    const ids=source.triangles(id,0);
    for(let i=0;i<ids.length;i+=3)out.push([
      source.point(at(ids,i)),source.point(at(ids,i+1)),source.point(at(ids,i+2)),
    ]);
  }
  return out;
}
function bounds(points:readonly V[]){
  if(!points.length)throw Error("Missing Ara anatomical support");
  return axes.map(axis=>[Math.min(...points.map(p=>p[axis])),Math.max(...points.map(p=>p[axis]))] as const);
}
function centre(interval:readonly [number,number]){return (interval[0]+interval[1])/2;}
const crownDir=[0,2,1,1] as const;

const clearance=.0008, crownLimit=.048, cupLimit=.042;
/** A separate spring travel above the already measured bare crown seat.
 * This is not an override for bulky hair, new cup positions, or scalp masks. */
const buzzTravel=.010,buzzClearance=.00038;
function archStation(c:Component,v:number){
  return Math.floor((v-c.first)/c.sides)+(c.id==="crown.pad"?6:0);
}
function pointGain(c:Component,v:number):number{
  return c.id==="arch"||c.id==="crown.pad"?Math.sin(Math.PI*archStation(c,v)/24)**2:0;
}
function buzzGain(c:Component,v:number):number{
  const i=archStation(c,v);
  // Zero displacement throughout the end seats; zero derivative at the
  // transition into the supported spring span. Pads share the same field.
  const t=Math.max(0,Math.min(1,(Math.min(i,24-i)-1)/5));
  return t*t*(3-2*t);
}
function drawnHair(body:EquipmentBody){
  const owners=new Set(body.regions.hair??[]);
  const facets:(readonly [V,V,V])[]=[];
  for(const m of body.model.meshes){
    const ranges=m.surfaces?.filter(s=>owners.has(s.part)).map(s=>[s.firstIndex,s.indexCount] as const) ??
      (owners.has(m.part)?[[0,m.indices.length] as const]:[]);
    for(const [start,count] of ranges)for(let i=start;i<start+count;i+=3)
      facets.push([point(m.positions,at(m.indices,i)),point(m.positions,at(m.indices,i+1)),point(m.positions,at(m.indices,i+2))]);
  }
  if(!facets.length)throw Error("Native Buzz preview did not supply its visible hair surface");
  return facets;
}
type Draw = readonly Float32Array[];
function observe(c:{index:number;c:Component},p:Draw,dir:Directions,surface:ReturnType<typeof index>,
  callback?:(depth:number,gain:number)=>void, gainAt=pointGain){
  let max=-Infinity, count=0;
  const xyz=at(p,c.index);
  for(const {v} of c.c.faces){
    const t=facePlane(point(xyz,v[0]),point(xyz,v[1]),point(xyz,v[2]),dir,v.map(i=>gainAt(c.c,i)) as unknown as V);
    if(t)for(const s of surface(t))differences(t,s,(depth,gain)=>{max=Math.max(max,depth);count++;callback?.(depth,gain);});
  }
  return {gap:-max,witnesses:count};
}
export const headphoneComponents=groups.flatMap(g=>g.components.map(c=>({
  id:c.id,authoredTriangles:2*c.quads,drawable:c.faces.length,stockCount:c.stockCount,seamDiscard:c.seamDiscard,
})));

/** @param body - Canonical raw wearer; hair and face are read only.
 * @param nativeFit - false reproduces the rigid uncorrected Ara stock on
 * this same actual head datum, independently of the new seating pass.
 * @returns One shared stock with only location/arch stand-off corrected. */
export function fitHeadphones(body:EquipmentBody,nativeFit=true,adaptBuzz=true){
  const left=faceList(body,["ear.left"]),right=faceList(body,["ear.right"]);
  const skull=faceList(body,["face","nose","upperLip","lowerLip"]),people=[...skull,...left,...right];
  const ls=bounds(left.flat()),rs=bounds(right.flat()),sb=bounds(skull.flat());
  const centreX=(centre(at(ls,0))+centre(at(rs,0)))/2;
  const baseline:V=[centreX,at(sb,1)[1]-stock.bodyRefs.crown,(centre(at(ls,2))+centre(at(rs,2)))/2
    -(point(component("cup.left").g.positions,component("cup.left").c.first)[2])];
  const correction:[V,V]=[baseline,baseline];
  const p=groups.map(g=>g.positions.slice());
  const move=(c:ReturnType<typeof component>, translation:V)=> {
    for(let i=c.c.first;i<c.c.first+c.c.vertices;i++)at(p,c.index).set(add(point(c.g.positions,i),translation),3*i);
  };
  const sideRows=(["left","right"] as const).map((side,i)=>{
    const cup=component(side==="left"?"cup.left":"cup.right"),seal=component(side==="left"?"seal.left":"seal.right");
    const sign=side==="left"?1:-1;
    const shape=side==="left"?ls:rs;
    const code=[1,2,0,sign] as const;
    const skin=index([...skull,...(side==="left"?left:right)],code);
    move(cup,baseline);move(seal,baseline);
    const stockPad=observe(seal,p,code,skin),stockCup=observe(cup,p,code,skin);
    if(nativeFit){
      // Centre the original ear cavity on the actual pinna. Each cup and
      // seal travel together; their relative seam and wall do not resize.
      const centreOfCup=point(cup.g.positions,cup.c.first);
      const b:V=[baseline[0],centre(at(shape,1))-centreOfCup[1],centre(at(shape,2))-centreOfCup[2]];
      move(cup,b);move(seal,b);
      const a=observe(cup,p,code,skin),s=observe(seal,p,code,skin);
      const shift=clearance-Math.min(a.gap,s.gap);
      if(!a.witnesses||!s.witnesses||!Number.isFinite(shift)||Math.abs(shift)>cupLimit)
        throw Error("Original Ara cup exceeds its signed ear seat range on "+side);
      const adjusted=add(b,[sign,0,0],shift);
      correction[i===0?0:1]=adjusted;
      move(cup,adjusted);move(seal,adjusted);
    }
    return {side,stockPad,stockCup,pad:observe(seal,p,code,skin),cup:observe(cup,p,code,skin)};
  });
  const arch=component("arch"),crown=component("crown.pad");
  function bend(c:ReturnType<typeof component>,lift:number,buzzLift=0){
    for(let v=c.c.first;v<c.c.first+c.c.vertices;v++){
      const t=archStation(c.c,v)/24;
      const where=add(lerp(correction[0],correction[1],t),[0,1,0],lift*pointGain(c.c,v)+buzzLift*buzzGain(c.c,v));
      at(p,c.index).set(add(point(c.g.positions,v),where),3*v);
    }
  }
  bend(arch,0);bend(crown,0);
  const crownSkin=index(people,crownDir);
  let signedLift=-Infinity, endCollision=0;
  if(nativeFit){
    for(const c of [arch,crown])observe(c,p,crownDir,crownSkin,(amount,gain)=>{
      if(gain>.02)signedLift=Math.max(signedLift,(amount+clearance)/gain);
      else endCollision=Math.max(amount,endCollision);
    });
    if(!Number.isFinite(signedLift)||Math.abs(signedLift)>crownLimit||endCollision>.003)
      throw Error("Original Ara arch exceeds its bounded crown seat");
    bend(arch,signedLift);bend(crown,signedLift);
  }
  let buzz:{lift:number;arch:ReturnType<typeof observe>;cushion:ReturnType<typeof observe>}|undefined;
  if(nativeFit&&adaptBuzz&&body.traits?.hair==="buzz"){
    const upper=index(drawnHair(body),crownDir);
    let required=0,endGap=0;
    for(const c of [arch,crown])observe(c,p,crownDir,upper,(amount,gain)=>{
      if(gain>1e-6)required=Math.max(required,(amount+buzzClearance)/gain);
      else endGap=Math.max(amount+buzzClearance,endGap);
    },buzzGain);
    if(!Number.isFinite(required)||required>buzzTravel||endGap>1e-6)
      throw Error("This Buzz shape exceeds original headphone spring travel: "+(required*1000).toFixed(2)+"mm; fixed end deficit "+(endGap*1000).toFixed(2)+"mm");
    bend(arch,signedLift,required);bend(crown,signedLift,required);
    buzz={lift:required,arch:observe(arch,p,crownDir,upper),cushion:observe(crown,p,crownDir,upper)};
    if(!buzz.cushion.witnesses||!buzz.arch.witnesses||buzz.cushion.gap>.003||Math.min(buzz.cushion.gap,buzz.arch.gap)<0)
      throw Error("Original headphones cannot rest on this Buzz crown without floating or cutting in");
  }
  return {p,sideRows,lift:nativeFit?signedLift:0,buzz,
    arch:observe(arch,p,crownDir,crownSkin),crown:observe(crown,p,crownDir,crownSkin)};
}

export function headphoneDraw(body:EquipmentBody,values:GalleryValues,nativeFit=true){
  const result=fitHeadphones(body,nativeFit);
  const joint=body.model.rig.joints.findIndex(j=>j.id==="head");
  if(joint<0)throw Error("Missing renderer Head anchor for Ara headphones");
  const meshes:GalleryMesh[]=groups.flatMap((g,j)=>g.components.map(c=>{
    const src=at(result.p,j),normals=new Float64Array(src.length);
    const isSeal=c.id==="seal.left"||c.id==="seal.right";
    const rings:V[]=[];
    if(isSeal)for(let row=0;row<c.stations;row++){
      let centroid:V=[0,0,0];
      for(let col=0;col<c.sides;col++)centroid=add(centroid,point(src,c.first+row*c.sides+col),1/c.sides);
      rings.push(centroid);
    }
    for(const {v} of c.faces){
      const n=triangleNormal(src,v);
      const area=Math.hypot(...n);
      if(area<1e-10)throw Error("Collapsed native Ara headphone triangle");
      if(isSeal){
        // A real folded source wall cannot be repaired by a smoother normal.
        // The radial normal of each original cushion section distinguishes a
        // winding defect from a crease bridging incompatible normal cones.
        let radial:V=[0,0,0];
        for(const i of v)radial=add(radial,sub(point(src,i),at(rings,Math.floor((i-c.first)/c.sides))));
        const orientation=n[0]*radial[0]+n[1]*radial[1]+n[2]*radial[2];
        if(orientation < -.035*area*Math.hypot(...radial))
          throw Error("Folded original Ara torus wall "+c.id+" at source corner "+v[0]);
      }
      for(const i of v)normals.set(add(point(normals,i),n),3*i);
    }
    const map=new Map<string,number>(),pos:number[]=[],nrm:number[]=[],uv:number[]=[],indices:number[]=[];
    for(const face of c.faces)for(const k of axes){
      const i=face.v[k],coord=face.uv[k],key=i+"/"+coord;
      let r=map.get(key);
      if(r===undefined){
        r=pos.length/3;map.set(key,r);pos.push(...point(src,i));
        const n=point(normals,i),d=Math.hypot(...n);
        nrm.push(n[0]/d,n[1]/d,n[2]/d);uv.push(at(g.chart,coord*2),at(g.chart,coord*2+1));
      }
      indices.push(r);
    }
    if(isSeal){
      // Keep the authored triangles, their winding and both seam charts.
      // Split only a raster smoothing vertex with incompatible incident
      // normals; the new corner has the exact same XYZ and UV as the old.
      const p=Float32Array.from(pos),n=Float32Array.from(nrm),t=Uint16Array.from(indices);
      for(let q=0;q<t.length;q+=3)if(!outwardTriangle(p,n,t,q)){
        const v=[at(t,q),at(t,q+1),at(t,q+2)] as const;
        const normal=triangleNormal(p,v),area=Math.hypot(...normal);
        for(const [k,i] of v.entries()){
          indices[q+k]=pos.length/3;pos.push(...point(p,i));
          nrm.push(normal[0]/area,normal[1]/area,normal[2]/area);
          uv.push(at(uv,2*i),at(uv,2*i+1));
        }
      }
    }
    const bone=new Float32Array(pos.length/3*4),weight=new Float32Array(bone.length);
    for(let v=0;v<bone.length;v+=4){bone[v]=joint;weight[v]=1;}
    const shell=j===0;
    const tint=values[shell?"shellTint":"padTint"];
    if(typeof tint!=="number")throw Error("Invalid original headphone tint");
    const rough=values[shell?"shellRoughness":"padRoughness"];
    if(typeof rough!=="number")throw Error("Invalid original headphone finish");
    return {part:c.id,material:"ara.headphones."+g.id,positions:Float32Array.from(pos),indices:Uint16Array.from(indices),
      normals:Float32Array.from(nrm),color:wearableColor(tint),metallic:g.finish.metalness,roughness:rough*.01,
      surfaceMap:{width:1,height:1,repeatV:true,rgba:Uint8Array.of(255,255,255,255),uv:Float32Array.from(uv)},
      skin:{indices:bone,weights:weight,morphs:[]}};
  }));
  return {meshes,result};
}
