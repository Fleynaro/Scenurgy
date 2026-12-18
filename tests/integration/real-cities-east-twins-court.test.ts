
import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {owner as no3} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-archive/g4622388623";
import {owner as no3k2} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-archive/g4622394713";
import {drawEastCourt,eastCourt} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/river-west-streetfront/court";
import {drawEastStreetfront,eastStreetfrontBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/river-west-streetfront";
const part=(s:Survey)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).map(r=>r.part));
function rendered(l:"near"|"mid"|"far",o:typeof no3){const s=new Survey(l),facts=o.place(s,"panorama");return {s,facts};}
describe("Yablokova 3 and 3k2 at the surveyed red court",()=>{
 it("uses checked facade directions and retains every real entrance and elevation",()=>{
  const north=rendered("near",no3k2),south=rendered("near",no3);
  expect(north.facts.sourceEntranceCount).toBe(3);
  expect(north.facts.modeledEntrances).toBe(3);
  expect(north.facts.maxHeightM).toBe(48);
  expect(south.facts.maxHeightM).toBe(48);
  expect(north.facts.sourcePartCount).toBe(1);
  expect(south.facts.sourcePartCount).toBe(3);
  expect(part(north.s).filter(k=>k.endsWith(".hexPaint")).length).toBeGreaterThan(1);
  expect(part(north.s).filter(k=>k.endsWith(".twinDoorPane")).length).toBeGreaterThanOrEqual(3);
  expect(part(south.s).filter(k=>k.endsWith(".mintStairPier")).length).toBeGreaterThan(0);
  expect(part(rendered("far",no3k2).s).some(k=>k.endsWith("hexPaint")||k.endsWith(".twinDoorPane"))).toBe(false);
 });
 it("places the pad, swing and two separate seating groups in the existing cell without a second fence",()=>{
  const b=eastStreetfrontBounds[eastCourt.cell],s=new Survey("near");
  drawEastCourt(s,eastCourt.cell);
  const c=s.model().meshes;
  for(const m of c)for(let i=0;i<m.positions.length;i+=3){
   expect(m.positions[i]).toBeGreaterThanOrEqual(b[0]!);
   expect(m.positions[i]).toBeLessThanOrEqual(b[2]!);
   expect(m.positions[i+2]).toBeGreaterThanOrEqual(b[1]!);
   expect(m.positions[i+2]).toBeLessThanOrEqual(b[3]!);
  }
  const pad=c.find(m=>m.material==="real-cities:eastCourtRubber");
  expect(pad?.indices).toHaveLength(6);
  expect(part(s)).toContain("kondratovo.expansion.eastStreetfront.court.swing");
  expect(part(s)).toContain("kondratovo.expansion.eastStreetfront.court.bench0");
  expect(part(s)).toContain("kondratovo.expansion.eastStreetfront.court.bench1");
  expect(part(s).some(p=>p.endsWith("playCourt"))).toBe(false);
  const world=new Survey("near"); drawEastStreetfront(world,eastCourt.cell);
  expect(part(world)).toContain("kondratovo.expansion.eastStreetfront.playCourt");
  expect(part(world)).toContain("kondratovo.expansion.eastStreetfront.court.pad");
  const far=new Survey("far");drawEastCourt(far);expect(part(far)).toEqual([]);
 });
});
