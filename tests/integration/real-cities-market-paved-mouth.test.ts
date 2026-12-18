import {expect,it} from "vitest";import fs from "node:fs";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {marketApronPatches,drawMarketPavedMouth} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/market-forecourt-seam";
import {areaTiles} from "../../asset-packs/real-cities/perm/kondratovo/area/catalog.generated";
import type {AreaTile} from "../../asset-packs/real-cities/perm/kondratovo/area/types";
const cell=(id:string)=>(JSON.parse(fs.readFileSync("asset-packs/real-cities/perm/kondratovo/stream-data/cells/"+id+".json","utf8")) as {tiles:AreaTile[]}).tiles;
it("fills the visually evidenced seam, not the mapped parking itself or its crossing road",()=>{const p=marketApronPatches(areaTiles);expect(p.length).toBeGreaterThan(1);
 const region=areaTiles.find(t=>t.key==="15/21491/9903")!,foot=region.streets.find(f=>f.id==="209743")!.polys![0]!.rings[0]!;
 const inside=(x:number,z:number)=>{let a=foot.at(-1)!,hit=false;for(const b of foot){if((a[1]>z*100)!==(b[1]>z*100)&&x*100<(b[0]-a[0])*(z*100-a[1])/(b[1]-a[1])+a[0])hit=!hit;a=b;}return hit;};
 for(const poly of p){for(let i=1;i<poly.length-1;i++){const q=[poly[0]!,poly[i]!,poly[i+1]!],x=q.reduce((a,b)=>a+b[0],0)/3,z=q.reduce((a,b)=>a+b[1],0)/3;expect(inside(x,z)).toBe(false);expect(Math.abs((x-392.87)*21.58-(z+240.43)*.32)/Math.hypot(21.58,.32)).toBeGreaterThan(2.1);}}});
it("preserves exact geometry and one source owner in full/streamed modes; never creates spawn data",()=>{
 const a=new Survey("near"),b=new Survey("near"),fa=drawMarketPavedMouth(a,areaTiles),fb=drawMarketPavedMouth(b,cell("x4-z-3"),"x4-z-3");expect(b.model()).toEqual(a.model());expect(fb).toEqual(fa);
 expect(fa.forecourtObservedBars).toBe(8);expect(fa.forecourtSeparators).toBe(5);expect(fa.marketPavedMouthM2).toBeGreaterThan(20);expect(fa.marketPavedMouthM2).toBeLessThan(118);
 for(const tile of ["x3-z-3","x4-z-2"]){expect(marketApronPatches(cell(tile),tile)).toEqual([]);}
 expect(marketApronPatches(areaTiles.map(t=>({...t,streets:t.streets.filter(f=>f.id!=="10669426")})))).toEqual([]);});