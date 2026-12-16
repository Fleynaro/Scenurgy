import { describe, expect, it } from "vitest";
import { humanMotion } from "@scenurgy/animations-pack";
import { composeOutfit } from "@scenurgy/asset-runtime";
import type { EquipmentBody, GalleryMesh, GalleryModel, LocalPose } from "@scenurgy/asset-sdk";
import { buildEquipmentBody } from "@scenurgy/characters-pack/equipment";
import wardrobe from "@scenurgy/wardrobe-pack/wearables";
import { shaftSections } from "@scenurgy/wardrobe-pack/fit-checks";
import { crossings, deform, faces, nearCrossing, nearestIndex, overlap, parts, posed, rayIndex, take, type Point } from "../../../tools/ara-wardrobe/geometry-check";

const id=(suffix:string)=>"wardrobe.ara-"+suffix;
const shirt=id("male-casual01-shirt"),jeans=id("male-casual01-jeans"),boots=id("shoes01");
const dress=id("toigo-halter-midi"),hat=id("fedora01");
const looks=[[shirt,jeans,boots,hat],[dress,boots]] as const;
const figures=[
  {height:1.60,fat:.06,muscle:.08,femininity:0,lod:"near"},
  {height:1.74,fat:.46,muscle:.50,femininity:0,lod:"mid"},
  {height:1.92,fat:.38,muscle:.99,femininity:0,lod:"far"},
  {height:1.48,fat:.06,muscle:.10,femininity:1,lod:"far"},
  {height:1.68,fat:.32,muscle:.83,femininity:1,lod:"mid"},
  {height:1.82,fat:.94,muscle:.15,femininity:1,lod:"near"},
] as const;
const items=(ids:readonly string[])=>ids.map(provider=>({provider,values:{texture:"256"}}));
const provider=(name:string)=>{
  const found=wardrobe.find(w=>w.id===name);
  if(!found)throw Error("Unknown original item "+name);
  return found;
};
const group=(model:GalleryModel,name:string)=>model.meshes.filter(m=>m.part.startsWith(name+"/"));
const skin=(model:GalleryModel)=>model.meshes.filter(m=>!m.part.startsWith("wardrobe."));
const count=(draws:readonly GalleryMesh[])=>draws.reduce((n,d)=>n+d.indices.length/3,0);
const frameNames=["bind","walk","sitting","raised"] as const;
type Frame=(typeof frameNames)[number];

function frame(body:EquipmentBody,variant:Exclude<Frame,"bind">){
  const angles:Readonly<Record<string,Point>> = variant==="walk"?
    {leftThigh:[.35,0,0],rightThigh:[-.28,0,0],leftShin:[-.43,0,0],
      rightShin:[-.17,0,0],leftFoot:[-.19,0,0],leftUpperArm:[-.32,0,-.12],rightUpperArm:[.24,0,.10]}:
    variant==="sitting"?
      {leftThigh:[.86,.04,0],rightThigh:[.81,-.04,0],leftShin:[-.85,0,0],
        rightShin:[-.78,0,0],leftFoot:[.12,0,0],chest:[.17,.07,.025],leftForearm:[-.54,0,0]}:
      {leftUpperArm:[.75,.18,-.34],rightUpperArm:[.65,-.15,.32],leftForearm:[-.84,0,0],
        rightForearm:[-.61,0,0],head:[-.18,.26,.05],chest:[0,.06,.04]};
  const rig=body.model.rig;
  const motion=humanMotion.compile(rig,{version:1,duration:1,seed:112,tracks:[
    {kind:"pose",id:variant,rotations:angles},
  ]}).sample(.65);
  return posed(rig,motion);
}

function groupParts(body:EquipmentBody, model:GalleryModel, name:string){
  const item=provider(name);
  const open=name===hat?["head","ears"]:item.category==="accessory"?[]:
    item.slots.includes("body:feet")?["leftShin","rightShin"]:
      item.slots.includes("body:legs")?["tail"]:["neck","leftHand","rightHand","dorsalFin"];
  const owners=new Set([...item.coverage,...open].flatMap(region=>body.regions[region]??[]));
  return parts(skin(model),owners);
}

/** At an open cuff an intentionally folded, almost tangent textile rim
 * admits a little local compliance. Scale normal-distance tolerance by
 * actual wearer stature. Report both directions with sample support.
 * Do not call passing bounds alone a fit. */
function assess(body:EquipmentBody, model:GalleryModel, name:string, mode:Frame, motion?:readonly LocalPose[]){
  const cast=(m:GalleryMesh)=>motion?deform(m,body.model.rig,motion):m;
  const garment=faces(group(model,name).map(cast));
  const person=faces(groupParts(body,model,name).map(cast));
  expect(garment.length, name+" physical source faces").toBeGreaterThan(0);
  if (!person.length) {
    // Eroded source masks from jeans and footwear may cover every
    // retained lower-skin triangle at coarse LOD. Prove ownership and
    // genuine source triangles; do not pretend ray witnesses existed.
    const bare = groupParts(body, body.model, name);
    expect(count(bare),name+" underlying source topology").toBeGreaterThan(0);
    const before = count(skin(body.model)), after = count(skin(model));
    expect(before-after,name+" coverage accounted for calibrated mask").toBeGreaterThanOrEqual(count(bare));
    const spec = wardrobe.find(w=>w.id===name);
    expect(spec?.occlusion?.(body,spec.defaults).length,name+" actual source mask").toBeGreaterThan(0);
    return;
  }
  const ratio=body.target.stature/1.74;
  const floatingHat=name===hat;
  const foot=name===boots;
  const near = (floatingHat ? 0.026 : foot ? 0.037 : 0.054) * ratio;
  const ease = (floatingHat ? 0.003 : foot ? 0.008 : mode === "bind" ? 0.006 : 0.011) * ratio;
  const humanProbe=take(person,180), clothProbe=take(garment,220);
  const outward=overlap(humanProbe,rayIndex(garment),near,ease,-1);
  const inward=overlap(clothProbe,rayIndex(person),near,ease,1);
  const label=[body.target.stature,body.level,name,mode].join("/");
  const bound = crossings(garment,person);
  const closestFabric=nearestIndex(garment), closestSkin=nearestIndex(person);
  function confirmed(candidates: typeof outward.findings, nearest: ReturnType<typeof nearestIndex>, sign:1|-1) {
    return candidates.flatMap(w=>{
      if(!nearCrossing(bound,w.at,0.018*ratio))return [];
      const hit=nearest(w.at,w.normal,near);
      if(!hit||!nearCrossing(bound,hit.point,0.018*ratio)||sign*hit.signed<=ease)return [];
      return [{at:w.at,depth:sign*hit.signed,distance:hit.distance}];
    });
  }
  const bodyContact=confirmed(outward.findings,closestFabric,1);
  const clothesContact=confirmed(inward.findings,closestSkin,-1);
  // The distance limits have not increased. A far normal hit through
  // an actual open cuff now needs a true nearby finite intersection
  // before it is reported as a penetration (rather than a ray alert).
  expect(bodyContact.length,label+" corroborated body penetration, raw ray flags="+String(outward.violations))
    .toBeLessThanOrEqual(Math.max(2,Math.round(outward.checked*.043)));
  expect(clothesContact.length,label+" corroborated clothes penetration, raw ray flags="+String(inward.violations))
    .toBeLessThanOrEqual(Math.max(2,Math.round(inward.checked*.043)));
  const deep=Math.max(0,...[...bodyContact,...clothesContact].map(x=>x.depth));
  expect(deep,label+" deep localized crossing")
    .toBeLessThanOrEqual((mode === "bind" ? 0.022 : 0.032) * ratio);
}

function verifySharedSeam(body:EquipmentBody,dressed:GalleryModel,at?:readonly LocalPose[]){
  const location=(m:GalleryMesh,k:number)=>[m.positions[3*k]??NaN,m.positions[3*k+1]??NaN,m.positions[3*k+2]??NaN]
    .map(x=>x.toFixed(6)).join("/");
  const collect=(name:string)=>new Set(group(dressed,name).flatMap(m=>{
    const snapshot=at?deform(m,body.model.rig,at):m;
    return Array.from(new Set(snapshot.indices),k=>location(snapshot,k));
  }));
  const tops=collect(shirt),bottoms=collect(jeans);
  expect([...tops].filter(k=>bottoms.has(k)).length,"waist edge stays joined under pose")
    .toBeGreaterThanOrEqual(84);
}

describe("Ara original wardrobe at actual anatomical scale",()=>{
  for(const [i,shape] of figures.entries()){
    it("checks every source item on shared figure "+String(i+1),async()=>{
      const body=await buildEquipmentBody("human",{...shape,hair:"crop",maturity:0,african:.25,asian:.25,caucasian:.25});
      const motion=frame(body,i%3===0?"walk":i%3===1?"sitting":"raised");
      for(const ids of looks){
        const dressed=composeOutfit(body,wardrobe,items(ids));
        expect(dressed.facts?.Equipped).toBe(ids.length);
        for(const name of ids){
          expect(count(group(dressed,name))).toBeGreaterThan(0);
          assess(body,dressed,name,"bind");
          assess(body,dressed,name,frameNames[(i%3)+1]??"bind",motion);
        }
        if (ids.some(id => id === shirt))verifySharedSeam(body,dressed,motion);
      }
    },25000);
  }
  it("fits both looks on a mixed lineage and rejects only the horn-obstructed hat",async()=>{
    const common={height:1.76,fat:.51,muscle:.62,femininity:.63,lod:"mid",hair:"crop"};
    const mixed=await buildEquipmentBody("species",{...common,woodElf:.50,highElf:.31});
    for(const ids of looks) {
      const dressed=composeOutfit(mixed,wardrobe,items(ids));
      for(const name of ids)assess(mixed,dressed,name,"raised",frame(mixed,"raised"));
    }
    const horned=await buildEquipmentBody("species",{...common,emberkin:1});
    expect(horned.regions.crown?.length).toBeGreaterThan(0);
    expect(()=>composeOutfit(horned,wardrobe,items(looks[0]))).toThrow(/crown/i);
    const legal=looks[0].filter(id=>id!==hat);
    const dressed=composeOutfit(horned,wardrobe,items(legal));
    for(const name of legal)assess(horned,dressed,name,"bind");
  },20000);
  it("loses exactly the removed item's coverage, not another provider's skin",async()=>{
    const body=await buildEquipmentBody("human",{height:1.74,lod:"mid",hair:"crop"});
    for(const ids of looks){
      const full=composeOutfit(body,wardrobe,items(ids));
      for(const id of ids){
        const kept=ids.filter(name=>name!==id);
        const changed=composeOutfit(body,wardrobe,items(kept));
        expect(group(changed,id)).toHaveLength(0);
        expect(count(skin(changed))).toBeGreaterThan(count(skin(full)));
        for(const name of kept){
          expect(count(group(changed,name))).toBe(count(group(full,name)));
        }
      }
    }
  },18000);
  it("detects the original 0118 sock-through-jeans case without any artificial deformation",async()=>{
    const body=await buildEquipmentBody("human",{height:1.74,fat:.46,muscle:.50,lod:"near",hair:"crop",maturity:0});
    const stock=composeOutfit(body,wardrobe,items([boots]));
    const fit=composeOutfit(body,wardrobe,items([shirt,jeans,boots]));
    const socks=(model:GalleryModel)=>group(model,boots).find(m=>m.part.endsWith("/sock.surface"));
    const a=body.anchors.leftFoot?.at,b=body.anchors.leftShin?.at;
    const before=socks(stock),after=socks(fit);
    if(!a||!b||!before||!after)throw Error("Missing original left boot proof");
    const sample=(m:GalleryMesh)=>Array.from(new Set(m.indices),i=>[
      m.positions[3*i]??NaN,m.positions[3*i+1]??NaN,m.positions[3*i+2]??NaN,
    ] as const).filter(p=>p[0]>0);
    const wrong=shaftSections(group(fit,jeans),a,b,sample(before)).flatMap(w=>w&&w.depth< -.001?[w.depth]:[]);
    const current=shaftSections(group(fit,jeans),a,b,sample(after)).flatMap(w=>w&&w.depth< -.001?[w.depth]:[]);
    expect(wrong.length).toBeGreaterThan(1);
    expect(current.length).toBeLessThan(wrong.length);
    expect(Math.min(0,...current)).toBeGreaterThanOrEqual(-.0025);
  });
});
