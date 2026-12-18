import {describe,expect,it} from "vitest";
import {Survey,type LOD} from "../../asset-packs/real-cities/construction/observed-model";
import {drawLowSouthRoofs,lowSouthRoofByGroup,lowSouthRoofCards,lowSouthRoofIds}
 from "../../asset-packs/real-cities/perm/kondratovo/chunks/area-low-south-roofs";
import seventeen from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/seventeen-low-hip.json";
import eleven from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/eleven-one-brick.json";
import four from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/four-south-dormers.json";
import fortySix from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/forty-six-light-roof.json";

type Mode="panorama"|"archive";
const sources=[seventeen,eleven,four,fortySix];
const build=(id:string,lod:LOD="near",mode:Mode="panorama")=>lowSouthRoofByGroup[id]!.card.build({lod,heightMode:mode});
const points=(m:ReturnType<Survey["model"]>,suffix:string)=>m.meshes.flatMap(mesh=>
  (mesh.surfaces??[]).filter(s=>s.part.endsWith(suffix)).flatMap(part=>
    Array.from({length:part.indexCount},(_,i)=>{const k=mesh.indices[part.firstIndex+i]!*3;
      return [mesh.positions[k]!,mesh.positions[k+1]!,mesh.positions[k+2]!] as const;})));
function planArea(v:ReturnType<typeof points>){
 let a=0;
 for(let i=0;i<v.length;i+=3){const [p,q,r]=[v[i]!,v[i+1]!,v[i+2]!];
  a+=Math.abs((q[0]-p[0])*(r[2]-p[2])-(r[0]-p[0])*(q[2]-p[2]))*.5;}
 return a;
}
describe("observed low southern roofs",()=>{
 it("keeps four independent exterior-only addresses",()=>{
   expect(lowSouthRoofIds).toEqual(sources.map(x=>x.group));
   expect(lowSouthRoofCards.map(c=>c.id)).toEqual(sources.map(x=>x.id));
   expect(lowSouthRoofByGroup["1580486774"]).toBeUndefined();
   expect(lowSouthRoofByGroup["1580486064"]).toBeUndefined();
   for(const lod of ["near","mid","far"] as const){
     const d=new Survey(lod);
     expect(drawLowSouthRoofs(d)).toEqual({lowSouthBuildings:4,lowSouthVolumes:7,
       lowSouthFacadeStations:7,lowSouthResidentialDoors:0});
     expect(d.model().meshes.every(m=>m.positions.every(Number.isFinite))).toBe(true);
   }
 });
 it("makes the low hip roof continuous over the source footprint and closes its upper end",()=>{
   const roof="kondratovo."+seventeen.group+"."+seventeen.group+".roof";
   for(const lod of ["near","mid","far"] as const){
     const a=build(seventeen.group,lod,"archive"),b=build(seventeen.group,lod);
     const ar=points(a,roof),br=points(b,roof),g=points(b,".shortGable");
     expect(Math.max(...ar.map(x=>x[1]))).toBe(6);
     expect(Math.max(...br.map(x=>x[1]))).toBeCloseTo(11.9,4);
     expect(Math.min(...br.map(x=>x[1]))).toBeCloseTo(7.1,4);
     expect(planArea(br)).toBeCloseTo(planArea(ar),3);
     expect(g).not.toHaveLength(0);
     expect(Math.max(...g.map(x=>x[1]))).toBeCloseTo(11.9,4);
     expect(Math.min(...g.map(x=>x[1]))).toBeGreaterThan(9.2);
     expect(points(a,".shortGable")).toHaveLength(0);
   }
 });
 it("uses supported metal seams and puts the dark panel inside the registered upper gable",()=>{
   const owner="kondratovo."+seventeen.group+"."+seventeen.group;
   for(const lod of ["near","mid","far"] as const){
    const a=build(seventeen.group,lod,"archive"),b=build(seventeen.group,lod);
    const roof=points(b,owner+".roof"),seam=points(b,owner+".standingSeam"),short=points(b,owner+".shortGable");
    const panel=points(b,owner+".upperHipPanel.blackField");
    expect(panel).toHaveLength(6);
    expect(points(a,owner+".upperHipPanel.blackField")).toHaveLength(0);
    expect(points(a,owner+".standingSeam")).toHaveLength(0);
    expect(Math.max(...panel.map(p=>p[1]))).toBeLessThan(Math.max(...short.map(p=>p[1])));
    expect(Math.min(...panel.map(p=>p[1]))).toBeGreaterThan(Math.min(...short.map(p=>p[1])));
    expect(seam.length>0).toBe(lod!=="far");
    const roofAt=(p:typeof roof[number])=>{
      const heights:number[]=[];
      for(let j=0;j<roof.length;j+=3){
       const a=roof[j]!,b=roof[j+1]!,c=roof[j+2]!,
        ux=b[0]-a[0],uz=b[2]-a[2],vx=c[0]-a[0],vz=c[2]-a[2],x=p[0]-a[0],z=p[2]-a[2],
        det=ux*vz-uz*vx;
       if(Math.abs(det)<1e-8)continue;
       const s=(x*vz-z*vx)/det,t=(ux*z-uz*x)/det;
       if(s>=-.00027&&t>=-.00027&&s+t<1.00027)heights.push(a[1]+(b[1]-a[1])*s+(c[1]-a[1])*t);
      }
      return heights;
    };
    // Both caps really meet the raised gable on its step line. At such a
    // vertex the seam must attach to one cap, not necessarily the first.
    for(const v of seam)expect(roofAt(v).some(y=>v[1]-y>=-.005&&v[1]-y<=.017)).toBe(true);
    const parts=b.meshes.flatMap(m=>m.surfaces??[]).map(s=>s.part),
     pair=parts.filter(p=>p.includes(".observedNorthPair.")),
     west=parts.filter(p=>p.includes(".observedWestSash."));
    expect(new Set(pair.map(x=>x.split(".observedNorthPair.")[1]?.split(".")[0])).size).toBe(2);
    expect(new Set(west.map(x=>x.split(".observedWestSash.")[1]?.split(".")[0])).size).toBe(2);
    expect(pair.every(x=>x.startsWith(owner+".wall.0.2."))).toBe(true);
    expect(west.every(x=>x.startsWith(owner+".wall.0.1."))).toBe(true);
    expect(parts.some(x=>x.startsWith(owner)&&/entry|lowerSilverSash/i.test(x))).toBe(false);
    expect(b.meshes.reduce((s,m)=>s+m.indices.length/3,0)).toBeLessThan(1400);
   }
 });
 it("does not claim a new roof form from single partly screened pictures",()=>{
   for(const [source,material] of [[eleven,"realcity.weatheredGreenRoof"],[fortySix,"realcity.fadedZincRoof"]] as const){
    const m=build(source.group);
    expect(m.meshes.some(mesh=>mesh.part===material)).toBe(true);
    expect(m.facts?.renderedRoofMaxM).toBe(6);
    expect(m.facts?.elevationEvidence).toBe("archive nominal; no survey-to-roof correction");
   }
   expect(build(four.group,"mid","archive").facts?.renderedRoofMaxM).toBe(6);
   expect(build(four.group,"mid").facts?.renderedRoofMaxM).toBe(9.12);
 });
});
