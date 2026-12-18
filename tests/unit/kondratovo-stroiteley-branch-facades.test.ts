import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {northwestHousing,drawNorthwestHousing} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import {paintStroiteleyBranchFace,stroiteleyBranchFacades} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/stroiteley-branch-facades";
import {drawStroiteleyBranchWalk,stroiteleyBranchWalk} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/stroiteley-branch-facades/walk";
import {drawNorthwestPublicBranches} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-public-branches";

const count=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
const surfaces=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces??[]);
describe("surveyed Stroiteley branch frontages",()=>{
 it("binds two unique groups and replaces only the selected exterior walls",()=>{
  for(const [id,e] of Object.entries(stroiteleyBranchFacades)){
   const g=northwestHousing[id]!,near=new Survey("near"),far=new Survey("far");
   expect(g.source).toHaveLength(id==="1562720954"?2:3);
   expect(e.refs.length).toBeGreaterThanOrEqual(2);
   for(const [idx,w] of g.walls.entries()){
    if(w.length!==6)throw Error("Invalid signed wall shape");
    const wall=[w[0]!,w[1]!,w[2]!,w[3]!,w[4]!,w[5]!] as const;
    expect(paintStroiteleyBranchFace(near,id,idx,wall,[0,0])).toBe(Boolean(e.walls[idx]));
    paintStroiteleyBranchFace(far,id,idx,wall,[0,0]);
   }
   expect(count(near)).toBeGreaterThan(100);
   expect(count(far)).toBeLessThan(count(near)*.35);
   expect(surfaces(near).filter(r=>r.part.includes("face32")).every(r=>!r.part.includes("Window")&&!r.part.includes("loggia"))).toBe(true);
   const full=new Survey("near");
   drawNorthwestHousing(full,g.owner);
   expect(surfaces(full).some(r=>r.part.includes(".b"+id+".face"))).toBe(true);
   expect(surfaces(full).some(r=>r.part.includes(".b"+id+".roof"))).toBe(true);
  }
 });
 it("places the exact original path only in x9-z13, with cheap native detail",()=>{
  const {from,to,owner}=stroiteleyBranchWalk,near=new Survey("near"),far=new Survey("far");
  expect(Math.hypot(from[0]-to[0],from[1]-to[1])).toBeCloseTo(38.25,1);
  expect(drawStroiteleyBranchWalk(near,"x9-z12")).toBe(0);
  expect(drawStroiteleyBranchWalk(near,owner)).toBe(6);
  expect(drawStroiteleyBranchWalk(far,owner)).toBe(2);
  expect(count(near)).toBe(6);expect(count(far)).toBe(2);
  const s=new Survey("near");drawNorthwestPublicBranches(s,owner);
  expect(surfaces(s).filter(r=>r.part.endsWith(".14212001"))).toHaveLength(1);
 });
});
