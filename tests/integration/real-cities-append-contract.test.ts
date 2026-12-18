import {createHash} from "node:crypto";
import {it,expect} from "vitest";
import {areaTiles} from "../../asset-packs/real-cities/perm/kondratovo/area/catalog.generated";
import {anchor,geoPoint} from "../../asset-packs/real-cities/perm/kondratovo/coords";
import house from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses/karl-marx-4.json";
import {archiveDistrict} from "../../asset-packs/real-cities/perm/kondratovo/area/draw";
const sha=(x:unknown)=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
/** Replay a real, already authorised north/south source-tile append in both orders. No test
 * claims that the two quantized source seam points are identical: they differ 4 cm. */
it("preserves anchored address identity, residential survey and a real road at the geographic tile seam in either load order",()=>{
 const north=areaTiles.find(t=>t.key==="15/21490/9902")!, south=areaTiles.find(t=>t.key==="15/21490/9903")!;
 const road="10644969",seamNumbers:number[][]=[];
 const versions=[ [north,south],[south,north] ].map(order=>{
  const houses=order.flatMap(tile=>tile.buildings).filter(h=>h.id===house.group);
  expect(houses.length).toBe(1);const one=houses[0]!;
  expect(sha([one.id,one.refs,one.parts])).toBe("a191147d65f65f5d8e47ac4c18624b96e506305586741f8007e456714d211856");
  const roadParts=order.flatMap(tile=>tile.streets.filter(v=>v.id===road&&v.kind==="road").map(s=>[tile.key,s] as const)).sort((a,b)=>a[0].localeCompare(b[0]));
  expect(roadParts).toHaveLength(2);const seam=roadParts.map(([,s])=>(s.lines??[]).flatMap(line=>[line[0]!,line.at(-1)!]).find(v=>Math.abs(v[0]+11041)<2)!);
  // Signed ENU and the original quantization are pinned, preventing a flipped wall or a shifted neighbour.
  expect(seam).toEqual([[-11041,-6162],[-11041,-6166]]);seamNumbers.push(seam.map(a=>a[1]));
  const selections=archiveDistrict(order,new Set(),false).meshes.flatMap(m=>(m.surfaces??[]).map(r=>r.part)).sort();
  return {eyes:geoPoint(anchor.longitude,anchor.latitude),owner:one.id,receipts:selections};
 });
 expect(versions[0]).toEqual(versions[1]);expect(seamNumbers[0]).toEqual(seamNumbers[1]);
 expect(house.doors).toHaveLength(16);expect(sha([house.group,house.anchorTile,house.address,house.doors.map(d=>[d.source[2],d.point,d.part])])).toBe("7e64550fc35ea42033027d8ca12af1e74e9383849c1d74b9b1abd8a876db9763");
});