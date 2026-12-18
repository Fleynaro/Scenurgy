import {geoPoint} from "../../asset-packs/real-cities/perm/kondratovo/coords";
import {it,expect} from "vitest";
import {owner} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/rough-nw/g1580607134";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import p from "../../asset-packs/real-cities/perm/kondratovo/source/northwest-sports-hall-profile.json";
import r from "../../asset-packs/real-cities/perm/kondratovo/source/northwest-exterior-receipts.json";
it("preserves the independent 9m archive, low west annex and entrance drum; only courtyard side receives the verified step and bands",()=>{
 const ref=new Survey("near");owner.place(ref,"archive");const all=ref.model().meshes;
 expect(Math.max(...all.flatMap(m=>Array.from(m.positions).filter((_,i)=>i%3===1)))).toBeCloseTo(9);
 expect(all.every(m=>m.surfaces?.every(s=>!s.part.includes("northBlue")))).toBe(true);
 for(const l of ["near","mid","far"] as const){const s=new Survey(l),facts=owner.place(s,"panorama"),m=s.model().meshes;
  const surfaces=m.flatMap(g=>g.surfaces??[]);expect(surfaces.some(s=>s.part.endsWith(".northMidBlue"))).toBe(true);expect(surfaces.some(s=>s.part.includes("drumCladding"))).toBe(true);
  expect(facts.maxHeightM).toBe(15.10);const aboveRoof=m.flatMap(g=>Array.from({length:g.positions.length/3},(_,i)=>[g.positions[i*3]!,g.positions[i*3+1]!,g.positions[i*3+2]!]).filter(a=>a[1]!>13.62));
  expect(aboveRoof.length).toBeGreaterThan(0);expect(aboveRoof.every(([x,y,z])=>x!>-164&&x!< -148&&z!>120&&z!<126&&y!<15.11)).toBe(true);
  const materials=m.filter(x=>x.surfaces?.some(y=>y.part.includes("northMidBlue"))).map(x=>x.material);expect(materials).toEqual(["real-cities:blue"]);}
 expect(p.reference.every(v=>r["1580607134"].stationIds.includes(v.station))).toBe(true);
});

it("reconstructs the stepped roofline from matched public-road pixel rays rather than using a guessed uniform archive height",()=>{
 // Vertical projection in an ordinary perspective crop: normalise the pixel in
 // the calibrated rectilinear image, undo pitch, multiply by horizontal camera depth.
 const rad=Math.PI/180,f=p.resolution[0]!/2/Math.tan(p.horizontalFov*rad/2),cp=Math.cos(p.pitch*rad),sp=Math.sin(p.pitch*rad);
 const heights={low:[] as number[],raised:[] as number[]};
 for(const w of p.reference){const o=geoPoint(w.lon,w.lat),ay=w.yaw*rad;
  for(const key of ["low","raised"]as const){const pix=key==="low"?w.lowSourceCornerPx:w.raisedOuterPx;if(!pix)continue;
   const q=p.corners[key],dx=q[0]!-o[0],dz=q[1]!-o[1],forward=dx*Math.sin(ay)+dz*Math.cos(ay),side=dx*Math.cos(ay)-dz*Math.sin(ay);
   const v=(p.resolution[1]!/2-pix[1]!)/f,t=(sp+v*cp)/(cp-v*sp),rise=forward*t,depth=forward*cp+rise*sp;
   const horizontal=p.resolution[0]!/2+f*side/depth;
   expect(Math.abs(horizontal-pix[0]!)).toBeLessThan(3);heights[key].push(p.cameraHeightMApprox+rise);
  }
 }
 expect(heights.low).toHaveLength(3);expect(heights.raised).toHaveLength(2);
 for(const h of heights.low)expect(Math.abs(h-p.upperHallM)).toBeLessThan(.65);
 for(const h of heights.raised)expect(Math.abs(h-p.roofScreenM)).toBeLessThan(.55);
});
