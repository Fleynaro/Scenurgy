import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {centralSlobodskayaHouses as houses} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-slobodskaya";
import {upperSlobodskayaEvidence as receipt} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-slobodskaya/upper-slobodskaya-evidence";
import {placeReviewedCentralPublicFront} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-slobodskaya/reviewed-street-front";
import {centralPublicVergesSource as street,centralPublicVergeCells as cells,drawCentralPublicVerges as verge} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-public-verges";
import road from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-slobodskaya/source.json";
const parts=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces?.map(r=>r.part)??[]);
const asphalt=Object.values(road.triangles).flat();
const covered=(x:number,z:number)=>asphalt.some(t=>{
 const s=t.map((a,i)=>{const b=t[(i+1)%3]!;return (b[0]!-a[0]!)*(z*1000-a[1]!)-(b[1]!-a[1]!)*(x*1000-a[0]!);});
 return s.every(v=>v>0)||s.every(v=>v<0);
});
describe("Three previously unreviewed cottage street faces",()=>{
 it("preserves source owners and leaves the orchard-hidden ground entry unclaimed",()=>{
  const tags={1580397554:"observedAtticOpen",1580402654:"entrancePodium",1580413264:"observedGarageDoor"} as const;
  expect(Object.keys(receipt).sort()).toEqual(Object.keys(tags).sort());
  for(const [id,p] of Object.entries(receipt)){
   const n=new Survey("near"),f=new Survey("far"),raw=new Survey("near"),owner=houses[id as keyof typeof houses];
   const a=placeReviewedCentralPublicFront(n,id,owner),old=owner.place(raw,"archive");placeReviewedCentralPublicFront(f,id,owner);
   expect(p.photo).toHaveLength(2);expect(a.maxHeightM).toBe(old.maxHeightM);expect(a.sourceVolumes).toBe(old.sourceVolumes);
   expect(parts(n).some(q=>q.startsWith(`reviewed${id}.`)&&q.includes(tags[Number(id) as keyof typeof tags]))).toBe(true);
   expect(parts(f).some(q=>q.startsWith(`reviewed${id}.`)&&q.includes("hipOrPitch"))).toBe(true);
   expect(parts(raw).some(q=>q.startsWith(`reviewed${id}.`))).toBe(false);
   if(id==="1580397554")expect(parts(n).some(q=>q.startsWith(`reviewed${id}.`)&&q.includes("Entry"))).toBe(false);
  }
 });
 it("inserts only the one observed driveway through a gap in its otherwise retained fence, never over the roadway",()=>{
  const a=street.upperApproach;expect(a.basis).toContain("fence_a:666");expect(a.photo).toHaveLength(2);expect(cells).toContain(a.cell);
  const v=new Survey("near"),other=new Survey("near"),overview=new Survey("far");verge(v,a.cell);verge(other,"x6-z-5");verge(overview,a.cell,true);
  expect(parts(v).some(k=>k.includes("upperObservedDriveway.apron"))).toBe(true);
  expect(parts(other).some(k=>k.includes("upperObservedDriveway"))).toBe(false);
  expect(parts(overview).some(k=>k.includes("upperObservedDriveway"))).toBe(false);
  for(const tri of a.apron){
   const x=tri.reduce((n,v)=>n+v[0]!,0)/3,z=tri.reduce((n,v)=>n+v[1]!,0)/3; expect(covered(x,z)).toBe(false);
  }
  const segments=Object.values(street.blocks).flat().filter(p=>p.key.startsWith("upperSlobWest"));expect(segments).toHaveLength(2);
  expect(segments.every(p=>p.basis.endsWith(":666"))).toBe(true);
  for(const side of [-1,1]){
   const u=side*(a.width*.5+.20),x=a.gate[0]!-a.outward[1]!*u,z=a.gate[1]!+a.outward[0]!*u;
   const distance=segments.flatMap(v=>v.rings.flatMap(ring=>ring.map((A,i)=>{
    const B=ring[(i+1)%ring.length]!,ax=A[0]!/100,az=A[1]!/100,dx=B[0]!/100-ax,dz=B[1]!/100-az;
    const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/Math.max(1e-8,dx*dx+dz*dz)));
    return Math.hypot(x-ax-dx*t,z-az-dz*t);
   })));
   expect(Math.min(...distance)).toBeLessThan(.18);
  }
 });
});
