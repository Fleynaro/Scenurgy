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
 panorama:["52bbdfe8035ce06e6925","518e5ce91845a4c3a3a3","3617a7ec37fe7e1ed5f2"],
} as const;
// Captured from 5a8668a3 before editing the northern architectural ranges.
// Preserve the preceding porch work, roofs and every ordinary non-north wall.
const fourOutsideNorth=["011a3c9946ca7eb0577d","b9011f249e1a5a29f61f","22f1b95a4ccd53f2aab4"] as const;
// The south-retail exclusion still checks every other surface, including the seven new
// northern faces. Its pre-north receipt was 8927bcb6; remeasured at e200bc49.
const sixAOutsideSouthRetail=["0752b8c45aaeb11ba537","ce525cb2c1dca76d35ff","7c5367befb0612e7da46"] as const;
// Independently identical before and after the north-only revision. This excludes exactly
// those seven faces, so the complete previous south-retail work, all four entrances, all
// roofs and the other walls are locked to their pre-revision vertices, normals and finish.
const sixAOutsideNorth=["29abf575ba1b0e32fa98","d5995a0a36cc18226bbf","607e206eecfcc5c4eaeb"] as const;
describe("separate archived-address builders are immutable across additions",()=>{
 const owners=[
  // Only the six photographed porches and raised exterior thresholds
  // changed between e47adb44 and b64b6d9e; the later panorama-only edit
  // replaces the west style copied onto the north masonry. The archive
  // digest and the independent baseline outside those north faces persist.
  {card:houseFour, archive:["a84b22d50db0a2306e78","5c08b9f4f0dfd35f3b90","2eeb4d8ed43804b8a693"],
    panorama:["aa0fadb3df67c6d0cc22","9861e8ef32ec06ce3661","e1b15e863ef0a4a18914"]},
  {card:houseSix, archive:["c528f0be4b362a9795f2","41a49ad62544e60c4990","daa5f8bd37b9a4463840"],
    panorama:["5feeec0d8e3bfc5460bd","bcb5f70a4e66197ac35c","618733ceb7ac78c80de9"]},
  // Intentional 6A receipt change: the shared-shell test proves only the
  // duplicated surface and its redundant trim are clipped. The separate
  // photo correction of the three south shop faces preserves that proof.
  {card:houseSixA, archive:["8795af2856adad218e7e","1b8660a59333ac8afefe","ae6cc5f36f3f052c3f89"],
    panorama:["8790e5b60bffce440424","5381807fa4712243f6de","979e311760233426fc40"]},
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
    if(owner.card===houseSixA&&heightMode==="panorama"){
     const rows:string[]=[],outsideNorth:string[]=[];
     for(const m of model.meshes)for(const r of m.surfaces??[]){
      const v=Array.from(m.indices.slice(r.firstIndex,r.firstIndex+r.indexCount),i=>
       [...m.positions.slice(i*3,i*3+3),...m.normals!.slice(i*3,i*3+3)]);
      const row=JSON.stringify([r.part,r.partType,m.material,m.color,m.stock,m.roughness,m.metallic,v]);
      if(!/^karlmarx6a\.1580524954\.facade\.0\.[345]\./.test(r.part))rows.push(row);
      if(!/^karlmarx6a\.105877677\.facade\.0\.(4|6|8|10|12|14|15)\./.test(r.part))outsideNorth.push(row);
     }
     const digest=(r:string[])=>createHash("sha256").update(r.sort().join("\n")).digest("hex").slice(0,20);
     expect(digest(rows)).toBe(sixAOutsideSouthRetail[idx]);
     expect(digest(outsideNorth)).toBe(sixAOutsideNorth[idx]);
    }
    if(owner.card===houseFour){
     // Compare against the exact pre-porch geometry. Material buffers may
     // be repacked, so preserve ordered real triangles, not buffer offsets.
     const rows:string[]=[],outsideNorth:string[]=[];
     for(const m of model.meshes)for(const r of m.surfaces??[]){
      const k=/\.entrance\.(\d+)\./.exec(r.part);
      const wall=/^karlmarx4\.105887111\.facade\.0\.(\d+)\./.exec(r.part);
      const v=Array.from(m.indices.slice(r.firstIndex,r.firstIndex+r.indexCount),i=>
       [...m.positions.slice(i*3,i*3+3),...m.normals!.slice(i*3,i*3+3)]);
      const row=JSON.stringify([r.part,r.partType,m.material,m.color,m.stock,m.roughness,m.metallic,v]);
      if(!k||!northFourPorches.has(k[1]!))rows.push(row);
      if(!wall||Number(wall[1])<13||Number(wall[1])>33)outsideNorth.push(row);
     }
     const digest=(rows:string[])=>createHash("sha256").update(rows.sort().join("\n")).digest("hex").slice(0,20);
     expect(digest(rows)).toBe(fourOutsidePorches[heightMode][idx]);
     if(heightMode==="panorama")expect(digest(outsideNorth)).toBe(fourOutsideNorth[idx]);
    }
   });
});
