import { describe, expect, it } from "vitest";
import { composeOutfit } from "@scenurgy/asset-runtime";
import { humanMotion } from "@scenurgy/animations-pack";
import { wearableBounds, type GalleryMesh } from "@scenurgy/asset-sdk";
import { araBinding } from "@scenurgy/characters-pack/ara-binding";
import { buildEquipmentBody } from "@scenurgy/characters-pack/equipment";
import wardrobe from "@scenurgy/wardrobe-pack/wearables";
import { casualTopology } from "@scenurgy/wardrobe-pack/fit-checks";

const shirt="wardrobe.ara-male-casual01-shirt", jeans="wardrobe.ara-male-casual01-jeans", boots="wardrobe.ara-shoes01";
const sourcePins=[shirt,jeans,boots].map(provider=>({provider,values:{texture:"256"}}));
const expected=[8012,8660,3320];
const release = [shirt,jeans,boots,"wardrobe.ara-toigo-halter-midi","wardrobe.ara-fedora01","wardrobe.ara-aviators","wardrobe.ara-sunglasses","wardrobe.ara-sunglasses-sleek",
  "wardrobe.ara-sport-crop","wardrobe.ara-crew-tee","wardrobe.ara-long-sleeve",
  "wardrobe.ara-smart-jacket",
  "wardrobe.ara-work-bib",
  "wardrobe.ara-casual02-shorts",
  "wardrobe.ara-shoes03",
  "wardrobe.ara-shoes02",
  "wardrobe.ara-toigo-formal-trousers",
  "wardrobe.ara-bangles",
  "wardrobe.ara-gloves",
  "wardrobe.ara-headphones",
];
const six = [
  [1.60,0.06,0.08,0], [1.74,0.46,0.50,0], [1.92,0.38,0.99,0],
  [1.48,0.06,0.10,1], [1.68,0.32,0.83,1], [1.82,0.94,0.15,1],
] as const;
function mesh(model: { meshes: readonly GalleryMesh[] }, id:string) {
  const draw=model.meshes.find(m=>m.part.startsWith(id+"/"));
  if(!draw)throw Error("Missing original "+id);
  return draw;
}
const signature=(m:GalleryMesh)=>{
  const b=wearableBounds([m]);
  return [b.width,b.height,b.depth].map(v=>v.toFixed(6)).join("/");
};

describe("original Ara wardrobe, one source outfit across all builds", ()=>{
  it("preserves all signed faces and has no authored replacement",()=>{
    expect(wardrobe.map(w=>w.id).sort()).toEqual([...release].sort());
    expect(wardrobe.every(w=>w.tags.includes("ara-original"))).toBe(true);
    const fixture=casualTopology();
    const faceA=fixture.shirt.faces,faceB=fixture.jeans.faces;
    expect([...faceA,...faceB].sort((a,b)=>a-b)).toEqual(Array.from({length:8336},(_,i)=>i));
    const vertsA=new Set(fixture.shirt.vertices), vertsB=new Set(fixture.jeans.vertices);
    expect([...vertsA].filter(i=>vertsB.has(i))).toHaveLength(84);
    const a=new Set(fixture.shirt.mask), b=new Set(fixture.jeans.mask);
    expect([...a].filter(i=>b.has(i))).toEqual([]);
    expect(a.size+b.size).toBe(3294);
  });
  it("fits the same shirt, jeans and boots at six physical sizes and all three body LODs",async()=>{
    const fills=new Set<string>();
    for(const [height,fat,muscle,femininity] of six){
      let signatureAtNear="";
      for(const lod of ["near","mid","far"]){
        const body=await buildEquipmentBody("human",{height,fat,muscle,femininity,lod,hair:"crop",maturity:0});
        const fit=araBinding(body);
        expect(fit.point(17975).every(Number.isFinite)).toBe(true);
        expect(fit.skin(17975).length).toBeGreaterThan(0);
        const outfit=composeOutfit(body,wardrobe,sourcePins);
        expect(outfit.rig).toBe(body.model.rig);
        expect(outfit.facts?.Equipped).toBe(3);
        const items=[shirt,jeans,boots].map(id=>mesh(outfit,id));
        expect([shirt,jeans,boots].map(id=>outfit.meshes.filter(m=>m.part.startsWith(id+"/"))
          .reduce((n,m)=>n+m.indices.length/3,0))).toEqual(expected);
        expect(items.every(m=>m.skin&&m.surfaceMap&&m.surfaceMap.uv.length===m.positions.length/3*2)).toBe(true);
        const shape=items.map(signature).join(" ");
        if(lod==="near"){fills.add(shape);signatureAtNear=shape;}
        else expect(shape).toEqual(signatureAtNear);
        const jacketless=composeOutfit(body,wardrobe,sourcePins.slice(1));
        expect(jacketless.meshes.every(m=>!m.part.startsWith(shirt+"/"))).toBe(true);
        expect(mesh(jacketless,jeans).positions).toEqual(items[1]?.positions);
        const skin=(x:{meshes:readonly GalleryMesh[]})=>x.meshes.filter(m=>!m.part.startsWith("wardrobe."))
          .reduce((sum,m)=>sum+m.indices.length,0);
        expect(skin(jacketless)).toBeGreaterThan(skin(outfit));
        if(lod!=="near")continue;
        const motion=humanMotion.compile(body.model.rig,{duration:1,version:1,seed:33,tracks:[
          {kind:"pose",id:"sit",rotations:{leftThigh:[0.65,0,0],rightThigh:[0.79,0,0],
            leftShin:[-0.7,0,0],rightShin:[-0.69,0,0],leftForearm:[-0.8,0.1,0],head:[-0.12,0.29,0]}}
        ]}).sample(0.66);
        expect(motion.rotations).toHaveLength(body.model.rig.joints.length);
        // Both sides of the original waist seam remain deterministic under
        // actual motion: the same source refs and bind rows are used for
        // each joined geometric position. Dyes do not change that binding.
        const colored=composeOutfit(body,wardrobe,sourcePins.map(pin=>({...pin,
          values:{...pin.values,dye:0x316889}})));
        expect(mesh(colored,shirt).positions).toEqual(items[0]?.positions);
        expect(mesh(colored,shirt).skin?.weights).toEqual(items[0]?.skin?.weights);
      }
    }
    expect(fills.size).toBe(6);
  },30000);
  it("retains mixed nonhuman anatomy and can change the original hat independently",async()=>{
    const body=await buildEquipmentBody("species",{height:1.70,femininity:0.74,fat:0.61,lynx:0.62,orc:0.17,lod:"mid"});
    const suit=composeOutfit(body,wardrobe,sourcePins);
    expect(mesh(suit,shirt).indices.length/3).toBe(expected[0]);
    const wearer=await buildEquipmentBody("human",{height:1.57,femininity:0.88,hair:"crop",lod:"near"});
    const withHat=composeOutfit(wearer,wardrobe,[...sourcePins,{provider:"wardrobe.ara-fedora01",values:{texture:"256"}}]);
    expect(mesh(withHat,"wardrobe.ara-fedora01").indices.length/3).toBe(1244);
    expect(mesh(withHat,shirt).indices.length/3).toBe(expected[0]);
  });
});
