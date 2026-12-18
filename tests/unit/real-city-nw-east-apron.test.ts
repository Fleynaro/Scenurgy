import {expect,it} from "vitest";
import {buildNorthwestEastApron,eastApronSurvey as survey,northwestEastApronParking as parking} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/streets/northwest-east-apron";
import patches from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/streets/northwest-east-apron/patches.json";
import {archiveDistrict} from "../../asset-packs/real-cities/perm/kondratovo/area/draw";
import {areaTiles} from "../../asset-packs/real-cities/perm/kondratovo/area/catalog.generated";
import {northwestRoadInspectors} from "../../asset-packs/real-cities/perm/kondratovo/stream/roads-nw";
const inside=(x:number,z:number,r:readonly(readonly number[])[])=>{let ok=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const a=r[i]!,b=r[j]!;if((a[1]!>z)!==(b[1]!>z)&&x<(b[0]!-a[0]!)*(z-a[1]!)/(b[1]!-a[1]!)+a[0]!)ok=!ok;}return ok;};
type XY=[number,number];
const side=(a:XY,b:XY,p:XY)=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
/** Clip against the native triangles themselves. A round segment-radius test
 * would incorrectly fill the source road's flat ends and straight corner bevels. */
function overlap(tri:XY[],mask:XY[]){let q=tri;const sign=Math.sign(side(mask[0]!,mask[1]!,mask[2]!));if(!sign)return 0;
 for(let i=0;i<3;i++){const a=mask[i]!,b=mask[(i+1)%3]!,r:XY[]=[];for(let j=0;j<q.length;j++){
  const p=q[j]!,e=q[(j+1)%q.length]!,dp=sign*side(a,b,p),de=sign*side(a,b,e);
  if(dp>=0)r.push(p);if((dp>0&&de<0)||(dp<0&&de>0)){const t=dp/(dp-de);r.push([p[0]+t*(e[0]-p[0]),p[1]+t*(e[1]-p[1])]);}
 }q=r;}let sum=0;for(let i=2;i<q.length;i++)sum+=Math.abs(side(q[0]!,q[i-1]!,q[i]!))*.5;return sum;
}
it("adds asphalt only to the photographed courtyard, excluding the existing street, house, sidewalks and green islands",()=>{
 expect(patches.excluded).toEqual(expect.arrayContaining(["19391052","18975695","105867266","1850473","3689586","3873110","18331517"]));expect(patches.areaM2).toBeGreaterThan(170);expect(patches.areaM2).toBeLessThan(205);
 const all=areaTiles.flatMap(t=>t.streets),g=areaTiles.flatMap(t=>t.buildings).find(x=>x.id==="105867266")!;
 const avoid=[...g.parts.flatMap(p=>p.polys),...all.flatMap(f=>f.kind==="green"&&patches.excluded.includes(f.id)?f.polys??[]:[])];
 const native=archiveDistrict(areaTiles.map(t=>({...t,buildings:[],streets:t.streets.filter(f=>["19391052","18975695","18331517"].includes(f.id))})),new Set(),false,undefined,false);
 const ribbons:XY[][]=[];for(const m of native.meshes)for(let i=0;i<m.indices.length;i+=3){const p:XY[]=[];for(let k=0;k<3;k++){const a=m.indices[i+k]!*3;p.push([m.positions[a]!,m.positions[a+2]!]);}ribbons.push(p);}
 let overlappingM2=0;
 let net=0;for(let i=0;i<patches.indices.length;i+=3){const p=patches.indices.slice(i,i+3).map(v=>patches.points[v]!);const [a,b,c]=p as [number[],number[],number[]];net+=Math.abs((b[0]!-a[0]!)*(c[1]!-a[1]!)-(b[1]!-a[1]!)*(c[0]!-a[0]!))*.5e-6;
  const triangle=p.map(a=>[a[0]!/1000,a[1]!/1000] as XY);for(const r of ribbons)overlappingM2+=overlap(triangle,r);
  for(const [w,u]of [[1/3,1/3],[.72,.14],[.14,.72],[.14,.14]]as const){const v=1-w-u,x=(a[0]!*w+b[0]!*u+c[0]!*v)*.1,z=(a[1]!*w+b[1]!*u+c[1]!*v)*.1;
   if(avoid.some(q=>inside(x,z,q.rings[0]!)&&!q.rings.slice(1).some(r=>inside(x,z,r))))throw Error("Asphalt landed inside source lawn or house");
  }
 }expect(net).toBeCloseTo(patches.areaM2,1);expect(overlappingM2).toBeLessThan(.008);
});
it("keeps all four row positions virtual, with independent public observations and one common map correction",()=>{
 expect(parking).toHaveLength(4);const corner=survey.corner;expect(corner.optical.source).toHaveLength(4);expect(corner.optical.crossViewResidualM).toBeLessThan(.25);
 const ordered=[...parking].sort((a,b)=>a.position[0]-b.position[0]);for(const [i,p]of ordered.entries()){
  expect(p.source.length).toBeGreaterThanOrEqual(3);expect(p.autoPlace).toBe(false);expect(p.evidence).toMatch(/roof|lamp/);expect(p.crossViewResidualM).toBeLessThan(.5);expect(p.angularSeparationDeg).toBeGreaterThan(15);
  expect(p.position[0]-p.opticalCentre[0]).toBeCloseTo(corner.survey[0]-corner.optical.position[0],8);expect(p.position[2]-p.opticalCentre[2]).toBeCloseTo(corner.survey[1]-corner.optical.position[2],8);
  expect(p.adjustmentM).toBeGreaterThan(3);expect(p.adjustmentM).toBeLessThan(6);expect(p.yawDegrees<24||p.yawDegrees>336).toBe(true);
  if(i)expect(p.position[0]-ordered[i-1]!.position[0]).toBeGreaterThan(2.15);
  const a=p.yawDegrees*Math.PI/180;for(const t of [-1,1])for(const s of [-1,1]){const x=p.position[0]+t*p.footprintCheck.lengthM*.5*Math.sin(a)+s*.85*Math.cos(a);
   const z=p.position[2]+t*p.footprintCheck.lengthM*.5*Math.cos(a)-s*.85*Math.sin(a);const nativeCurb=-82.61-(x+188.97)*.0616;
   if(z<nativeCurb-.24||x> -171.2||x< -190.26)throw Error("Pose crosses back of mapped kerb or inhabited building");}
 }
});
it("renders one open-sided municipal enclosure with three distinct bins, no parked cars and no second road at any LOD",async()=>{
 const counts=([ "near","mid","far"]as const).map(lod=>{const m=buildNorthwestEastApron(lod,survey.cell);const ids=new Set(m.meshes.flatMap(v=>(v.surfaces??[]).map(s=>s.part)));
  for(const i of [0,1,2])expect(ids.has("nw.eastApron19391052.bin"+i+".taper")).toBe(true);
  for(const v of ["apron","southKerb","greenEdge","brickWing","paleRear","landing","ramp"])expect(ids.has("nw.eastApron19391052."+v)).toBe(true);
  expect(ids.has("nw.eastApron19391052.bin2.mouth")).toBe(true);expect([...ids].some(n=>/source\.t|vehicle|carbody|person|marking/i.test(n))).toBe(false);
  for(const v of m.meshes)for(let k=0;k<v.positions.length;k+=3){if(!Number.isFinite(v.positions[k]!+v.positions[k+1]!+v.positions[k+2]!)||Math.floor(v.positions[k]!/96)!==-2||Math.floor(v.positions[k+2]!/96)!==-1)throw Error("Wrong game-cell owner");}
  return m.meshes.reduce((n,x)=>n+x.indices.length/3,0);
 });expect(counts[0]!).toBeGreaterThan(counts[1]!);expect(counts[1]!).toBeGreaterThan(counts[2]!);expect(counts[0]!).toBeLessThan(4500);console.log("NW mapped east apron triangles",counts);
 expect(buildNorthwestEastApron("near","x-3-z-1").meshes).toHaveLength(0);
 const src=await northwestRoadInspectors["19391052"](),raw=await src.card.build({heightMode:"archive"}),rough=await src.card.build({heightMode:"panorama"});
 expect(rough.facts?.unmarkedParkingPoses).toBe(6);expect(raw.facts?.unmarkedParkingPoses).toBeUndefined();expect(raw.meshes).toHaveLength(src.buildSurveyed().meshes.length);
});