import {expect,it} from "vitest";
import {demand} from "../../apps/client/gallery/spatial-stream";
import {open} from "../../asset-packs/real-cities/perm/kondratovo/stream/provider";
import manifest from "../../asset-packs/real-cities/perm/kondratovo/stream-data/manifest.json";
import area from "../../asset-packs/real-cities/perm/kondratovo/source/northwest-rough-inventory.json";
import north from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/archive-inventory.json";
import south from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/archive-inventory.json";
import type {GameCellLod} from "@scenurgy/asset-sdk";
const sources=new Set([...area.alreadyAuthored,...area.drafts.map(d=>d.id)]);
const selection={view:"northwestSeven",heightMode:"panorama",archiveBuildings:"on",northContext:"off"};
it("keeps every real NW footprint inside its unique owner cell, even when a facade crosses the nominal 96-m game grid",async()=>{
 const {plan}=await open(selection);
 const owners=new Map<string,(typeof manifest)[number]>();for(const cell of manifest)for(const id of cell.owners??[])if(sources.has(id)){
  expect(owners.has(id),"duplicate owner "+id).toBe(false);owners.set(id,cell);}
 expect(owners.size).toBe(sources.size);
 const groups=new Map([...north.buildings,...south.buildings].map(g=>[g.id,g]));
 let total=0,crossed=0;
 for(const [id,owner] of owners){const g=groups.get(id)!;
  const walk=plan.cells.find(c=>c.id===owner.id)!;const [xmin,zmin,xmax,zmax]=walk.box;
  const tiles=new Set<string>();
  for(const [e,n] of g.parts.flatMap(p=>p.polys.flatMap(v=>v.rings.flat()))){
   const x=e!/100,z=-n!/100;total++;tiles.add(Math.floor(x/plan.gridMetres)+"/"+Math.floor(-z/plan.gridMetres));
   expect(x,"mapped wall "+id).toBeGreaterThanOrEqual(xmin-.025);expect(x).toBeLessThanOrEqual(xmax+.025);
   expect(z).toBeGreaterThanOrEqual(zmin-.025);expect(z).toBeLessThanOrEqual(zmax+.025);
   const house=demand(plan,[x,2.4,z],new Map()).find(q=>q.id===owner.id);expect(house?.lod).toBe("near");
  }
  if(tiles.size>1)crossed++;
 }
 expect(crossed).toBeGreaterThan(0);console.log("NW streaming footprint certificate:",owners.size,"owners;",total,"source vertices;",crossed,"cross nominal cell boundaries");
});
it("walks both opposed gables through Near/Mid/Far, evicts them and restores Near when returning to the same drive",async()=>{
 const {plan}=await open(selection),target=["57228228","1580516314"].map(g=>manifest.find(c=>c.owners?.includes(g))!.id);
 const previous=new Map<string,GameCellLod>();const observed=new Map(target.map(id=>[id,[] as string[]]));
 for(const x of [-208,-100,45,130,300,1200,-208]){
  const wanted=demand(plan,[x,2.4,74],previous);previous.clear();for(const q of wanted)previous.set(q.id,q.lod);
  for(const id of target)observed.get(id)!.push(previous.get(id)??"out");if(x===1200)expect(wanted).toHaveLength(0);
 }
 for(const id of target){const path=observed.get(id)!;expect(new Set(path)).toEqual(new Set(["near","mid","far","out"]));expect(path[0]).toBe("near");expect(path.at(-1)).toBe("near");}
});