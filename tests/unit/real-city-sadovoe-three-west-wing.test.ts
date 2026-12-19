import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {residentialThree} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/southeast-first-pass/residential-three";
const parts=(lod:"near"|"mid"|"far",mode:"archive"|"panorama"="panorama")=>{
 const scene=new Survey(lod), facts=residentialThree.place(scene,mode);
 return {facts, names:scene.model().meshes.flatMap(m=>(m.surfaces??[]).map(s=>s.part))};
};
describe("Sadovoe No. 3, western court wing",()=>{
 it("binds the dated profile to its individual original faces, not a row of identical balconies",()=>{
  const {facts,names}=parts("near"); expect(facts.exactWallEdges).toBe(98); expect(facts.archiveRoofMaxM).toBe(15);
  for(const [edge,n] of [[61,5],[65,4],[69,4]]){
   const subset=names.filter(p=>p.includes(".edge0."+edge+".westernWing."));
   expect(new Set(subset.filter(p=>/apron\.[0-4]$/.test(p))).size).toBe(n);
   expect(subset.some(p=>/plainGroundSash/.test(p))).toBe(edge!==61);
   expect(subset.some(p=>/recess\./.test(p))).toBe(edge!==69);
  }
  expect(names.filter(p=>p.endsWith(".mappedEntrance"))).toHaveLength(6);
  expect(names.some(p=>p.includes(".edge0.63.westernWing.portal"))).toBe(true);
  expect(names.some(p=>/\.edge0\.(60|62|64|66|68)\..*(Sash|pane)/.test(p))).toBe(false);
 });
 it("keeps local paint and window grille out of the survey-only fallback and reduces distant glass",()=>{
  const n=parts("near").names, m=parts("mid").names, f=parts("far").names;
  const count=(ns:string[],re:RegExp)=>ns.filter(x=>re.test(x)).length;
  expect(count(n,/westernWing\.grille\./)).toBe(16);
  expect(count(m,/westernWing\.grille\./)).toBe(0);
  expect(count(m,/westernWing\.pane\./)).toBeGreaterThan(count(f,/westernWing\.pane\./));
  expect(parts("near","archive").names.some(x=>x.includes("westernWing."))).toBe(false);
 });
});
