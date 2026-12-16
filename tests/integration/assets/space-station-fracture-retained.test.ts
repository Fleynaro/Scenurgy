import { expect, it } from "vitest";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { GallerySurfaceIndex } from "@scenurgy/asset-runtime";
import { buildFlight } from "@scenurgy/star-wars-pack/spacecraft/flight";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { DamageStock } from "../../../apps/client/games/space/damage-stock";
import type { LocalView } from "../../../apps/client/games/space/surface-contact";
const tags = ["portTurret2","portTurret2Tilt","portTurret2Slide"] as const;
const neighbors = ["portTurret3","portTurret3Tilt","portTurret3Slide","starboardTurret2","portLight2"] as const;
const toPoint = (v: Vector3):readonly [number,number,number] => [v.x,v.y,v.z];
function endpoints(mesh:GalleryMesh) {
 return mesh.surfaces?.length ? mesh.surfaces.map(r=>({part:r.sourcePart??r.part, at:r.firstIndex,len:r.indexCount})) :
  [{part:mesh.part,at:0,len:mesh.indices.length}];
}
function counts(meshes:readonly GalleryMesh[], owners:readonly string[]) {
 const mass=Object.fromEntries(owners.map(o=>[o,0])) as Record<string,number>;
 for (const mesh of meshes) for (const e of endpoints(mesh)) if(Object.hasOwn(mass,e.part))
  mass[e.part] = (mass[e.part] ?? 0) + e.len / 3;
 return mass;
}
/** Use a tagged triangle for the fictional asset editor's existing local inspection operation. */
function inspect(meshes:readonly GalleryMesh[], owner:string, lod:LocalView["lod"]):LocalView|undefined {
 const sampler=new GallerySurfaceIndex();for(const m of meshes)sampler.add(m);
 for(const m of meshes)for(const e of endpoints(m))if(e.part===owner) {
   const hop=3*Math.max(1,Math.floor(e.len/72));
   for(let k=e.at;k<e.at+e.len;k+=hop){
     const a=Vector3.FromArray(m.positions,3*m.indices[k]!);
     const b=Vector3.FromArray(m.positions,3*m.indices[k+1]!);
     const c=Vector3.FromArray(m.positions,3*m.indices[k+2]!);
     const n=Vector3.Cross(b.subtract(a),c.subtract(a)).normalize();
     if(n.lengthSquared()<.9)continue;
     const p=a.add(b).add(c).scale(1/3);
     for(const sign of [1,-1]){
       const origin=toPoint(p.add(n.scale(.85*sign))),direction=toPoint(n.scale(-sign));
       const hit=sampler.pick(origin,direction,1.15);
       if(hit?.part===owner&&Math.abs(hit.distance-.85)<.01)return {origin,direction,reach:1.15,lod};
     }
   }
 }
 return undefined;
}
const cases = [["near",100],["mid",100],["far",90],["far",100],["far",110]] as const;
it.each(cases)("authored Venator fixture retained-stock %s at beam %s",async (lod,beam)=>{
 const selection={model:"star-wars/venator",values:{beam}};
 const asset=await buildFlight("venator",{lod,geometry:"eco",damage:true,values:{beam}});
 if(!asset.model.fracture)throw Error("missing Venator fracture");
 const before = counts(asset.model.meshes,tags), safe = counts(asset.model.meshes,neighbors);
 const ownerMap=asset.model.fracture.components.filter(row=>tags.includes(row.part as typeof tags[number])).map(({part,supports,breakaway})=>({part,supports,breakaway}));
 expect(before.portTurret2).toBeGreaterThan(0);
 expect(ownerMap.length).toBe(3);
 expect(safe.portTurret3).toBeGreaterThan(0);
 expect(safe.portLight2).toBeGreaterThan(0);
 const transformer=new DamageStock();let live=asset.model.meshes;
 const results=[];
 // No change to the game or fracture recipe. A capped sequence compares actual surviving stock, not an offline flag.
 for(const key of (lod==="far"?[tags[1],tags[0]]:[tags[0],tags[1],tags[2],tags[0]])){
  const ray=inspect(live,key,lod); if(!ray)continue;
  const cut=await transformer.edit({index:1,selection,geometry:"eco",bump:false,ray});
  if(cut.status!=="cut"){results.push({key,status:cut.status});continue;}
  expect(cut.site.part).toBe(key);
  const next=[...live];for(const d of cut.draws)next[d.index]=d.mesh;
  live=next;
  expect(counts(live,neighbors)).toEqual(safe);
  const fragments=counts(cut.pieces.map(x=>x.mesh),tags);
  results.push({key,local:counts(live,tags),fragments,visibleApertures:cut.visibleApertures?.length,drawDelta:cut.draws.length});
 }
 expect(results.some(row=>!!row.local)).toBe(true);
 expect(counts(live,tags).portTurret2).toBeGreaterThan(0);
 expect(counts(live,tags).portTurret2Tilt).toBe(0);
 expect(counts(live,tags).portTurret2Slide).toBe(0);
 expect(counts(asset.model.meshes,tags)).toEqual(before);
 expect(counts(asset.model.meshes,neighbors)).toEqual(safe);
 console.log("RETAINED FIXTURE",JSON.stringify({lod,beam,before,ownerMap,results,after:counts(live,tags),neighbor:safe}));
},21000);
