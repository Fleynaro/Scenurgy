import {createHash} from "node:crypto";
import {describe,expect,it} from "vitest";
import {houseFour} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses/number-four";
import {houseSix} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses/number-six";
import {houseSixA} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses/number-six-a";
/** House-specific review lock. A new city's builder or a shared masonry helper may NOT
 * change the already-reviewed house. When intentionally correcting a single owner,
 * update only its reviewed receipts after a native screenshot and geometry regression.
 * Include semantic ranges and materials as well as triangulation and normals. */
describe("separate archived-address builders are immutable across additions",()=>{
 const owners=[
  [houseFour,["c340c728c5b78943e17b","3625a0089212eff204fb","7b7e9640610d8f70792e"]],
  [houseSix,["83058425292e3d641a5c","f78a18c296efe83e8f57","e57ed7bb224c13c67f78"]],
  [houseSixA,["2e4ecad1db9dd05f74a4","02b59c047afb37c11975","19de584fafa5811d7489"]],
 ] as const;
 for(const [card,expected] of owners)for(const [idx,lod] of (["near","mid","far"] as const).entries())
  it(card.id+" / "+lod,()=>{
   const h=createHash("sha256"),model=card.build({lod});
   for(const m of model.meshes){h.update(JSON.stringify([m.part,m.material,m.color,m.stock,m.roughness,m.metallic]));
    for(const a of [m.positions,m.normals,m.indices]){expect(a).toBeDefined();if(a)h.update(new Uint8Array(a.buffer,a.byteOffset,a.byteLength));}
    for(const r of m.surfaces??[])h.update(r.part+";"+r.firstIndex+";"+r.indexCount+"\n");
   }
   expect(h.digest("hex").slice(0,20)).toBe(expected[idx]);
  });
});
