import {describe,expect,it} from "vitest";
import {Survey,type LOD} from "../../asset-packs/real-cities/construction/observed-model";
import {blueTowerPublicWitnesses,blueTowerRegisteredNorth,blueTowerRegisteredWest,blueTowerRetailFaces} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/surveyed-houses/blue-tower-public-front";
import {steppedWestFrontEdges,steppedWestStreetWitnesses} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/surveyed-houses/stepped-west-front";
import {houseTwoTwoBlueTower as tower} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/surveyed-houses/two-two-blue-tower";
import {houseTwoFourStepped as stepped} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/surveyed-houses/two-four-stepped";

const mains={tower:"2003425267",shop:"3908358660",stepped:"3908350440"};
const subjects=[[tower,"2003425807",[3,48,51]],[stepped,"3908350720",[27,30]]] as const;
type Owner=typeof subjects[number][0];
type Mode="archive"|"panorama";
function also(owner:Owner,lod:LOD="near",mode:Mode="panorama"){
 const d=new Survey(lod),facts=owner.place(d,mode),model=d.model();
 const surfaces=model.meshes.flatMap(m=>(m.surfaces??[]).map(r=>({
  ...r,material:m.material,
  vertices:()=>Array.from(m.indices.slice(r.firstIndex,r.firstIndex+r.indexCount)).flatMap(i=>
   [m.positions[i*3]!,m.positions[i*3+1]!,m.positions[i*3+2]!]),
 })));
 return {facts,surfaces,model};
}
type Data=ReturnType<typeof also>;
const face=(d:Data,part:string,edge:number)=>d.surfaces.filter(s=>s.part.includes("."+part+".wall.0."+edge+"."));
const has=(d:Data,part:string,edge:number,name:string)=>face(d,part,edge).some(s=>s.part.includes("."+name));
const extrema=(d:Data,part:string,edge:number,name:string)=>{
 const v=face(d,part,edge).filter(s=>s.part.includes("."+name)).flatMap(s=>s.vertices().filter((_,i)=>i%3===1));
 expect(v.length).toBeGreaterThan(0);
 return [Math.min(...v),Math.max(...v)] as const;
};
const geometry=(d:Data,suffix:string)=>d.surfaces.filter(r=>r.part.endsWith(suffix)).map(r=>[r.part,r.vertices()]);
const regionalTriangles=(d:Data)=>d.surfaces.reduce((n,r)=>n+(r.part.includes(".kama")?r.indexCount/3:0),0);

describe("photograph-backed house fronts on Kamskaya",()=>{
 it("preserves exact source outlines, roof vertices and mapped entrance counts at all LODs",()=>{
  for(const [owner,id,levels] of subjects){
   expect(owner.card.id).toBe("kondratovo-building-"+id);
   let roofs:ReturnType<typeof geometry>|undefined;
   let doors:number|undefined;
   for(const lod of ["near","mid","far"] as const){
    const archived=also(owner,lod,"archive"),actual=also(owner,lod),atRoof=geometry(actual,".roof");
    expect(atRoof).toEqual(geometry(archived,".roof"));
    expect(geometry(actual,".base")).toEqual(geometry(archived,".base"));
    roofs??=atRoof;doors??=actual.facts.sourceDoorAnchors;
    expect(atRoof).toEqual(roofs);
    expect(actual.facts.sourceDoorAnchors).toBe(doors);
    expect(actual.facts.anchoredDoors).toBe(archived.facts.anchoredDoors);
    const heights=[...new Set(actual.surfaces.filter(s=>s.part.endsWith(".roof")).flatMap(s=>s.vertices().filter((_,i)=>i%3===1)))].sort((a,b)=>a-b);
    expect(heights).toEqual(levels);
   }
  }
 });
 it("keeps the blue end on its own azimuth and limits the public store trim to its separate podium",()=>{
  const d=also(tower);
  expect(new Set(blueTowerPublicWitnesses).size).toBe(5);
  for(const e of blueTowerRegisteredNorth)expect(has(d,mains.tower,e,"kamaBlueEnd")).toBe(true);
  for(const e of blueTowerRegisteredWest){
   expect(has(d,mains.tower,e,"kamaWestPalePanel")).toBe(true);
   expect(has(d,mains.tower,e,"deepBlueVertical")).toBe(false);
  }
  expect(has(d,mains.tower,28,"deepBlueVertical")).toBe(true);
  for(const e of blueTowerRetailFaces)expect(has(d,mains.shop,e,"kamaPublicShop")).toBe(true);
  const mark=d.surfaces.filter(c=>c.part.includes("kamaPublicShop.letters."));
  expect(mark.length).toBeGreaterThan(24);
  expect(mark.every(r=>r.part.includes("."+mains.shop+".wall.0.8."))).toBe(true);
  expect(new Set(mark.map(r=>r.part.match(/glyph([0-5])\./)?.[1])).size).toBe(6);
  expect(extrema(d,mains.shop,8,"kamaPublicShop.letters")[1]).toBeLessThan(3);
  expect(has(d,mains.shop,8,"kamaPublicShop.entrySash")).toBe(true);
 });
 it("only replaces confirmed west wall rhythm and does not paint across the stair windows",()=>{
  const d=also(stepped);
  expect(new Set(steppedWestStreetWitnesses).size).toBe(4);
  for(const e of steppedWestFrontEdges)expect(has(d,mains.stepped,e,"kamaWestPlaster")).toBe(true);
  const blue=[...steppedWestFrontEdges].filter(e=>has(d,mains.stepped,e,"kamaWestBlueLowerBand"));
  expect(blue).toEqual([1,3,5]);
  for(const e of [5,9])for(let row=1;row<=8;row++){
   const [,hi]=extrema(d,mains.stepped,e,"kamaWestRiserToken."+row);
   const [lo]=extrema(d,mains.stepped,e,"kamaWestStairWindow."+row);
   expect(hi).toBeLessThan(lo-.08);
  }
  expect(has(d,mains.stepped,15,"kamaWestPlaster")).toBe(false);
  expect(has(d,mains.stepped,19,"wingOpening")).toBe(true);
 });
 it("keeps both recognizable fronts at Far without retaining the Near geometry cost",()=>{
  for(const [owner] of subjects){
   const near=also(owner),mid=also(owner,"mid"),far=also(owner,"far");
   expect(regionalTriangles(near)).toBeGreaterThan(regionalTriangles(mid));
   expect(regionalTriangles(mid)).toBeGreaterThan(regionalTriangles(far)*1.5);
   expect(regionalTriangles(far)).toBeGreaterThan(0);
   expect(near.model.meshes.every(m=>!m.emission&&!m.surfaceMap&&m.positions.every(Number.isFinite))).toBe(true);
  }
 });
});
