import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {shopThreeAGreen} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/shop-three-a-green";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/shop-three-a-green.json";
import {sourcePoint} from "../../asset-packs/real-cities/perm/kondratovo/coords";

const name="kondratovo.105879489.105879489";
const edge=(i:number,key:string)=>name+".wall.0."+i+"."+key;
const poly=source.parts[0]!.rings[0]!.map(p=>sourcePoint(source.anchorTile[1]!,p[0]!/source.units,p[1]!/source.units,source.anchorTile[0]!));
function build(lod:"near"|"mid"|"far",mode:"panorama"|"archive"){
 const s=new Survey(lod),f=shopThreeAGreen.place(s,mode),m=s.model();
 const refs=m.meshes.flatMap(n=>(n.surfaces??[]).map(r=>({n,r})));
 const points=(key:string)=>refs.filter(a=>a.r.part===key).flatMap(({n,r})=>Array.from({length:r.indexCount},(_,ix)=>{
  const t=n.indices[r.firstIndex+ix]!*3;return [n.positions[t]!,n.positions[t+1]!,n.positions[t+2]!] as const;
 }));
 return {f,points,refs,tri:m.meshes.reduce((sum,n)=>sum+n.indices.length/3,0)};
}
const ys=(p:ReadonlyArray<readonly [number,number,number]>)=>[Math.min(...p.map(v=>v[1])),Math.max(...p.map(v=>v[1]))] as const;
describe("Kultura green-band market, one closed cadastral owner",()=>{
 it("keeps all 29 outline vertices and 3 m in Archive, exposing the 4.5 m photo estimate only as a select mode",()=>{
  expect(poly).toHaveLength(29);expect(source.doors).toHaveLength(0);
  for(const [mode,y] of [["archive",3],["panorama",4.5]] as const){
   const {f,points}=build("near",mode);
   expect(f.archiveRoofMaxM).toBe(3);expect(f.renderedRoofMaxM).toBe(y);
   expect(f.sourceVolumes).toBe(1);expect(f.anchoredDoors).toBe(0);
   expect(f.facadeObservations).toBe(4);
   const p=points(name+".roof");
   expect(p.length).toBeGreaterThan(0);
   for(const [x,roof,z] of p){
    expect(roof).toBe(y);expect(poly.some(([a,b])=>Math.hypot(a-x,b-z)<.00004)).toBe(true);
   }
   expect(shopThreeAGreen.card.build({lod:"near",heightMode:mode}).facts?.renderedRoofMaxM).toBe(y);
  }
 });
 it("makes the new curb-side face continuous, with grounded posts and an opaque roll-up well away from display glazing",()=>{
  const sizes=[];
  for(const lod of ["near","mid","far"] as const){
   const {points,refs,f,tri}=build(lod,"panorama");
   expect(f.anchoredDoors).toBe(0);
   const post=points(edge(26,"eastPorticoUpright.0"));
   expect(ys(post)[0]).toBe(0);expect(ys(post)[1]).toBeGreaterThan(3.77);
   if(lod!=="far"){
    const soffit=points(edge(26,"eastPorticoBand.soffit"));
    expect(ys(soffit)[0]).toBeLessThan(ys(post)[1]);
   }
   const shut=points(edge(28,"closedRollup")),display=points(edge(28,"greenBandDisplay.0.pane.0"));
   expect(shut).toHaveLength(6);expect(display).toHaveLength(6);
   // Edge 28 runs westward. The opaque steel and the glazing occupy
   // disjoint metres of the exact source start-to-end span.
   expect(Math.min(...shut.map(v=>v[0]))-Math.max(...display.map(v=>v[0]))).toBeGreaterThan(4);
   const venue=points(edge(0,"paleVestibuleGlazing.pane.0"));expect(venue).toHaveLength(6);
   expect(ys(venue)[0]).toBeLessThan(.30);expect(ys(venue)[1]).toBeGreaterThan(3);
   expect(refs.some(a=>a.r.part.includes(".entry."))).toBe(false);
   sizes.push(tri);
  }
  expect(sizes[0]).toBeGreaterThan(sizes[1]!);expect(sizes[1]).toBeGreaterThan(sizes[2]!);expect(sizes[2]).toBeLessThan(480);
 });
});
