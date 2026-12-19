import { expect, it } from "vitest";
import { composeOutfit } from "@scenurgy/asset-runtime";
import { humanMotion } from "@scenurgy/animations-pack";
import { wearableBounds, type GalleryMesh } from "@scenurgy/asset-sdk";
import { buildEquipmentBody } from "@scenurgy/characters-pack/equipment";
import wardrobe from "@scenurgy/wardrobe-pack/wearables";
import { deform, posed } from "../../../tools/ara-wardrobe/geometry-check";

const dress="wardrobe.ara-toigo-halter-midi", boots="wardrobe.ara-shoes01", jeans="wardrobe.ara-male-casual01-jeans";
const item=(provider:string)=>({provider,values:{texture:"256"}});
const tris=(d:readonly GalleryMesh[])=>d.reduce((sum,m)=>sum+m.indices.length/3,0);

it("admits the one signed Toigo cut without requiring a shirt, on contrasting bodies",async()=>{
  for (const [height,femininity,fat] of [[1.48,1,.06],[1.74,0,.46],[1.82,1,.94]] as const){
    const body=await buildEquipmentBody("human",{height,femininity,fat,lod:"near",hair:"crop",maturity:0});
    const model=composeOutfit(body,wardrobe,[item(dress),item(boots)]);
    const skirt=model.meshes.filter(m=>m.part.startsWith(dress+"/"));
    expect(model.facts?.Equipped).toBe(2);
    expect(tris(skirt)).toBe(5184);
    expect(model.meshes.every(m=>!m.part.includes("casual01-shirt"))).toBe(true);
    expect(()=>composeOutfit(body,wardrobe,[item(dress),item(jeans)])).toThrow();
    const bounds=wearableBounds(skirt);
    const hinge=body.anchors.hips?.at[1]??NaN;
    expect(bounds.top).toBeGreaterThan(hinge);
    expect(bounds.bottom).toBeLessThan(hinge);
    const rig=body.model.rig;
    for(const [label,hip,knee] of [["stride",.43,-.39],["seat",.86,-.79]] as const){
      const frame=humanMotion.compile(rig,{version:1,duration:1,seed:112,tracks:[
        {kind:"pose",id:label,rotations:{leftThigh:[hip,.06,0],rightThigh:[hip*.71,-.06,0],
          leftShin:[knee,0,0],rightShin:[knee*.89,0,0]}},
      ]}).sample(.65);
      const rest=posed(rig,frame), cloth=skirt.map(m=>deform(m,rig,rest));
      expect(tris(cloth)).toBe(5184);
      expect(cloth.every(m=>m.positions.every(Number.isFinite))).toBe(true);
      expect(cloth.some((m,i)=>m.positions.some((x,k)=>Math.abs(x-(skirt[i]?.positions[k]??x))>0.028))).toBe(true);
    }
    const bare=composeOutfit(body,wardrobe,[item(boots)]);
    expect(bare.meshes.every(m=>!m.part.startsWith(dress+"/"))).toBe(true);
    const skin=(arr:readonly GalleryMesh[])=>tris(arr.filter(m=>!m.part.startsWith("wardrobe.")));
    expect(skin(bare.meshes)).toBeGreaterThan(skin(model.meshes));
  }
},25000);
