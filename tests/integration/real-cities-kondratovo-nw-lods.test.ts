import {it,expect} from "vitest";
import {northwestRoughOwners} from "../../asset-packs/real-cities/perm/kondratovo/stream/rough-nw";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
it("can render each new address independently at all three LODs with monotone detail and stable physical coordinates",async()=>{
 const totals=[0,0,0],reduced=[0,0],levels=["near","mid","far"] as const;
 for(const [id,load] of Object.entries(northwestRoughOwners)){
  const owner=await load(),samples=levels.map(lod=>{const survey=new Survey(lod),f=owner.place(survey,"panorama"),meshes=survey.model(f).meshes;
   let tris=0;const xyz=Array.from({length:3},()=>[Infinity,-Infinity]);
   for(const m of meshes){const n=m.positions.length/3;expect(n).toBeGreaterThan(0);expect(m.indices.length%3).toBe(0);
    for(const i of m.indices)if(!(i>=0&&i<n))throw Error("Out-of-range index in "+id);
    for(let i=0;i<m.positions.length;i++){const v=m.positions[i]!;if(!Number.isFinite(v))throw Error("Nonfinite point in "+id);
     const bounds=xyz[i%3]!;bounds[0]=Math.min(bounds[0]!,v);bounds[1]=Math.max(bounds[1]!,v);}
    tris+=m.indices.length/3;
   }
   expect(tris).toBeGreaterThan(0);return {tris,xyz,source:f.sourceGroup};
  });
  for(let i=0;i<3;i++){const q=samples[i]!;expect(q.source).toBe(id);totals[i]=totals[i]!+q.tris;
   if(i){const before=samples[i-1]!;expect(q.tris,id+" triangle budget").toBeLessThanOrEqual(before.tris);if(q.tris<before.tris)reduced[i-1]=reduced[i-1]!+1;
    // Small frame detail can shrink on Far. Main plan, vertical silhouette and geographic origin must not jump.
    for(let axis=0;axis<3;axis++)for(let side=0;side<2;side++)expect(Math.abs(q.xyz[axis]![side]!-samples[0]!.xyz[axis]![side]!),id+" LOD envelope").toBeLessThan(.25);
   }
  }
 }
 expect(totals[2]).toBeLessThan(totals[0]!);expect(reduced[0]).toBeGreaterThan(0);expect(reduced[1]).toBeGreaterThan(0);
 console.info("NW native 53-owner triangle counts (Near/Mid/Far)",totals,"strictly reduced owners",reduced);
});