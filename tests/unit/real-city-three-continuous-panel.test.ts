import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {sourcePoint} from "../../asset-packs/real-cities/perm/kondratovo/coords";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/surveyed-houses/three-continuous-east.json";
import {houseThreeContinuousEast} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/surveyed-houses/three-continuous-east";

const part=source.parts[0]!,prefix="kondratovo."+source.group+"."+part.id;
const center=(p:number[])=>sourcePoint(source.anchorTile[1]!,p[0]!/source.units,p[1]!/source.units,source.anchorTile[0]!);
const at=(s:string)=>prefix+".wall.0."+s;
function render(lod:"near"|"mid"|"far",mode:"archive"|"panorama"="panorama"){
 const d=new Survey(lod),facts=houseThreeContinuousEast.place(d,mode);
 const model=d.model(),ranges=model.meshes.flatMap(m=>(m.surfaces??[]).map(r=>({m,r})));
 const points=(key:string)=>ranges.filter(a=>a.r.part===key).flatMap(({m,r})=>Array.from({length:r.indexCount},(_,ix)=>{
  const j=m.indices[r.firstIndex+ix]!*3;return [m.positions[j]!,m.positions[j+1]!,m.positions[j+2]!] as const;
 }));
 return {facts,model,points,material:(key:string)=>ranges.find(a=>a.r.part===key)?.m.material};
}

describe("Kondratovo No. 3 continuous panel block",()=>{
 it("retains the connected 46-edge outline, archive roof and every mapped entrance position",()=>{
  expect(part.rings[0]).toHaveLength(46);
  expect(part.source).toHaveLength(2);
  expect(source.doors.map(a=>String(a.source[2])).sort()).toEqual(["78524","78525","78526","78527","78528","78530"]);
  for(const mode of ["panorama","archive"] as const){
   const {facts,points}=render("near",mode);
   expect(facts.renderedRoofMaxM).toBe(15);
   expect(facts.archiveRoofMaxM).toBe(15);
   expect(facts.anchoredDoors).toBe(6);
   for(const [x,y,z] of points(prefix+".roof")){
    expect(y).toBe(15);
    expect(part.rings[0]!.some(p=>{const [a,b]=center(p);return Math.hypot(x-a,z-b)<.00004;})).toBe(true);
   }
   for(const d of source.doors){
    const verts=points(at(d.edge+".entry."+d.source[2]+".leaf"));
    expect(verts.length).toBe(6);
    const [e,n]=center(d.point),ave=(a:0|2)=>verts.reduce((sum,p)=>sum+p[a]/verts.length,0);
    const ring=part.rings[0]!,a=center(ring[d.edge]!),b=center(ring[(d.edge+1)%ring.length]!);
    const ex=b[0]-a[0],nz=b[1]-a[1],length=Math.hypot(ex,nz),x=ave(0)-e,z=ave(2)-n;
    // The existing reveal moves the panel to the exterior of the wall if
    // the map pin is embedded in the masonry. It must not move along the wall.
    expect(Math.abs((x*ex+z*nz)/length)).toBeLessThan(.00004);
    expect(Math.abs((x*nz-z*ex)/length)).toBeLessThan(.26);
   }
  }
 });
 it("shows separate west and east projecting galleries, short flanked stair lights, and the painted south base",()=>{
  const {facts,points,material}=render("near");
  expect(facts.facadeObservations).toBe(8);
  expect(material(at("29.field"))).toBe("real-cities:panelConcrete");
  expect(material(at("29.paintedFoundation"))).toBe("real-cities:kondratovoThreeWeatheredGreen");
  expect(material(at("31.paintedFoundation"))).toBe("real-cities:chalk");
  expect(points(at("31.shortStairLight.0.casing"))).toHaveLength(6);
  expect(points(at("31.shortStairLight.3.casing"))).toHaveLength(6);
  expect(points(at("31.northCourtLoggia.1.casing"))).toHaveLength(0);
  expect(points(at("33.northCourtLoggia.1.casing"))).toHaveLength(36);
  expect(points(at("30.gableLoggia.3.casing"))).toHaveLength(36);
  expect(points(at("9.westLoggia.3.casing"))).toHaveLength(36);
  expect(points(at("27.southSteppedLoggia.2.casing"))).toHaveLength(36);
  const a=points(at("31.shortStairLight.0.casing")),b=points(at("31.roomPair.0.1.casing"));
  const mid=(q:typeof a)=>q.reduce((sum,v)=>sum+v[1]/q.length,0);
  expect(mid(a)).toBeGreaterThan(3.8);expect(mid(b)-mid(a)).toBeGreaterThan(.85);
 });
 it("keeps all gallery components within their owning wall widths and reduces to a lean Far shell",()=>{
  const owners=[[9,"westLoggia"],[30,"gableLoggia"],[33,"northCourtLoggia"],[37,"northCourtLoggia"],[41,"northCourtLoggia"],[45,"northCourtLoggia"],[4,"northCourtLoggia"],[27,"southSteppedLoggia"]] as const;
  const counts=[];
  for(const lod of ["near","mid","far"] as const){
   const {model,points}=render(lod);
   for(const [edge,id] of owners){
    const line=part.rings[0]!,a=center(line[edge]!),b=center(line[(edge+1)%line.length]!);
    const ex=b[0]-a[0],nz=b[1]-a[1],l=Math.hypot(ex,nz);
    for(let i=0;i<5;i++){
     const pane=points(at(edge+"."+id+"."+i+".casing"));
     expect(pane).not.toHaveLength(0);
     for(const [x,y,z] of pane){
      const u=((x-a[0])*ex+(z-a[1])*nz)/l;
      expect(u).toBeGreaterThanOrEqual(-.001);expect(u).toBeLessThanOrEqual(l+.001);
      expect(y).toBeGreaterThan(1.0);expect(y).toBeLessThan(14.85);
     }
    }
   }
   counts.push(model.meshes.reduce((sum,m)=>sum+m.indices.length/3,0));
  }
  expect(counts[0]).toBeGreaterThan(counts[1]!);
  expect(counts[1]).toBeGreaterThan(counts[2]!);
  expect(counts[2]).toBeLessThan(1650);
 });
});
