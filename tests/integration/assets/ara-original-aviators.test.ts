import { createHash } from "node:crypto";
import { expect,it } from "vitest";
import { humanMotion } from "@scenurgy/animations-pack";
import { composeOutfit } from "@scenurgy/asset-runtime";
import type { EquipmentBody,GalleryMesh,GalleryModel } from "@scenurgy/asset-sdk";
import { buildEquipmentBody } from "@scenurgy/characters-pack/equipment";
import { araBinding } from "@scenurgy/characters-pack/ara-binding";
import wardrobe from "@scenurgy/wardrobe-pack/wearables";
import {crossings,faces,nearestIndex,parts,deform,posed,type Point} from "../../../tools/ara-wardrobe/geometry-check";

const id="wardrobe.ara-aviators";
const examples=[
  {height:1.60,fat:.06,muscle:.08,femininity:0,eyeSpacing:.43,earSize:.54,noseWidth:.53,lod:"near"},
  {height:1.74,fat:.46,muscle:.50,femininity:0,eyeSpacing:.50,earSize:.50,noseWidth:.50,lod:"mid"},
  {height:1.92,fat:.38,muscle:.99,femininity:0,eyeSpacing:.57,earSize:.56,noseWidth:.59,lod:"far"},
  {height:1.48,fat:.06,muscle:.10,femininity:1,eyeSpacing:.46,earSize:.46,noseWidth:.45,lod:"far"},
  {height:1.68,fat:.32,muscle:.83,femininity:1,eyeSpacing:.55,earSize:.52,noseWidth:.56,lod:"mid"},
  {height:1.82,fat:.94,muscle:.15,femininity:1,eyeSpacing:.52,earSize:.53,noseWidth:.51,lod:"near"},
] as const;
const meshes=(m:GalleryModel)=>m.meshes.filter(g=>g.part.startsWith(id+"/"));
const body=(shape:typeof examples[number])=>buildEquipmentBody("human",{
  ...shape,hair:"crop",maturity:0,african:.25,asian:.25,caucasian:.25,
});
const withItem=(b:EquipmentBody)=>composeOutfit(b,wardrobe,[{provider:id}]);
function local(m:GalleryMesh,i:number):Point{
  const p=m.positions;return [p[3*i]??NaN,p[3*i+1]??NaN,p[3*i+2]??NaN];
}
const distance=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
function center(m:GalleryMesh,ids:readonly number[]):Point{
  const points=ids.map(i=>local(m,i)),n=points.length;
  expect(n).toBeGreaterThan(0);
  return [0,1,2].map(d=>points.reduce((sum,p)=>sum+(p[d]??NaN)/n,0)) as unknown as Point;
}
function geometry(meshes:readonly GalleryMesh[]){
  const hash=createHash("sha256");
  for(const g of meshes)for(const x of [g.positions,g.normals,g.indices,g.skin?.indices,g.skin?.weights,g.surfaceMap?.uv]){
    if(x)hash.update(new Uint8Array(x.buffer,x.byteOffset,x.byteLength));
  }
  return hash.digest("hex");
}
function checkFit(b:EquipmentBody,result:GalleryModel){
  const [frame,lens]=meshes(result);
  if(!frame||!lens)throw Error("Expected both exact original glasses materials");
  const h=b.target.stature/1.74;
  expect(result.facts?.Equipped).toBe(1);
  expect(frame.indices.length/3).toBe(1368);
  expect(lens.indices.length/3).toBe(672);
  const head=b.model.rig.joints.findIndex(j=>j.id==="head");
  expect(head).toBeGreaterThanOrEqual(0);
  for(const m of [frame,lens]){
    const weights=m.skin?.weights;
    expect(weights?.every((v,i)=>v===(i%4?0:1))).toBe(true);
    expect(m.skin?.indices.every((v,i)=>v===(i%4?0:head))).toBe(true);
    expect(m.surfaceMap?.uv.length).toBe(m.positions.length/3*2);
  }

  const actual=araBinding(b);
  for(const [side,lensOffset,armOffset,padOffset] of [["left",0,686,784],["right",245,714,824]] as const){
    const eye=b.anchors[side+"Eye"]?.at,ear=b.anchors[side+"Ear"]?.at;
    if(!eye||!ear)throw Error("Expected measured human ear and eye");
    const optical=center(lens,Array.from({length:245},(_,i)=>lensOffset+i));
    expect(Math.abs(optical[0]-eye[0]),side+" lens horizontal coverage").toBeLessThan(.023*h);
    expect(Math.abs(optical[1]-eye[1]),side+" lens vertical coverage").toBeLessThan(.021*h);
    expect(optical[2]-eye[2],side+" lens must sit in front of pupil").toBeGreaterThan(.015*h);
    const group=Array.from({length:28},(_,i)=>armOffset+i);
    const row=[...new Set(group.map(i=>frame.surfaceMap?.uv[i*2+1]))].sort((a,b)=>(b??-Infinity)-(a??-Infinity))[2];
    const above=center(frame,group.filter(i=>frame.surfaceMap?.uv[i*2+1]===row));
    const earSurface=[...new Set(actual.triangles("ear."+side))].map(v=>actual.point(v));
    expect(Math.min(...earSurface.map(p=>distance(p,above))),side+" frame must rest at actual pinna").toBeLessThan(.022*h);
    expect(distance(ear,above),side+" temple supported, not floating").toBeLessThan(.042*h);
    const pad=center(frame,Array.from({length:40},(_,i)=>padOffset+i));
    const facial=[...new Set([...actual.triangles("face"),...actual.triangles("nose")])].map(i=>actual.point(i))
      .filter(v=>Math.abs(pad[0]-v[0])<.013*h&&Math.abs(pad[1]-v[1])<.011*h);
    expect(Math.min(...facial.map(p=>distance(p,pad))),side+" original nose pad near physical skin").toBeLessThan(.015*h);
  }
}

for(const shape of examples)it("fits exact Aviators at "+shape.height+"m on native Ara",async()=>{
  const wearer=await body(shape);
  const equipped=withItem(wearer);
  checkFit(wearer,equipped);
  expect(geometry(equipped.meshes.filter(m=>!m.part.startsWith(id+"/")))).toBe(geometry(wearer.model.meshes));
},16000);

it("adapts to a blended fictional head and moves rigidly with its actual head during motion",async()=>{
  const wearer=await buildEquipmentBody("species",{...examples[1],woodElf:.22,highElf:.18});
  const equipped=withItem(wearer);
  checkFit(wearer,equipped);
  const rig=wearer.model.rig;
  const motion=humanMotion.compile(rig,{version:1,seed:89,duration:1,tracks:[
    {kind:"pose",id:"original-aviators-head-turn",rotations:{head:[.20,.29,-.11],neck:[-.05,.09,.07]}},
  ]});
  const [frame]=meshes(equipped);
  if(!frame)throw Error("Missing tracked glasses frame");
  const pose=posed(rig,motion.sample(.61));
  const fitted=deform(frame,rig,pose);
  expect(distance(local(fitted,1),local(frame,1))).toBeGreaterThan(.008);
  for(const [a,b] of [[0,343],[40,698],[20,762],[0,863]] as const)
    expect(distance(local(fitted,a),local(fitted,b))).toBeCloseTo(distance(local(frame,a),local(frame,b)),5);
},18000);

it("changes original frame and lens finishes without changing any visible source positions, normals, UVs or indices",async()=>{
  const use=await body(examples[1]);
  const base=withItem(use), altered=composeOutfit(use,wardrobe,[{
    provider:id,values:{frameTint:0x3c4041,lensTint:0x18362c,lensOpacity:62,frameRoughness:37},
  }]);
  expect(geometry(meshes(base))).toBe(geometry(meshes(altered)));
  expect(meshes(altered)[0]?.color).not.toEqual(meshes(base)[0]?.color);
  expect(meshes(altered)[1]?.opacity).toBe(.62);
  const remove=composeOutfit(use,wardrobe,[]);
  expect(meshes(remove)).toHaveLength(0);
  expect(geometry(remove.meshes)).toBe(geometry(use.model.meshes));
},15000);

/** A valid optical registration can still have a floating pad or an arm
 * intersecting a pinna. Inspect the actual finite triangles, not AABBs,
 * separately for each original component and each side. */
function contact(b:EquipmentBody) {
  const [frame,lens]=meshes(withItem(b));
  if(!frame||!lens)throw Error("Expected original physical eyewear");
  const surface=(ids:string[])=>faces(parts(b.model.meshes,new Set(ids)));
  const skin=surface(["nose","face"]);
  const ear=(side:string)=>surface(["ear."+side]);
  const section=(first:number,end:number)=>faces([{...frame,indices:frame.indices.subarray(first,end)}]);
  const bridge=section(3672,3744),bar=section(3744,3816);
  const glasses=faces([lens]);
  expect(skin.length).toBeGreaterThan(0);
  expect(glasses.length).toBe(672);
  expect(crossings(glasses,skin)).toHaveLength(0);
  const locate=(target:ReturnType<typeof faces>)=>{
    const find=nearestIndex(target);
    return (input:ReturnType<typeof faces>)=>{
      let gap=.05;
      for(const f of input)for(const p of [f.a,f.b,f.c,f.center]){
        // nearestIndex filters dissimilar normals; cover both sides with
        // three orthogonal axis pairs so the closest face cannot be lost.
        for(const n of [[1,0,0],[0,1,0],[0,0,1],[-1,0,0],[0,-1,0],[0,0,-1]] as const){
          const hit=find(p,n,gap);
          if(hit)gap=hit.distance;
        }
      }
      return gap;
    };
  };
  const againstNose=locate(skin);
  for(const [side,offset,arm0,pad0] of [["left",0,3456,3816],["right",1728,3564,3960]] as const){
    const pinna=ear(side),rim=section(offset,offset+1728),arm=section(arm0,arm0+108);
    const pad=section(pad0,pad0+144);
    expect(pinna.length).toBeGreaterThan(0);
    expect(crossings([...arm,...pad,...rim,...bar,...bridge],skin),side+" skin overlap").toHaveLength(0);
    expect(crossings(arm,pinna),side+" ear overlap").toHaveLength(0);
    expect(againstNose(pad),side+" nose contact").toBeLessThan(.0008);
    // The temples must have a close rest independent of the bridge, with
    // the actual rear tube tucking behind the helix and not into the head.
    const tip=section(arm0+72,arm0+108);
    expect(tip.length).toBe(12);
    expect(crossings(tip,[...skin,...pinna])).toHaveLength(0);
    expect(Math.min(locate(pinna)(arm),locate(arm)(pinna)),side+" ear contact").toBeLessThan(.002);
    // Measure the very last (most posterior) ring separately. A long
    // arm can be adequately supported in the middle but still have an
    // unsupported tip visible next to the head when it rotates.
    const last=tip.flatMap(t=>[t.a,t.b,t.c]);
    const rear=Math.min(...last.map(v=>v[2]));
    const terminal=last.filter(v=>v[2]<=rear+.0021);
    const near=nearestIndex([...skin,...pinna]);
    const outward:Point=side==="left"?[1,0,0]:[-1,0,0];
    const terminalDistance=Math.min(...terminal.map(p=>near(p,outward,.01)?.distance??Infinity));
    expect(terminalDistance,side+" tip contact at rear of ear").toBeLessThan(.0035);
    const seam=locate(rim);
    for(const [part,name] of [[arm,"hinge"],[bridge,"bridge"],[bar,"bar"],[pad,"pad"]] as const){
      expect(crossings(part,rim).length>0||seam(part)<.00015,side+" "+name+" disconnected").toBe(true);
    }
  }
}
for(const shape of examples)it("checks optical contacts on original Near triangles at "+shape.height+"m",async()=>{
  const wearer=await buildEquipmentBody("human",{...shape,lod:"near",hair:"crop",maturity:0,african:.25,asian:.25,caucasian:.25});
  contact(wearer);
},10000);
