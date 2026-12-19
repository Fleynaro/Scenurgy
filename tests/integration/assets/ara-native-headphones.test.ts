import { createHash } from "node:crypto";
import { expect,it } from "vitest";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { composeOutfit } from "@scenurgy/asset-runtime";
import { composePoses,type AssetRig,type GalleryMesh,type LocalPose } from "@scenurgy/asset-sdk";
import { buildEquipmentBody } from "@scenurgy/characters-pack/equipment";
import wardrobe from "@scenurgy/wardrobe-pack/wearables";
import { RigPlayer,type PreviewPose } from "../../../apps/client/gallery/rendering/rig";
import { crossings,deform,faces,nearestIndex,parts,take,type Point } from "../../../tools/ara-wardrobe/geometry-check";
import matrix from "../../../tools/ara-wardrobe/review-matrix.json";
import { fitHeadphones,headphoneDraw,headphoneComponents } from "../../../asset-packs/wardrobe/imported/headphones/fit";
import { headphoneDefaults,headphoneId } from "../../../asset-packs/wardrobe/imported/headphones";
import receipt from "../../../asset-packs/wardrobe/imported/headphones/generated/source.json";
import rawStock from "../../../asset-packs/wardrobe/imported/headphones/generated/headphones";

function frames(rig:AssetRig){
  const e=new NullEngine(),s=new Scene(e);
  s.useRightHandedSystem=true;
  const rigPlayer=new RigPlayer(s,rig,[],()=>{});
  const tests:readonly [string,Partial<PreviewPose>][]=[
    ["bind",{clip:null,phase:0}],
    ["walk12",{clip:"walk",phase:.12}],
    ["walk24",{clip:"walk",phase:.24}],
    ["walk50",{clip:"walk",phase:.50}],
    ["walk66",{clip:"walk",phase:.66}],
    ["wave-turn",{clip:"wave",phase:.35,look:{joint:"head",yaw:.35,pitch:-.13}}],
  ];
  try {
    const skeleton=s.skeletons[0];
    if(!skeleton||skeleton.bones.length!==rig.joints.length)throw Error("Wrong native Models bone palette");
    return tests.map(([name,pose])=>{
      rigPlayer.set({...pose,playing:false,look:pose.look??null});
      expect(rigPlayer.pose.clip).toBe(pose.clip);expect(rigPlayer.pose.phase).toBe(pose.phase);
      const frame:LocalPose[]=[];
      for(const [i,b] of skeleton.bones.entries()){
        const j=rig.joints[i];
        if(!j||j.id!==b.name)throw Error("Unmatched native source bone");
        const t=b.getPosition(),q=b.getRotationQuaternion();
        const local={position:[t.x,t.y,t.z],rotation:[q.x,q.y,q.z,q.w]} as const;
        const parent=frame[j.parent];
        frame.push(parent?composePoses(parent,local):local);
      }
      return {name,frame};
    });
  }finally{rigPlayer.dispose();s.dispose();e.dispose();}
}
const get=(b:string)=>Uint8Array.from(atob(b),v=>v.charCodeAt(0)).buffer;
function signedSeam(draw:GalleryMesh){
  const group=rawStock.parts.find(g=>g.id==="pads");
  const c=group?.parts.find(p=>p.id===draw.part);
  if(!group||!c||!draw.surfaceMap)throw Error("Original seal is not indexed or UV-labelled");
  const P=new Float32Array(get(group.streams.positions)),quads=new Uint16Array(get(group.streams.quads));
  const faceUv=new Uint16Array(get(group.streams.cornerUV)),sourceUv=new Float32Array(get(group.streams.uv));
  const expectedUv=new Float32Array(draw.indices.length*2),seenUv=new Float32Array(expectedUv.length);
  const vertices=new Map<string,number>(),edges=new Map<string,{count:number;sign:number}>();
  const retainedRaw=new Set<number>();
  let k=0;
  const bounds=(q:readonly number[])=>[Math.min(...q),Math.max(...q)];
  const key=(i:number)=>[draw.positions[i*3],draw.positions[i*3+1],draw.positions[i*3+2]].join("/");
  const xyz=(p:number)=>[P[3*p]??NaN,P[3*p+1]??NaN,P[3*p+2]??NaN];
  const mount=draw.indices[0]??-1,translation=xyz(c.first).map((v,a)=>(draw.positions[mount*3+a]??NaN)-v);
  for(let q=c.start;q<c.start+c.quads-c.sides;q++)for(const t of [[0,1,2],[0,2,3]] as const){
    const ids:number[]=[];
    for(const [local,i] of t.entries()){
      const corner=4*q+i,raw=quads[corner]??-1;
      const seam=raw>=c.first+24*c.sides&&raw<c.first+25*c.sides?raw+c.sides:raw;
      const rendered=draw.indices[k]??-1;
      ids[local]=rendered;
      retainedRaw.add(seam);
      const source=xyz(seam);
      for(let a=0;a<3;a++)expect(draw.positions[rendered*3+a]).toBeCloseTo((source[a]??NaN)+(translation[a]??NaN),6);
      const uv=faceUv[corner]??-1;
      expectedUv.set(sourceUv.subarray(uv*2,uv*2+2),k*2);
      seenUv.set(draw.surfaceMap.uv.subarray(rendered*2,rendered*2+2),k*2);
      k++;
    }
    for (const [i,j] of [[0,1],[1,2],[2,0]] as const){
      const a=key(ids[i]??-1),b=key(ids[j]??-1);
      vertices.set(a,ids[i]??-1);vertices.set(b,ids[j]??-1);
      const dir=a<b?1:-1,keyEdge=a<b?a+"~"+b:b+"~"+a;
      const edge=edges.get(keyEdge)??{count:0,sign:0};
      edge.count++;edge.sign+=dir;edges.set(keyEdge,edge);
    }
  }
  expect(k).toBe(480*3);
  expect(k).toBe(draw.indices.length);
  expect(Buffer.from(seenUv.buffer).equals(Buffer.from(expectedUv.buffer))).toBe(true);
  expect([...edges.values()].every(e=>e.count===2&&e.sign===0)).toBe(true);
  expect(vertices.size).toBe(240);
  expect(edges.size).toBe(720);
  // Compare the same raw Float32 coordinate space bit-exactly: adding a
  // wearer translation before taking an extent introduces an unrelated ULP.
  // The real draw coordinates are separately verified per corner above.
  for(let a=0;a<3;a++){
    const before=bounds(Array.from({length:c.vertices},(_,i)=>P[3*(c.first+i)+a]??NaN));
    const after=bounds([...retainedRaw].map(i=>P[3*i+a]??NaN));
    expect(after).toEqual(before);
  }
}
function digest(mesh:readonly GalleryMesh[]){
  const h=createHash("sha256");
  for(const m of mesh){
    h.update(m.part);
    for(const x of [m.positions,m.indices,m.normals,m.surfaceMap?.uv,m.skin?.indices,m.skin?.weights])
      if(x)h.update(new Uint8Array(x.buffer,x.byteOffset,x.byteLength));
  }
  return h.digest("hex");
}
const headParts=new Set(["face","nose","ear.left","ear.right","upperLip","lowerLip"]);
const radius:Point[]=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
const lmm=(n:number)=>Number.isFinite(n)?+((n*1000).toFixed(3)):String(n);
type Surface=ReturnType<typeof faces>;
function gap(from:Surface,to:Surface){
  const near=nearestIndex(to);
  let n=Infinity;
  for(const f of take(from,170))for(const point of [f.a,f.b,f.c,f.center])
    for(const dir of radius)n=Math.min(n,near(point,dir,.12)?.distance??Infinity);
  return n;
}

it("keeps exact original dual-material labelled headphone topology",()=>{
  expect(receipt.id).toBe("headphones");
  expect(receipt.pin).toBe("dffcad4e301f887a38b9631360f476deb87a7da3");
  expect(receipt.sourceSha256).toBe("321a855a8624ddbe192c4e5f8de30af913ffc2c84b3495c21d2cbe0c4e09da99");
  expect(receipt.geometryUnchangedByDye).toBe(true);
  expect(receipt.images||receipt.masks||receipt.skin).toBe(false);
  expect(headphoneComponents.map(c=>c.id)).toEqual(["cup.left","cup.right","arch","seal.left","seal.right","crown.pad"]);
  expect(headphoneComponents.reduce((n,c)=>n+c.stockCount,0)).toBe(receipt.groups.reduce((n,c)=>n+c.drawable,0));
  expect(headphoneComponents.map(c=>[c.id,c.seamDiscard])).toEqual([
    ["cup.left",0],["cup.right",0],["arch",0],["seal.left",20],["seal.right",20],["crown.pad",0],
  ]);
  expect(wardrobe.filter(p=>p.id===headphoneId)).toHaveLength(1);
});
it("fits paired cups, arch and untouched tested hair in six native Walk and Wave figures",async()=>{
  const styles=["buzz","buzz","buzz","buzz","bald","bald"];
  let oldDepth=0;
  const failures:string[]=[];
  for(const [i,figure] of matrix.figures.entries()){
    const {id,...shape}=figure;
    const hair=styles[i];
    if(!hair)throw Error("Missing a tested haircut");
    try {
      const hairLength=[.25,.5,.78,.46,.5,.5][i]??.5;
      const b=await buildEquipmentBody("human",{...matrix.base,...shape,hair,hairLength,lod:"near"});
      const base=fitHeadphones(b,false),skinOnly=fitHeadphones(b,true,false),result=fitHeadphones(b);
      // Both rigid cups and their seals are bit-exact before and after
      // adding hair-aware travel. The only editable span is arch/crown.
      for(const g of [0,1] as const){
        const before=skinOnly.p[g],after=result.p[g],rigidFloats=(g?520:392)*3;
        if(!before||!after)throw Error("Missing native source portion");
        expect(Buffer.from(before.subarray(0,rigidFloats).slice().buffer).equals(
          Buffer.from(after.subarray(0,rigidFloats).slice().buffer))).toBe(true);
      }
      if(hair==="buzz"){
        const z=result.buzz;
        if(!z)throw Error("Buzz signed measurement not produced");
        expect(z.lift).toBeGreaterThan(0);expect(z.lift).toBeLessThanOrEqual(.010);
        expect(z.cushion.gap).toBeGreaterThanOrEqual(0);expect(z.cushion.gap).toBeLessThanOrEqual(.003);
        expect(z.arch.gap).toBeGreaterThanOrEqual(0);
      }else expect(result.buzz).toBeUndefined();
      console.log(JSON.stringify({id,hair,hairLength,buzz:result.buzz&&{
        lift:lmm(result.buzz.lift),crown:lmm(result.buzz.cushion.gap),arch:lmm(result.buzz.arch.gap),
        witnesses:result.buzz.cushion.witnesses}}));
      oldDepth=Math.max(oldDepth,-base.crown.gap,-base.arch.gap,...base.sideRows.flatMap(r=>[-r.stockPad.gap,-r.stockCup.gap]));
      // Capture physically matched control/candidate before an unrelated
      // materials or installation failure could swallow the evidence.
      console.log(JSON.stringify({id,hair,rawControl:base.sideRows.map(s=>[s.side,lmm(s.stockCup.gap),lmm(s.stockPad.gap)]),
        signedCandidate:result.sideRows.map(s=>[s.side,lmm(s.cup.gap),lmm(s.pad.gap)]),rawCrown:lmm(base.crown.gap),
        fittedCrown:lmm(result.crown.gap),fittedArch:lmm(result.arch.gap),lift:lmm(result.lift)}));
      const old=headphoneDraw(b,headphoneDefaults,false).meshes;
      const next=headphoneDraw(b,headphoneDefaults).meshes;
      for(const [j,m] of next.entries()){
        const original=old[j];
        if(!original||m.indices.length!==original.indices.length||!m.surfaceMap||!original.surfaceMap)
          throw Error("Authored triangle or UV chart changed");
        for(let k=0;k<m.indices.length;k++){
          const a=m.indices[k]??-1,z=original.indices[k]??-1;
          expect(m.surfaceMap.uv[2*a]).toBe(original.surfaceMap.uv[2*z]);
          expect(m.surfaceMap.uv[2*a+1]).toBe(original.surfaceMap.uv[2*z+1]);
        }
        if(m.part.startsWith("cup.")||m.part.startsWith("seal.")){
          for(let k=0;k<3;k++){
            const x=m.positions.filter((_,i)=>i%3===k),y=original.positions.filter((_,i)=>i%3===k);
            expect(Math.max(...x)-Math.min(...x)).toBeCloseTo(Math.max(...y)-Math.min(...y),6);
          }
        }
        if(m.part.startsWith("seal."))signedSeam(m);
        const indexed=faces([m]);
        if(crossings(indexed,indexed).length)failures.push(id+" "+m.part+" has actual self crossing");
      }
      const dye=headphoneDraw(b,{...headphoneDefaults,shellTint:0xf1edec,padTint:0x35373d}).meshes;
      const installed=composeOutfit(b,wardrobe,[{provider:headphoneId}]);
      expect(digest(installed.meshes.filter(m=>!m.part.startsWith(headphoneId+"/")))).toBe(digest(b.model.meshes));
      expect(digest(dye)).toBe(digest(next));
      expect(dye[0]?.color).not.toEqual(next[0]?.color);
      expect(installed.facts?.Equipped).toBe(1);
      const fitted=installed.meshes.filter(m=>m.part.startsWith(headphoneId+"/"));
      expect(fitted.map(m=>m.indices.length/3)).toEqual(headphoneComponents.map(c=>c.drawable));
      expect(fitted.map(m=>Array.from(m.skin?.weights??[]).every((w,i)=>w===(i%4===0?1:0)))).toEqual(Array.from({length:6},()=>true));
      const testedMinor=.0015;
      for(const row of result.sideRows){
        oldDepth=Math.max(oldDepth,-row.stockPad.gap,-row.stockCup.gap);
        if(row.pad.gap< -testedMinor||row.pad.gap>.005||row.cup.gap< -testedMinor)
          failures.push(id+" "+row.side+" signed nose-free ear seat "+JSON.stringify({pad:lmm(row.pad.gap),cup:lmm(row.cup.gap)}));
      }
      oldDepth=Math.max(oldDepth,-base.crown.gap,-base.arch.gap);
      const head=parts(b.model.meshes,headParts);
      const hairParts=parts(b.model.meshes,new Set(b.regions.hair??[]));
      if(!head.length||(hair==="buzz")!==!!hairParts.length)throw Error("Witnesses lack the explicitly selected drawn hair/body");
      if(id==="reference"){
        const crop=await buildEquipmentBody("human",{...matrix.base,...shape,hair:"crop",lod:"near"});
        expect(()=>composeOutfit(crop,wardrobe,[{provider:headphoneId}])).toThrow(/only Buzz or Bald/);
      }
      console.log(JSON.stringify({id,hair,
        stock:base.sideRows.map(s=>[s.side,lmm(s.stockCup.gap),lmm(s.stockPad.gap)]),
        fitted:result.sideRows.map(s=>[s.side,lmm(s.cup.gap),lmm(s.pad.gap)]),
        stockCrown:lmm(base.crown.gap),crown:lmm(result.crown.gap),arch:lmm(result.arch.gap),lift:lmm(result.lift),
        stockHits:crossings(faces(old),faces(head)).length}));
      // The skin is a non-penetration constraint on every wearer. Only
      // Bald rests directly on it; Buzz rests on actual rendered hair.
      if(result.crown.gap< -testedMinor||result.arch.gap< -testedMinor)
        failures.push(id+" signed scalp penetration");
      if(hair==="bald"&&result.crown.gap>.006)
        failures.push(id+" signed bare crown support");
      if(hair==="buzz"){
        const pad=result.buzz?.cushion;
        if(!pad?.witnesses||pad.gap<0||pad.gap>.003)
          failures.push(id+" signed native Buzz crown pad support");
      }
      for(const f of frames(b.model.rig)){
        const posed=(m:GalleryMesh)=>deform(m,b.model.rig,f.frame);
        const headF=faces(head.map(posed)),hairF=faces(hairParts.map(posed)),draw=faces(fitted.map(posed));
        const headHits=crossings(draw,headF).length,hairHits=crossings(draw,hairF).length;
        if(headHits||hairHits)failures.push(id+" "+hair+" "+f.name+" exact crossings "+headHits+"/"+hairHits);
        if(f.name==="bind"){
          const one=(s:string)=>faces(fitted.filter(m=>m.part.endsWith("/"+s)).map(posed));
          const earContacts=(["left","right"] as const).map(side=>{
            const shell=one("cup."+side),pad=one("seal."+side),arch=one("arch");
            return [gap(pad,headF),Math.min(gap(shell,pad),gap(pad,shell)),Math.min(gap(shell,arch),gap(arch,shell))];
          });
          // Independent finite ray witnesses use the actual installed
          // cushion draw, not the computed arch-height scalar.
          const installedCrown=one("crown.pad");
          const support=gap(installedCrown,hair==="buzz"?hairF:headF);
          if(support>(hair==="buzz"?.003:.006))
            failures.push(id+" installed crown pad floats above "+hair+" support");
          console.log(JSON.stringify({id,earContacts:earContacts.map(row=>row.map(lmm)),
            installedCrownSupportMm:lmm(support),supportSurface:hair==="buzz"?"visible-buzz-hair":"bare-scalp",
            crownToArch:lmm(gap(installedCrown,one("arch"))),headHits,hairHits}));
          if(earContacts.some(([skin,seal,arch])=>skin===undefined||seal===undefined||arch===undefined||skin>.006||seal>.002||arch>.003))
            failures.push(id+" a photographed seat or seam floats");
        }
      }
    }catch(error){failures.push(id+" "+String(error));}
  }
  console.log(JSON.stringify({stockWorstMm:lmm(oldDepth),failures}));
  expect(failures).toEqual([]);
},30000);
