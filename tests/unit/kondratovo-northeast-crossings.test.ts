import adjacentCell from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x2-z2.json";
import originalCell from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x2-z1.json";
import {it,expect,describe} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {northeastCrossings as sites,northeastCrossingCells as cells,drawNortheastRecordedCrossings as draw,northeastCrossingAxisIds as ids} from "../../asset-packs/real-cities/perm/kondratovo/chunks/northeast-kamskaya-crossings";
const triangleArea=(s:Survey,k?:string)=>{
 let ar=0;for(const m of s.model().meshes){const v=m.positions,ix=m.indices;for(let i=0;i<ix.length;i+=3){
 const a=ix[i]!*3,b=ix[i+1]!*3,c=ix[i+2]!*3;
 if(k){const parts=/^x(-?\d+)-z(-?\d+)$/.exec(k)!;
 for(const at of [a,b,c]){expect(v[at]!).toBeGreaterThanOrEqual(Number(parts[1])*96-1e-4);expect(v[at]!).toBeLessThanOrEqual((Number(parts[1])+1)*96+1e-4);
 expect(v[at+2]!).toBeGreaterThanOrEqual(Number(parts[2])*96-1e-4);expect(v[at+2]!).toBeLessThanOrEqual((Number(parts[2])+1)*96+1e-4);}}
 ar+=Math.abs((v[b]!-v[a]!)*(v[c+2]!-v[a+2]!)-(v[b+2]!-v[a+2]!)*(v[c]!-v[a]!))/2;
 }}return ar;
};
describe("Kamskaya observed public road paint",()=>{
 it("replaces only two photo-confirmed crossing axes and distinguishes counted from inferred bands",()=>{
  expect([...ids].sort()).toEqual(["4948630","4954355"]);expect(sites.map(s=>s.countConfidence)).toEqual(["resolved","inferred-spacing"]);
  expect(new Set(sites.map(s=>s.roadId))).toEqual(new Set(["13565979"]));expect(sites.every(s=>s.witness.length>=2)).toBe(true);
 });
 it("keeps all north paint on the original asphalt and leaves the connected east/west footway surfaces clear",()=>{
  const north=sites[0],a=north.axis[0],b=north.axis[1],l=Math.hypot(b[0]-a[0],b[1]-a[1]);
  const axis=[(b[0]-a[0])/l,(b[1]-a[1])/l] as const;
  const uv=(a:readonly number[])=>a[0]!*axis[0]+a[1]!*axis[1];
  const street=[...originalCell.tiles,...adjacentCell.tiles].flatMap(x=>x.streets as {id:string;kind:string;lines?:number[][][]}[]);
  const road=street.filter(f=>f.id===north.roadId&&f.kind==="road").flatMap(f=>("lines" in f?f.lines:undefined)??[]);
  const sidewalkRange=(id:string)=>{const span:number[]=[];
   for(const f of street.filter(f=>f.id===id&&f.kind==="walk")){
    for(const line of ("lines" in f?f.lines:undefined)??[])for(let i=1;i<line.length;i++){
     const a=line[i-1]!,b=line[i]!,dx=(b[0]!-a[0]!)/100,dz=(b[1]!-a[1]!)/100,L=Math.hypot(dx,dz);
     for(const p of [a,b])for(const side of [-.8,.8])span.push(uv([p[0]!/100-side*dz/L,p[1]!/100+side*dx/L]));
    }}
   expect(span.length).toBeGreaterThan(0);return span;
  };
  const maxWest=Math.max(...sidewalkRange("10074356")),minEast=Math.min(...sidewalkRange("1705080"));
  function asphaltOffset(x:number,z:number){
   let nearest=Infinity;for(const line of road)for(let i=1;i<line.length;i++){
    const a=line[i-1]!,b=line[i]!,ax=a[0]!/100,az=a[1]!/100,dx=(b[0]!-a[0]!)/100,dz=(b[1]!-a[1]!)/100,t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz)));
    nearest=Math.min(nearest,Math.hypot(x-ax-t*dx,z-az-t*dz));}
   return nearest;
  }
  const whole=new Survey("near");draw(whole);let checked=0;
  for(const mesh of whole.model().meshes)for(const r of mesh.surfaces??[])if(r.part.startsWith("kondratovo.ne.cross4954355.")){
   for(let j=r.firstIndex;j<r.firstIndex+r.indexCount;j++){
    const k=3*mesh.indices[j]!,x=mesh.positions[k]!,z=mesh.positions[k+2]!;
    expect(uv([x,z])-maxWest).toBeGreaterThan(.40);expect(minEast-uv([x,z])).toBeGreaterThan(.07);
    expect(asphaltOffset(x,z)).toBeLessThan(3.7-.16);checked++;
   }}
  expect(checked).toBe(13*6);
 });
 it("conserves painted area across both gameplay cells in all LODs, without duplicate faces or missing halves",()=>{
  expect([...cells].sort()).toEqual(["x2-z1","x2-z2"]);
  const physicalArea=sites.reduce((v,s)=>v+s.bands*s.barWidth*s.depth,0);
  for(const lod of ["near","mid","far"] as const){
   const whole=new Survey(lod);expect(draw(whole)).toBe(26);expect(triangleArea(whole)).toBeCloseTo(physicalArea,3);
   let split=0;for(const c of cells){const d=new Survey(lod);draw(d,c);split+=triangleArea(d,c);}
   expect(split).toBeCloseTo(triangleArea(whole),3);const empty=new Survey(lod);expect(draw(empty,"x3-z2")).toBe(0);
  }
 });
});