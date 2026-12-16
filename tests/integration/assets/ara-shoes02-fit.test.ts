import { createHash } from "node:crypto";
import { expect,it } from "vitest";
import { humanMotion } from "@scenurgy/animations-pack";
import { composeOutfit } from "@scenurgy/asset-runtime";
import { buildEquipmentBody } from "@scenurgy/characters-pack/equipment";
import type { EquipmentBody,GalleryMesh,GalleryModel,LocalPose } from "@scenurgy/asset-sdk";
import wardrobe from "@scenurgy/wardrobe-pack/wearables";
import { wideSoleShoeProvider } from "../../../asset-packs/wardrobe/imported/lower/shoes02";
import { shaftSections } from "../../../asset-packs/wardrobe/imported/shaft";
import { crossings,deform,faces,nearCrossing,nearestIndex,overlap,parts,posed,rayIndex,take,type Point }
  from "../../../tools/ara-wardrobe/geometry-check";

const id=wideSoleShoeProvider.id, shorts="wardrobe.ara-casual02-shorts", jeans="wardrobe.ara-male-casual01-jeans";
const shoes01="wardrobe.ara-shoes01",shoes03="wardrobe.ara-shoes03";
const source=wardrobe;
const groups=[
 {height:1.60,fat:.06,muscle:.08,femininity:0},{height:1.74,fat:.46,muscle:.50,femininity:0},
 {height:1.92,fat:.38,muscle:.99,femininity:0},{height:1.48,fat:.06,muscle:.10,femininity:1},
 {height:1.68,fat:.32,muscle:.83,femininity:1},{height:1.82,fat:.94,muscle:.15,femininity:1},
] as const;
const sides=["left","right"] as const;
type Side=(typeof sides)[number];
type Frame=readonly LocalPose[]|undefined;
const request=(ids:readonly string[],dye=0x353336)=>ids.map(provider=>({provider,
  values:{texture:"256",...(provider===id||provider===shoes01||provider===shoes03?{dye}:{})}}));
const mm=(x:number)=>Math.round(10000*x)/10;
function get<T>(v:ArrayLike<T>,i:number):T {
  const x=v[i];if(x===undefined)throw Error("Missing original stock sample "+i);
  return x;
}
const pt=(m:GalleryMesh,i:number):Point=>[get(m.positions,i*3),get(m.positions,i*3+1),get(m.positions,i*3+2)];
const own=(m:GalleryMesh,s:Side)=>[...new Set(m.indices)].filter(i=>(pt(m,i)[0]>=0)===(s==="left"));
function draw(m:GalleryModel,item:string,part:string){
  const found=m.meshes.find(r=>r.part===item+"/"+part);
  if(!found?.skin)throw Error("Missing fitted draw "+item+"/"+part);
  return found;
}
const shoe=(m:GalleryModel,item=id)=>draw(m,item,"garment.surface");
const sock=(m:GalleryModel,item=id)=>draw(m,item,"sock.surface");
function signature(m:GalleryMesh){
  if(!m.skin||!m.normals)throw Error("Missing unsigned stock skin or normals");
  const h=createHash("sha256").update(m.indices);
  if(m.surfaceMap)h.update(m.surfaceMap.uv);
  for(const i of new Set(m.indices)){
    h.update(m.positions.subarray(3*i,3*i+3)).update(m.normals.subarray(3*i,3*i+3))
      .update(m.skin.indices.subarray(4*i,4*i+4)).update(m.skin.weights.subarray(4*i,4*i+4));
  }
  return h.digest("hex");
}
function frameOf(b:EquipmentBody,s:Side,frame:Frame){
  return ["Foot","Shin"].map(k=>{
    const name=s+k,i=b.model.rig.joints.findIndex(j=>j.id===name);
    const p=frame?.[i]?.position??b.anchors[name]?.at;
    if(i<0||!p)throw Error("No "+name+" anatomical axis");
    return p;
  }) as [Point,Point];
}
function contact(b:EquipmentBody,c:GalleryModel,label:string,frame:Frame){
  const cast=(m:GalleryMesh)=>frame?deform(m,b.model.rig,frame):m;
  const regions=new Set(["leftFoot","rightFoot","leftShin","rightShin"].flatMap(k=>b.regions[k]??[]));
  const bare=faces(parts(b.model.meshes,regions).map(cast));
  const visible=faces(parts(c.meshes.filter(m=>!m.part.startsWith("wardrobe.")),regions).map(cast));
  expect(bare.length).toBeGreaterThan(150);
  expect(visible.length).toBeGreaterThan(30);
  const shell=faces([cast(shoe(c)),cast(sock(c))]);
  const raw= crossings(shell,bare),exposed=crossings(shell,visible);
  const scale=b.target.stature/1.74,reach=.037*scale,slack=.007*scale;
  const found:number[]=[];
  let bad=0;
  for(const [a,f,sign] of [[take(visible,140),shell,1],[take(shell,160),visible,-1]] as const){
    const count=overlap(a,rayIndex(f),reach,slack,sign===1?-1:1), near=nearestIndex(f);
    const real=count.findings.flatMap(w=>{
      if(!nearCrossing(exposed,w.at,.013*scale))return [];
      const h=near(w.at,w.normal,reach);
      return h&&h.signed*sign>slack&&nearCrossing(exposed,h.point,.013*scale)?[h.signed*sign]:[];
    });
    found.push(...real);
    if(real.length>Math.max(2,Math.round(.043*count.checked)))bad++;
  }
  const peak=Math.max(0,...found);
  if(peak>(frame ? .029 : .019)*scale)bad++;
  return {label,bare:bare.length,visible:visible.length,raw:raw.length,exposed:exposed.length,coherent:found.length,depthMm:mm(peak),bad};
}
function cuff(b:EquipmentBody,c:GalleryModel,original:GalleryMesh,frame:Frame){
  const cast=(m:GalleryMesh)=>frame?deform(m,b.model.rig,frame):m;
  const covers=c.meshes.filter(m=>m.part.startsWith(jeans+"/")).map(cast);
  if(!covers.length)throw Error("Missing worn jeans in cuff test");
  const before=cast(original),after=cast(sock(c)),scale=b.target.stature/1.74;
  const coverFaces=faces(covers),sockFaces=faces([after]),fixed=faces([cast(shoe(c))]);
  const sockCuts=crossings(coverFaces,sockFaces),shoeCuts=crossings(coverFaces,fixed);
  let bad=0;
  const rows=sides.map(side=>{
    const [ankle,knee]=frameOf(b,side,frame),ids=own(original,side);
    const points=ids.map(i=>pt(after,i));
    const prev=shaftSections(covers,ankle,knee,ids.map(i=>pt(before,i)));
    const post=shaftSections(covers,ankle,knee,points);
    const pair=post.flatMap((x,i)=>x&&prev[i]?[{b:get(prev,i)!.depth,a:x.depth}]:[]);
    const negA=Math.min(0,...pair.map(x=>x.a)),negB=Math.min(0,...pair.map(x=>x.b));
    if(!pair.length||negA<(frame?-.010:-.004)*scale||negA<negB-.002*scale)bad++;
    const actual=post.filter(w=>w&&w.depth<-.004*scale&&nearCrossing(sockCuts,w.original,.012*scale)).length;
    return {side,active:post.filter(Boolean).length,common:pair.length,beforeMm:mm(-negB),afterMm:mm(-negA),actual};
  });
  return {rows,bad,sockCuts:sockCuts.length,fixedLeatherCuts:shoeCuts.length};
}
/** Geometry at the same material color and same wearer. Texture is not
 * involved in any width, collar, or projected silhouette measurement. */
function sideProfile(mesh:GalleryMesh,planes:readonly number[]){
  const left=own(mesh,"left").map(i=>pt(mesh,i));
  const y=[Math.min(...left.map(v=>v[1])),Math.max(...left.map(v=>v[1]))] as const;
  const ordered=faces([mesh]).filter(t=>t.center[0]>0);
  return {bottom:y[0],top:y[1],slices:planes.map(level=>{
    const samples:Point[]=[];
    for(const t of ordered)for(const [a,b] of [[t.a,t.b],[t.b,t.c],[t.c,t.a]] as const){
      if(a[1]===b[1]||((a[1]-level)*(b[1]-level)>0))continue;
      const u=(level-a[1])/(b[1]-a[1]);
      samples.push([a[0]+u*(b[0]-a[0]),level,a[2]+u*(b[2]-a[2])]);
    }
    if(!samples.length)return null;
    return [Math.max(...samples.map(v=>v[0]))-Math.min(...samples.map(v=>v[0])),
      Math.min(...samples.map(v=>v[2])),Math.max(...samples.map(v=>v[2]))] as const;
  })};
}

for(const [i,form] of groups.entries())it("source signed shoe shell and sock on wearer "+i,async()=>{
  let stock="",first=0,last=0;
  const faults:string[]=[];
  for(const [ordinal,lod] of (["near","mid","far"] as const).entries()){
    const body=await buildEquipmentBody("human",{...form,african:.25,asian:.25,caucasian:.25,hair:"crop",maturity:0,lod});
    const rig=body.model.rig, scale=body.target.stature/1.74;
    expect(body.level).toBe(ordinal);
    const fits=(ids:readonly string[],dye?:number)=>composeOutfit(body,source,request(ids,dye));
    const naked=fits([id]),shortsOn=fits([shorts,id]),jeansOn=fits([jeans,id]);
    const bare=fits([jeans]);
    expect(bare.meshes.some(m=>m.part.startsWith(id+"/"))).toBe(false);
    // Equipping a shoe must not reshape a separate pair of trousers.
    expect(signature(draw(jeansOn,jeans,"garment.surface"))).toBe(signature(draw(bare,jeans,"garment.surface")));
    const base=sock(naked),hide=shoe(naked),stockSig=signature(hide)+signature(base);
    expect(hide.indices.length/3).toBe(2560);
    expect(base.indices.length/3).toBe(504);
    expect(hide.positions).toBe(base.positions);
    expect(hide.skin).toBe(base.skin);
    const plainSet=new Set(base.indices);
    expect(hide.indices.some(j=>plainSet.has(j))).toBe(false);
    if(ordinal===0)stock=stockSig;else expect(stockSig).toBe(stock);
    expect(signature(shoe(shortsOn))+signature(sock(shortsOn))).toBe(stockSig);
    expect(signature(shoe(jeansOn)),"source leather remains byte exact under pants").toBe(signature(hide));

    const wearing=jeansOn.meshes.filter(m=>m.part.startsWith(jeans+"/"));
    let noCover=0,changed=0;
    for(const side of sides){
      const ids=own(base,side),[ankle,knee]=frameOf(body,side,undefined);
      const plain=ids.map(j=>pt(base,j)),fitsSock=sock(jeansOn);
      const covered=shaftSections(wearing,ankle,knee,plain);
      for(const [q,j] of ids.entries()){
        const old=get(plain,q),now=pt(fitsSock,j),equal=old.every((x,d)=>x===get(now,d));
        if(!covered[q]){noCover++;expect(equal,"uncovered authored sock coordinates must not move").toBe(true);}
        else if(!equal)changed++;
      }
      expect(covered.filter(Boolean).length).toBeGreaterThan(0);
    }
    expect(noCover).toBeGreaterThan(0);
    console.log(JSON.stringify({figure:i,lod,mesh:{shellTris:hide.indices.length/3,sockTris:base.indices.length/3,vertices:hide.positions.length/3},
      noCover,changed,rawBodyTris:body.model.meshes.reduce((n,m)=>n+m.indices.length/3,0)}));

    if(i===1&&ordinal===0){
      const tinted=fits([id],0x806647);
      expect(signature(shoe(tinted))+signature(sock(tinted))).toBe(stockSig);
      expect(shoe(tinted).surfaceMap?.rgba).not.toEqual(hide.surfaceMap?.rgba);
      const peers=[shoes01,shoes03].map(s=>shoe(fits([s]),s));
      const all=[hide,...peers];
      const floors=all.map(m=>sideProfile(m,[]).bottom),high=Math.max(...floors);
      const planes=Array.from({length:17},(_,n)=>high+(n+1)*.004*scale);
      const [p,...rest]=all.map(m=>sideProfile(m,planes));
      if(!p)throw Error("Missing new sole");
      for(const [j,row] of rest.entries()){
        const old=get(peers,j);
        const deltas=p.slices.flatMap((v,k)=>{
          const o=row.slices[k];
          return v&&o?[Math.max(...v.map((x,z)=>Math.abs(x-get(o,z))))]:[];
        });
        expect(deltas.length).toBeGreaterThan(12);
        expect(Math.max(...deltas),"same dye, actual distinct shell silhouette").toBeGreaterThan(.006*scale);
        expect(signature(old)).not.toBe(signature(hide));
        console.log(JSON.stringify({figure:i,lod,profile:[id,j===0?shoes01:shoes03],sameDye:0x353336,
          common:deltas.length,maxSectionDeltaMm:mm(Math.max(...deltas)),newShellHeightMm:mm(p.top-p.bottom),
          existingShellHeightMm:mm(row.top-row.bottom)}));
      }
    }

    // Full motion on all Near figures, plus a mid athletic and far fuller
    // silhouette. Every LOD independently checks both actual bind cuffs.
    const frames:Array<readonly [string,Frame]>=[["bind",undefined]];
    if(ordinal===0||(ordinal===1&&i===2)||(ordinal===2&&i===5)){
      const walk=humanMotion.compile(rig,{version:1,duration:1,seed:82,tracks:[{kind:"gait",id:"walk",speed:.58,cadence:1.65}]});
      const seat=humanMotion.presets.find(p=>p.id==="seat");
      if(!seat)throw Error("Missing installed seated sequence");
      const sitting=humanMotion.compile(rig,seat.request).sample(3.2);
      const h=rig.joints.findIndex(j=>j.id==="hips");
      expect(get(rig.joints,h).at[1]-get(sitting.positions,h)[1]).toBeGreaterThan(.25);
      frames.push(["stride",posed(rig,walk.sample(.43))],["seated",posed(rig,sitting)]);
    }
    for(const [pose,frame] of frames){
      const proof=cuff(body,jeansOn,base,frame);
      const skin=[contact(body,naked,"bare",frame),contact(body,shortsOn,"shorts",frame)];
      if(proof.bad||skin.some(row=>row.bad))faults.push(lod+"/"+pose);
      console.log(JSON.stringify({figure:i,lod,pose,cuff:proof,skin}));
      first+=proof.rows.reduce((n,r)=>n+r.common,0);last+=proof.rows.reduce((n,r)=>n+r.actual,0);
    }
  }
  expect(first,"real physical cuff crossings are witnessed under each garment, not empty rays").toBeGreaterThan(100);
  console.log(JSON.stringify({figure:i,physicalCoveredSamples:first,corroboratedSamples:last}));
  expect(faults,"neutral authored shoes02 with existing cuffs and without pants").toEqual([]);
},22000);
