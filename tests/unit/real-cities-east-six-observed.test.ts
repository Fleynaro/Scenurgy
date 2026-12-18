import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {sourcePoint} from "../../asset-packs/real-cities/perm/kondratovo/coords";
import {houseEastSix} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/surveyed-houses/east-six";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/surveyed-houses/east-six.json";
const lods=["near","mid","far"] as const;
const shape=source.parts[0]!,ring=shape.rings[0]!;
const at=([x,z]:number[])=>sourcePoint(source.anchorTile[1]!,x!/source.units,z!/source.units,source.anchorTile[0]!);
const ringPoints=ring.map(at);
const counts=(tags:readonly string[],needle:string,end="")=>new Set(tags.filter(n=>n.includes(needle)&&n.endsWith(end))).size;
function draw(lod:typeof lods[number],mode:"panorama"|"archive"="panorama"){
  const s=new Survey(lod),f=houseEastSix.place(s,mode),meshes=s.model().meshes,
    tags=meshes.flatMap(m=>(m.surfaces??[]).map(r=>String(r.part)));
  const vertices=(part:string)=>meshes.flatMap(m=>(m.surfaces??[]).filter(r=>r.part===part)
    .flatMap(r=>Array.from({length:r.indexCount},(_,i)=>{
      const v=m.indices[i+r.firstIndex]!*3;return [m.positions[v]!,m.positions[v+1]!,m.positions[v+2]!] as const;
    })));
  const name=(p:string)=>"kondratovo."+source.group+"."+shape.id+"."+p;
  return {f,meshes,tags,name,vertices,triangles:meshes.reduce((acc,m)=>acc+m.indices.length/3,0)};
}

describe("Observed No. 6 precast elevations",()=>{
  it.each(lods)("preserves its mapped plan, source roof and all eight original entry leaves on %s",lod=>{
    const d=draw(lod),archive=draw(lod,"archive");
    expect(d.f.anchoredDoors).toBe(8);
    expect(d.f.archiveRoofMaxM).toBe(15);
    expect(d.f.renderedRoofMaxM).toBe(15);
    for(const door of source.doors){
      const tag=d.name("wall.0."+door.edge+".entry."+door.source[2]+".leaf");
      expect(d.vertices(tag)).toEqual(archive.vertices(tag));
      expect(d.vertices(tag)).toHaveLength(6);
    }
    for(const [role,y] of [["base",0],["roof",15]] as const){
      const v=d.vertices(d.name(role));expect(v).toEqual(archive.vertices(archive.name(role)));
      expect(v).toHaveLength(shape.roof.length);
      expect(v.every(([x,h,z])=>h===y&&ringPoints.some(([a,b])=>Math.hypot(x-a,z-b)<.00008))).toBe(true);
    }
  });
  it.each(lods)("retains sparse street stacks, paired courtyard bays and eight staggered staircase banks on %s",lod=>{
    const d=draw(lod),street=[14,19,23,27,31,35],court=[4,45,49,53,57,61,65],doors=[2,6,43,47,51,55,59,63];
    expect(counts(d.tags,".sixStreetStack.",".apron")).toBe(24);
    expect(counts(d.tags,".sixCourtLoggia.",".apron")).toBe(56);
    expect(counts(d.tags,".sixEndStack.",".apron")).toBe(8);
    for(const e of street)expect(counts(d.tags,".wall.0."+e+".sixStreetStack.",".apron")).toBe(4);
    for(const e of court)expect(counts(d.tags,".wall.0."+e+".sixCourtLoggia.",".apron")).toBe(8);
    for(const e of doors)expect(counts(d.tags,".wall.0."+e+".sixStairLight.",".pane.0")).toBe(4);
    expect(counts(d.tags,".wall.0.37.sixStreetLight.",".pane.0")).toBe(30);
    expect(d.meshes.find(m=>m.surfaces?.some(s=>s.part===d.name("wall.0.12.field")))?.stock).toBe("concrete");
    const yellow=d.meshes.find(m=>m.material==="real-cities:mustardPanel");
    expect(yellow?.surfaces?.map(s=>s.part)).toEqual([d.name("wall.0.14.sixStreetStack.3.apron")]);
    expect(d.tags.some(p=>p.endsWith(".wall.0.19.sixStreetStack.1.backLight.pane.0"))).toBe(true);
    expect(d.tags.some(p=>p.endsWith(".wall.0.19.sixStreetStack.1.pane.0"))).toBe(false);
  });
  it("joins the north conduit where the original footprint steps out, including the tile join",()=>{
    const d=draw("near"),n=ring.length;
    const edge=(e:number)=>d.vertices(d.name("wall.0."+e+".sixCourtMetalService"))
      .filter(v=>Math.abs(v[1]-3.338)<.00001);
    for(const cur of [0,1,2,3,4,5,...Array.from({length:23},(_,i)=>43+i)]){
      const a=edge(cur),b=edge((cur+1)%n);
      expect(a).toHaveLength(3);
      expect(b).toHaveLength(3);
      expect(a.some(([x,,z])=>b.some(([u,,v])=>Math.hypot(x-u,z-v)<.00008))).toBe(true);
    }
    expect(edge(37)).toHaveLength(0);
  });
  it("keeps attached native projections near the wall, and uses fewer indices at distance",()=>{
    const [near,mid,far]=lods.map(l=>draw(l)) as [ReturnType<typeof draw>,ReturnType<typeof draw>,ReturnType<typeof draw>];
    for(const d of [near,mid])for(const [e,p] of [[14,"sixStreetStack.3.apron"],[45,"sixCourtLoggia.0.2.apron"],[40,"sixEndStack.2.apron"]] as const){
      const [x,z]=ringPoints[e]!,[a,b]=ringPoints[e+1]!,l=Math.hypot(a-x,b-z);
      const offsets=d.vertices(d.name("wall.0."+e+"."+p)).map(([i,,j])=>((i-x)*(b-z)-(j-z)*(a-x))/l);
      expect(Math.min(...offsets)).toBeCloseTo(0,4);
      expect(Math.max(...offsets)).toBeGreaterThan(.30);
      expect(Math.max(...offsets)).toBeLessThan(.45);
    }
    expect(counts(near.tags,".sixCourtJoinedGlass.")).toBe(0);
    expect(counts(far.tags,".sixCourtJoinedGlass.")).toBe(28);
    expect(counts(far.tags,".sixCourtMetalService")).toBe(0);
    expect(counts(far.tags,".sixPanelBed.")).toBe(0);
    expect(far.triangles).toBeLessThan(1400);
    expect(near.triangles).toBeGreaterThan(mid.triangles);
    expect(mid.triangles).toBeGreaterThan(far.triangles);
    expect(far.triangles).toBeLessThan(near.triangles*.40);
    expect(counts(draw("near","archive").tags,".sixStreetStack.")).toBe(0);
  });
});
