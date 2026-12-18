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
describe("separate archived-address builders are immutable across additions",()=>{
 const owners=[
  {card:houseFour, archive:["b2be516197c98dbd2d95","d6cb0257fbd5021daf61","59fbf3df770f254b474e"],
    panorama:["24d89895a61e335ed1cf","456dd6e34a8a1a4f32e7","a095d6817c41997ac3c1"]},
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
   });
});
