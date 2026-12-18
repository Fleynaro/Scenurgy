
import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawYablokovaHousingStrip,yablokovaHousingCellBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/yablokova-housing-strip/index";
import {g6708719854} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/yablokova-housing-strip/g6708719854";
import {drawSadovyiWalk,sadovyiWalk,sadovyiWalkBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/yablokova-housing-strip/sadovyi-walk";
const part=(s:Survey)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).map(r=>r.part));

describe("lower Yablokova toward Sadovyi",()=>{
 it("keeps all 3 parts / 4 signed fragments, a unique owner and the measured 48m height of #4A",()=>{
  expect(g6708719854.source.parts).toHaveLength(3);
  expect(g6708719854.source.parts.flatMap(p=>p.fragments)).toHaveLength(4);
  expect(g6708719854.source.parts.map(p=>p.heightM)).toEqual([48,48,48]);
  expect(g6708719854.source.archiveEntranceCount).toBe(4);
  const a=new Survey("near"), details=g6708719854.placeBase(a,g6708719854.cell);
  expect(details?.modeledEntrances).toBeLessThanOrEqual(4);
  expect(details?.modeledEntrances).toBeGreaterThanOrEqual(2);
  expect(details?.panelGlazing).toBeGreaterThan(30);
  expect(part(a).some(x=>x.endsWith(".verticalGlazing"))).toBe(true);
  expect(g6708719854.place(new Survey("near"),"x1-z1")).toBeUndefined();
  expect(Object.hasOwn(yablokovaHousingCellBounds,g6708719854.cell)).toBe(true);
  const far=new Survey("far");g6708719854.placeBase(far,g6708719854.cell);
  expect(part(far).some(x=>x.endsWith(".slimMullion"))).toBe(false);
 });
 it("places only the recorded pedestrian axis and never extends it toward the other building",()=>{
  const a=new Survey("near"),b=new Survey("near");
  drawSadovyiWalk(a,sadovyiWalk.cell);drawSadovyiWalk(b,"x1-z1");
  expect(part(a).sort()).toEqual(["kondratovo.sadovyi.green","kondratovo.sadovyi.lane","kondratovo.sadovyi.parking","kondratovo.sadovyi.sourceWalk14315788"]);
  expect(part(b)).toEqual([]);
  const [p,q]=sadovyiWalk.points,d=Math.hypot(q[0]-p[0],q[1]-p[1]);
  expect(d).toBeCloseTo(65.107,1);
  const first=a.model().meshes.find(m=>m.material==="real-cities:footwayLinkPaving")!;
  expect(first.indices.length).toBe(6);
  for(let i=0;i<first.positions.length;i+=3){
   const b=sadovyiWalkBounds[sadovyiWalk.cell],e=first.positions[i]!,n=first.positions[i+2]!;
   expect(e).toBeGreaterThanOrEqual(b[0]); expect(e).toBeLessThanOrEqual(b[2]);
   expect(n).toBeGreaterThanOrEqual(b[1]); expect(n).toBeLessThanOrEqual(b[3]);
  }
  const combined=new Survey("near");drawYablokovaHousingStrip(combined,sadovyiWalk.cell);
  expect(part(combined)).toContain("kondratovo.sadovyi.sourceWalk14315788");
 });
});
