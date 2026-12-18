import {expect,it} from "vitest";
import {northwestPublicParkingSlots as slots} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/parking-public-verge-nw";
import tile from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/archive-inventory.json";

function inside(x:number,z:number,ring:readonly number[][]){let yes=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i]!,b=ring[j]!;if((a[1]!>z)!==(b[1]!>z)&&x<(b[0]!-a[0]!)*(z-a[1]!)/(b[1]!-a[1]!)+a[0]!)yes=!yes;}return yes;}
it("checks two separate observed public verge poses against the survey, not a row inferred from the three lot labels",()=>{
 expect(slots.map(r=>r.id)).toEqual(["kondratovo-nw-verge-west","kondratovo-nw-verge-east"]);
 const masks=tile.streets.filter(f=>f.id==="2195638").flatMap(f=>f.polys??[]);
 expect(masks).not.toHaveLength(0);
 for(const r of slots){expect(r.source).toHaveLength(3);expect(r.crossViewResidualM).not.toBeNull();expect(r.crossViewResidualM!).toBeLessThan(.65);
  expect(r.angularSeparationDeg).toBeGreaterThan(35);expect(r.yawDegrees).toBeGreaterThan(170);expect(r.yawDegrees).toBeLessThan(200);
  expect(Math.abs(((r.yawDegrees-r.frontHeading+540)%360)-180)).toBeLessThan(9);
  const a=r.yawDegrees*Math.PI/180,[x,,z]=r.position;
  for(const along of [-1.9,1.9])for(const across of [-.85,.85]){const xx=(x+along*Math.sin(a)+across*Math.cos(a))*100,zz=(z+along*Math.cos(a)-across*Math.sin(a))*100;
   expect(masks.some(({rings})=>inside(xx,zz,rings[0]!)&&!rings.slice(1).some(ring=>inside(xx,zz,ring)))).toBe(true);}
 }
 const a=slots[0]!.position,b=slots[1]!.position,d=Math.hypot(a[0]-b[0],a[2]-b[2]);expect(d).toBeGreaterThan(2.3);expect(d).toBeLessThan(3.2);
});
