import {createHash} from "node:crypto";
import {describe,expect,it} from "vitest";
import {houseFour} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses/number-four";
import {houseSix} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses/number-six";
import {houseSixA} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses/number-six-a";
/** A different address's builder or a neighbour's survey must not change the
 * already-reviewed house. Preserve both independent receipts. In particular
 * the old archive receipts predate the verified elevation correction. */
describe("separate archived-address builders are immutable across additions",()=>{
 const owners=[
  {card:houseFour, archive:["c340c728c5b78943e17b","3625a0089212eff204fb","7b7e9640610d8f70792e"],
    panorama:["bbb66d9d5664e792ab11","cefe04c806c82c3de156","ab2589e8cf958ff8f228"]},
  {card:houseSix, archive:["83058425292e3d641a5c","f78a18c296efe83e8f57","e57ed7bb224c13c67f78"],
    panorama:["1513020f59becdd2bdb1","2b98f93389e2e9893c56","80245181a0b2485ec8cf"]},
  {card:houseSixA, archive:["2e4ecad1db9dd05f74a4","02b59c047afb37c11975","19de584fafa5811d7489"],
    panorama:["867eebadf4c5a9a1a0b9","929dd2e88bc43cb1c1c2","b4c21aa40af3d889a011"]},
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
