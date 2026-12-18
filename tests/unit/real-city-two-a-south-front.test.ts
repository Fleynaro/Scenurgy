import {expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {sourcePoint} from "../../asset-packs/real-cities/perm/kondratovo/coords";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/surveyed-houses/two-a-brick-loggias.json";
import {houseTwoABrickLoggias} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/surveyed-houses/two-a-brick-loggias";

const stem="kondratovo.1580618124.772955885.wall.0.5.",part=source.parts.find(x=>x.id==="772955885")!;
const xy=(p:number[])=>sourcePoint(source.anchorTile[1]!,p[0]!/source.units,p[1]!/source.units,source.anchorTile[0]!);
const skin=(d:Survey)=>d.model().meshes.flatMap(m=>(m.surfaces??[]).map(r=>({id:r.part,mat:m.material,
 coords:Array.from(m.indices.slice(r.firstIndex,r.firstIndex+r.indexCount),i=>
  [m.positions[i*3]!,m.positions[i*3+1]!,m.positions[i*3+2]!,...m.normals!.slice(i*3,i*3+3)])})));
for(const lod of ["near","mid","far"] as const)it("holds the photo-confirmed south balcony strip and unchanged archive in "+lod,()=>{
 const a=new Survey(lod),b=new Survey(lod);houseTwoABrickLoggias.place(a,"archive");houseTwoABrickLoggias.place(b,"panorama");
 const old=skin(a),modern=skin(b);
 const ordered=(rows:ReturnType<typeof skin>)=>rows.map(x=>JSON.stringify(x)).sort();
 expect(ordered(modern.filter(x=>!x.id.startsWith(stem)))).toEqual(ordered(old.filter(x=>!x.id.startsWith(stem))));
 expect(ordered(modern.filter(x=>x.id.includes(".entry.")))).toEqual(ordered(old.filter(x=>x.id.includes(".entry."))));
 expect(old.some(x=>x.id.startsWith(stem+"culture"))).toBe(false);
 expect(modern.filter(x=>x.id.startsWith(stem+"culturePodiumStripe."))).toHaveLength(5);
 const [x0,n0]=xy(part.rings[0]![5]!),[x1,n1]=xy(part.rings[0]![0]!);
 const t=[x1-x0,n1-n0] as const,l=Math.hypot(...t);
 const depth=(v:number[])=>Math.abs(((v[0]!-x0)*t[1]-(v[2]!-n0)*t[0])/l);
 const along=(v:number[])=>((v[0]!-x0)*t[0]+(v[2]!-n0)*t[1])/l;
 for(let floor=0;floor<9;floor++){
  const apron=modern.find(x=>x.id===stem+"cultureApron."+floor)!;
  expect(apron).toBeDefined();
  expect(Math.max(...apron.coords.map(depth))).toBeCloseTo(.59,4);
  expect(Math.max(...apron.coords.map(along))-Math.min(...apron.coords.map(along))).toBeCloseTo(l*.481,4);
  for(let bay=0;bay<3;bay++){
   const g=modern.filter(x=>x.id.startsWith(stem+"cultureGallery."+floor+"."+bay+".pane."));
   expect(g).toHaveLength(lod==="far"?2:bay===1?8:7);
   expect(Math.min(...g.flatMap(x=>x.coords).map(depth))).toBeGreaterThan(.59);
  }
 }
 expect(modern.some(x=>x.id===stem+"cultureEastDarkPier")).toBe(true);
});
