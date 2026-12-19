import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {expect,it} from "vitest";
import {composeOutfit} from "@scenurgy/asset-runtime";
import {buildEquipmentBody} from "@scenurgy/characters-pack/equipment";
import type {GalleryMesh,WearableProvider} from "@scenurgy/asset-sdk";
import wardrobe from "@scenurgy/wardrobe-pack/wearables";
import {parts} from "../../../tools/ara-wardrobe/geometry-check";
import {auditWaistJoin,uprightWaist} from "../../../tools/ara-wardrobe/join-audit";

const matrix:{base:Record<string,number|string>;figures:{id:string;height:number;fat:number;
  muscle:number;femininity:number}[]} = JSON.parse(readFileSync("tools/ara-wardrobe/review-matrix.json","utf8"));
const jeans="wardrobe.ara-male-casual01-jeans", boots="wardrobe.ara-shoes01";
const crop="wardrobe.ara-sport-crop",shorts="wardrobe.ara-casual02-shorts";
const bandsWithoutChest=["abdomen","pelvis","leftThigh","rightThigh"];
const bands=new Set([...bandsWithoutChest,"chest"]);
const prior=wardrobe.map(provider=>{
  if(provider.id!==crop)return provider;
  const {occlusionJoin:_,...original}=provider;
  return original;
});
const signature=(meshes:readonly GalleryMesh[])=>{
  const h=createHash("sha256");
  for(const m of meshes){
    h.update(JSON.stringify([m.part,m.material,m.surfaces,m.color])).update(m.positions).update(m.indices);
    if(m.normals)h.update(m.normals);
    if(m.skin)h.update(m.skin.indices).update(m.skin.weights);
    if(m.surfaceMap)h.update(m.surfaceMap.uv).update(m.surfaceMap.rgba);
  }
  return h.digest("hex");
};

it("limits open-waist recovery to an explicitly audited lower profile",()=>{
  const tag=wardrobe.find(p=>p.id===crop)?.occlusionJoin?.neighborTag;
  if(!tag)throw Error("No opening partner capability");
  expect(wardrobe.filter(p=>p.tags.includes(tag)).map(p=>p.id)).toEqual([jeans]);
  expect(wardrobe.find(p=>p.id===shorts)?.occlusionJoin?.neighborTag).toBeUndefined();
});

for(const {id,...values} of matrix.figures)it("distinguishes intentional exposure from missing shell: "+id,async()=>{
  for(const lod of ["near","mid","far"] as const){
    const body=await buildEquipmentBody("human",{...matrix.base,...values,lod});
    const at=body.anchors.hips?.at;
    if(!at)throw Error("Missing hip anchor");
    const make=(catalog:readonly WearableProvider[],ids:string[])=>composeOutfit(body,catalog,
      ids.map(provider=>({provider,values:{texture:"256"}}))).meshes;
    const look=[crop,jeans,boots];
    const before=make(prior,look),now=make(wardrobe,look);
    const cloth=(m:GalleryMesh)=>m.part.startsWith("wardrobe.");
    const skin=(meshes:readonly GalleryMesh[])=>parts(meshes.filter(m=>!cloth(m)),bands);
    const added=now.filter(m=>!cloth(m)&&!before.some(o=>o.positions===m.positions));
    expect(added.reduce((n,m)=>n+m.indices.length/3,0)).toBeLessThanOrEqual(4096);
    expect(added.every(m=>!m.surfaceMap||before.some(o=>o.surfaceMap?.rgba===m.surfaceMap?.rgba))).toBe(true);
    expect(signature(now.filter(cloth))).toEqual(signature(before.filter(cloth)));
    const data={top:now.filter(m=>m.part.startsWith(crop+"/")),
      lower:now.filter(m=>m.part.startsWith(jeans+"/")),bare:parts(body.model.meshes,bands)};
    const measure=(meshes:readonly GalleryMesh[])=>auditWaistJoin(
      {...data,exposed:skin(meshes)},uprightWaist(at),body.target.stature,"intentionally-open");
    const out=measure(now),control=lod==="near"?measure(before):undefined;
    const marked=out.samples.filter(s=>s.angle>=45&&s.angle<=67.5);
    if(id==="athlete"){
      const narrow=wardrobe.map(p=>p.id!==crop||!p.occlusionJoin?p:{...p,occlusionJoin:{
        ...p.occlusionJoin,verticalBand:[-.075,.145] as const,regions:bandsWithoutChest,
      }});
      const singleEdge=measure(make(narrow,look));
      const most=(s:typeof out)=>s.samples.slice().sort((a,b)=>b.unsupported-a.unsupported)[0];
      expect.soft(singleEdge.unsupported).toBeGreaterThan(.009);
      console.log("WITNESS",lod,JSON.stringify({shortBand:most(singleEdge),actual:most(out)}));
    }
    const health={id,lod,count:out.samples.length,arc:out.arcDegrees,prior:control?.unsupported,
      uncovered:out.unsupported,skinBand:out.geometricGap,marked:marked.map(s=>s.unsupported)};
    console.log("CROP",JSON.stringify(health));
    // A deliberate open span is real skin. A zero-sample test is not success.
    expect.soft(out.samples.length).toBe(48);
    expect.soft(out.geometricGap).toBeGreaterThan(.045*body.target.stature/1.74);
    expect.soft(out.arcDegrees).toBe(0);
    expect.soft(out.unsupported).toBeLessThan(.005*body.target.stature/1.74);
    if(!control)continue;
    expect.soft(out.geometricGap).toBe(control.geometricGap);
    if(id==="reference"||id==="sports"){
      expect.soft(control.unsupported).toBeGreaterThan(.010);
      expect.soft(marked).toHaveLength(4);
      expect.soft(marked.every(s=>s.unsupported===0)).toBe(true);
    }
    if(id==="reference")for(const ids of [[crop],[crop,shorts,boots],
      ["wardrobe.ara-male-casual01-shirt",shorts,"wardrobe.ara-shoes03"],
      ["wardrobe.ara-crew-tee",jeans,boots],["wardrobe.ara-long-sleeve",jeans,boots]]){
      expect(signature(make(wardrobe,ids))).toEqual(signature(make(prior,ids)));
    }
  }
},25000);
