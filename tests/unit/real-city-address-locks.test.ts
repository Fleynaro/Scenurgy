import {createHash} from "node:crypto";
import {describe,expect,it} from "vitest";
import {houseFour} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses/number-four";
import {houseSix} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses/number-six";
import {houseSixA} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses/number-six-a";
/** A different address's builder or a neighbour's survey must not change the
 * already-reviewed house. Preserve both independent receipts. In particular
 * the original receipt fixture was built around an approximate Mercator stub. These
 * values instead come from the independent, pre-expansion integrated commit
 * f2c659b3 using the canonical exact WGS84 ECEF frame, before changing any current builder. */
const northFourPorches=new Set(["2123226","2123224","2123225","1274894","1274893","2063168"]);
const fourOutsidePorches={
 archive:["66779ccfdc80ed050774","129767bc3ab536a734bf","5fce41176f3fb75eeb1d"],
 panorama:["d4e565fa806a9d85b6d9","ee914f7a4cb3e2fbaa04","a3e25241805f6b14b495"],
} as const;
describe("separate archived-address builders are immutable across additions",()=>{
 const owners=[
  // Only the six photographed porches and raised exterior thresholds
  // changed between e47adb44 and b64b6d9e. The source .json, roof heights,
  // original X/Z door footprints and every other mesh range matched.
  {card:houseFour, archive:["a84b22d50db0a2306e78","5c08b9f4f0dfd35f3b90","2eeb4d8ed43804b8a693"],
    panorama:["7e8f0d06d14c51b77a84","02389d3afd54465741e5","bee3658d4eaf997d47db"]},
  {card:houseSix, archive:["c528f0be4b362a9795f2","41a49ad62544e60c4990","daa5f8bd37b9a4463840"],
    panorama:["5feeec0d8e3bfc5460bd","bcb5f70a4e66197ac35c","618733ceb7ac78c80de9"]},
  // Intentional 6A receipt change: the shared-shell test proves only the
  // duplicated surface and its redundant trim are clipped.
  {card:houseSixA, archive:["8795af2856adad218e7e","1b8660a59333ac8afefe","ae6cc5f36f3f052c3f89"],
    panorama:["27d9cf5ac2a15718b165","17988d793b097802da22","98b85017029fd4dfd58b"]},
 ] as const;
 for(const owner of owners)for(const heightMode of ["archive","panorama"] as const)
  for(const [idx,lod] of (["near","mid","far"] as const).entries())
   it(owner.card.id+" / "+heightMode+" / "+lod,()=>{
    const h=createHash("sha256"),model=owner.card.build({lod,heightMode});
    for(const m of model.meshes){h.update(JSON.stringify([m.part,m.material,m.color,m.stock,m.roughness,m.metallic]));
     for(const a of [m.positions,m.normals,m.indices]){expect(a).toBeDefined();if(a)h.update(new Uint8Array(a.buffer,a.byteOffset,a.byteLength));}
     for(const r of m.surfaces??[])h.update(r.part+";"+r.firstIndex+";"+r.indexCount+"\n");
    }
    expect(h.digest("hex").slice(0,20)).toBe(owner[heightMode][idx]);
    if(owner.card===houseFour){
     // Compare against the exact pre-porch geometry. Material buffers may
     // be repacked, so preserve ordered real triangles, not buffer offsets.
     const rows:string[]=[];
     for(const m of model.meshes)for(const r of m.surfaces??[]){
      const k=/\.entrance\.(\d+)\./.exec(r.part);
      if(k&&northFourPorches.has(k[1]!))continue;
      const v=Array.from(m.indices.slice(r.firstIndex,r.firstIndex+r.indexCount),i=>
       [...m.positions.slice(i*3,i*3+3),...m.normals!.slice(i*3,i*3+3)]);
      rows.push(JSON.stringify([r.part,r.partType,m.material,m.color,m.stock,m.roughness,m.metallic,v]));
     }
     expect(createHash("sha256").update(rows.sort().join("\n")).digest("hex").slice(0,20)).toBe(fourOutsidePorches[heightMode][idx]);
    }
   });
});
