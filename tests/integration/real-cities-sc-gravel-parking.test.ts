import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {scShoulderParkingSlots,drawScGravelBay} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/drafts-south-central/streets/public-shoulder-parking";
import {buildSurfaces} from "../../asset-packs/real-cities/perm/kondratovo/street-surface";
import {archiveDistrict} from "../../asset-packs/real-cities/perm/kondratovo/area/draw";
import {survey} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/streets/survey";
import cell from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x0-z-3.json";
import type {AreaTile} from "../../asset-packs/real-cities/perm/kondratovo/area/types";
type P=readonly[number,number];
const orient=(a:P,b:P,c:P)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
function face(p:readonly P[],q:P){const v=p.map((a,i)=>orient(a,p[(i+1)%p.length]!,q));return Math.min(...v)>=-1e-4||Math.max(...v)<=1e-4;}
function overlap(a:readonly P[],b:readonly P[]){
 for(const p of [a,b])for(const [i,t] of p.entries()){const u=p[(i+1)%p.length]!,project=(v:P)=>v[0]*(u[1]-t[1])-v[1]*(u[0]-t[0]),A=a.map(project),B=b.map(project);
  if(Math.max(...A)<Math.min(...B)+1e-6||Math.max(...B)<Math.min(...A)+1e-6)return false;}
 return true;
}
describe("SC 645728 | public photo-derived gravel pull-off, no guessed cars",()=>{
 it("locates two witnesses independently of the single source parking point, with actual individual headings",()=>{
  const [a,b]=scShoulderParkingSlots;expect(new Set(scShoulderParkingSlots.map(p=>p.id)).size).toBe(2);
  for(const p of scShoulderParkingSlots){expect(new Set(p.source).size).toBe(4);expect(p.sourceAreaId).toBe("645728");expect(p.sourceLayer).toBe("parking_p");expect(p.autoPlace).toBe(false);expect(p.residualM).toBeLessThan(.95);}
  expect(Math.abs(a!.yawDegrees-b!.yawDegrees)).toBeGreaterThan(15);expect(Math.abs(a!.position[2]-b!.position[2])).toBeGreaterThan(4);
 });
 it("fits each parked footprint in the unpainted area without covering existing roads, walks or lawns",()=>{
  const draw=new Survey("near");drawScGravelBay(draw);const ground:P[][]=[];
  for(const m of draw.model().meshes){expect(m.part).not.toMatch(/car|vehicle|paint/i);for(let j=0;j<m.indices.length;j+=3){ground.push([0,1,2].map(d=>{const k=m.indices[j+d]!*3;return [m.positions[k]!,m.positions[k+2]!] as const;}));}}
  const envelopes=scShoulderParkingSlots.map(p=>{const [x,,z]=p.position,a=p.yawDegrees*Math.PI/180;return [[2.1,.86],[-2.1,.86],[-2.1,-.86],[2.1,-.86]].map(([u,v])=>[x+Math.sin(a)*u!+Math.cos(a)*v!,z+Math.cos(a)*u!-Math.sin(a)*v!] as const);});
  for(const corners of envelopes)for(const p of corners)expect(ground.some(t=>face(t,p))).toBe(true);expect(overlap(envelopes[0]!,envelopes[1]!)).toBe(false);
  const base=[...buildSurfaces(survey,undefined,"near").meshes,...archiveDistrict(cell.tiles as unknown as AreaTile[],new Set(),false,undefined,false,true).meshes];
  let total=0;for(const m of base){for(let j=0;j<m.indices.length;j+=3){const ii=[0,1,2].map(d=>m.indices[j+d]!*3);if(ii.some(k=>m.positions[k+1]!>.49))continue;
   const t=ii.map(k=>[m.positions[k]!,m.positions[k+2]!] as const);if(t.every(v=>v[0]<57)||t.every(v=>v[0]>70)||t.every(v=>v[1]<-249)||t.every(v=>v[1]>-228)||Math.abs(orient(t[0]!,t[1]!,t[2]!))<.00005)continue;
   total++;if(ground.some(p=>overlap(p,t))||envelopes.some(p=>overlap(p,t)))throw Error("Parking area overlaps native surface "+m.part);
  }}
  expect(total).toBeGreaterThan(12);
 });
});
