import { expect, it } from "vitest";
import { LIMITS, openVectorGeneration, owner, type Instance, type VectorMap, type XZ } from "@scenurgy/generation-pack";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";

const pt = (x: number, z: number): XZ => ({ x, z });
const west = { x: 0, z: 0 };
const adjacent = { x: 0, z: 1 };

/** @param skew - Independently drawn diagonal collector that narrows the
 * usable public route in a tapered block; not a rotated copy of the square.
 * @returns Normal World Editor controls, without a direct paving pin. */
function drawing(skew: boolean): VectorMap {
  return {
    version: 1, mode: "exterior", seed: skew ? 758 : 282,
    context: { region: "russia", era: "modern", density: 0, walkLeftDemand: 1, walkRightDemand: 1 },
    features: [
      { id: "Town", kind: "area", role: "settlement", points: [pt(0,0),pt(250,0),pt(250,220),pt(0,220)] },
      { id: "District-green", kind: "area", role: "field", context: { parkPaths: .76, cultivation: 0 },
        points: skew ? [pt(35,39),pt(105,39),pt(105,60.1),pt(35,90.4)]
          : [pt(38,39),pt(102,39),pt(106,81.4),pt(40,81)] },
      { id: "Town-square-street", kind: "line", role: "road", width: 10, points: [pt(19,33),pt(118,33)] },
      { id: "District-street", kind: "line", role: "road", width: skew ? 10 : 12,
        points: skew ? [pt(24,101),pt(119,60)] : [pt(19,88),pt(119,88)] },
    ],
  };
}

const spine = (i: Instance) => i.source === "District-green" && i.params?.layout === "park-spine";
const road = (i: Instance) => i.classId === "road";
const silent = (m: VectorMap) => ({...m, features:m.features.map(f=>f.id==="District-green"
  ? {...f,context:{...f.context,parkPaths:0}} : f)});
function world(i: Instance, x: number, z: number) {
  return pt(i.at.x + Math.cos(i.yaw)*x + Math.sin(i.yaw)*z,
    i.at.z - Math.sin(i.yaw)*x + Math.cos(i.yaw)*z);
}

for(const skew of [false,true])it("crosses the "+(skew?"oblique":"parallel")+" civic block on actual deck and sidewalk",async()=>{
  const map=drawing(skew), client=openVectorGeneration(map), empty=openVectorGeneration(silent(map));
  const results: unknown[]=[];
  for(const lod of [2,1,0] as const){
    const packet=await client.page({page:west,lod});
    const old=await empty.page({page:west,lod});
    const stamp={page:west,lod,epoch:1,revision:1};
    expect(packet.issues).toEqual([]);expect(old.issues).toEqual([]);
    expect(packetBytes(readPacket({result:packet,elapsedMs:0,stamp},stamp))).toBeLessThan(LIMITS.pageBytes);
    expect(old.instances.filter(road)).toEqual(packet.instances.filter(road));
    expect(old.instances.some(spine)).toBe(false);
    const paths=packet.instances.filter(spine), path=paths[0], mesh=path?.meshes[0];
    expect(paths).toHaveLength(1);
    if(!path||!mesh)throw Error("Missing urban pedestrian connection");
    expect(owner(path.at)).toEqual(west);
    expect(path.meshes).toHaveLength(1);
    expect(mesh.stock).toBe("gravel");
    expect(mesh.indices.length/3).toBe(144);
    expect(path.params?.width).toBe(skew?2.4:3.2);
    const hosts=packet.instances.filter(road);
    expect(hosts.map(i=>i.source).sort()).toEqual(["District-street","Town-square-street"]);
    const pavement=new SurfaceGrid(packet.bounds), footways=new SurfaceGrid(packet.bounds);
    for(const i of hosts)for(const m of i.meshes)Array.from(footways.add(i,m));
    Array.from(pavement.add(path,mesh));
    // Read each *emitted* top cross section from indexed native stock. The
    // test does not replay the planner's controls or use a separate path model.
    const rows=Array.from({length:25},(_,j)=>{
      const p=18*j, l=world(path,Number(mesh.positions[p]),Number(mesh.positions[p+2])),
        r=world(path,Number(mesh.positions[p+3]),Number(mesh.positions[p+5]));
      const middle=pt((l.x+r.x)/2,(l.z+r.z)/2);
      return {l,r,middle,y:path.at.y+Number(mesh.positions[p+1])};
    });
    /** @param j - Row index in the fixed 24-section native deck.
     * @returns The real row, or fails the fixture if the support is missing. */
    const rowAt = (j: number) => {
      const row = rows[j];
      if (!row) throw Error(`Missing native deck row ${String(j)}`);
      return row;
    };
    let count=0,length=0;
    for(const row of rows)expect(Math.hypot(row.l.x-row.r.x,row.l.z-row.r.z))
      .toBeCloseTo(skew?2.4:3.2,4);
    for(let n=1;n<rows.length;n++){
      const a=rowAt(n-1),b=rowAt(n);
      const along=Math.hypot(a.middle.x-b.middle.x,a.middle.z-b.middle.z);
      length+=along;
      expect(Math.abs(a.y-b.y)/along).toBeLessThan(.035);
      for(let j=1;j<=6;j++)for(const u of [.1,.5,.9]){
        const v=(j-.5)/6;
        const x=(a.l.x*(1-u)+a.r.x*u)*(1-v)+(b.l.x*(1-u)+b.r.x*u)*v;
        const z=(a.l.z*(1-u)+a.r.z*u)*(1-v)+(b.l.z*(1-u)+b.r.z*u)*v;
        const support=pavement.sample(x,z);
        expect(support?.kind).toBe("walk");expect(support?.y).toBeCloseTo(a.y*(1-v)+b.y*v,3);
        expect(footways.sample(x,z)?.kind).not.toBe("road");
        count++;
      }
    }
    expect(count).toBe(432);
    expect(length).toBeGreaterThan(32);
    expect(length).toBeLessThan(68);
    for(const [a,b] of [[rowAt(0),rowAt(1)],[rowAt(24),rowAt(23)]] as const){
      const offset=Math.hypot(a.middle.x-b.middle.x,a.middle.z-b.middle.z);
      const x=(a.middle.x-b.middle.x)/offset,z=(a.middle.z-b.middle.z)/offset;
      for(const u of [.13,.5,.87])for(const d of [.06,.26,.49]){
        const p=pt(a.l.x*(1-u)+a.r.x*u,a.l.z*(1-u)+a.r.z*u);
        const floor=footways.sample(p.x+d*x,p.z+d*z);
        expect(floor?.kind).toBe("walk");expect(floor?.y).toBeCloseTo(5.23,4);
      }
    }
    const mid=rowAt(12);
    expect(mid.y).toBeCloseTo(5.075,4);
    expect(pavement.sample(mid.l.x+(mid.l.x-mid.r.x)*2.1,mid.l.z+(mid.l.z-mid.r.z)*2.1)).toBeUndefined();
    results.push([path.id,path.at,path.yaw,path.params,path.meshes]);
  }
  expect(results[0]).toEqual(results[1]);expect(results[1]).toEqual(results[2]);
},35_000);

it("does not bypass missing sidewalks, a cross-site veto, or inherited permission alone",async()=>{
  const map=drawing(false), veto={id:"Protect-the-lawn-edge",kind:"area",role:"context",priority:4,
    context:{parkPaths:0},points:[pt(20,59.7),pt(115,59.7),pt(115,60.1),pt(20,60.1)]} as const;
  const cut={...veto,id:"Industrial-cut",context:{landUse:"industrial"}} as const;
  const inherited={...map,context:{...map.context,parkPaths:.76},features:map.features.map(f=>f.id==="District-green"
     ? {...f,context:{cultivation:0}} : f)};
  for(const mapEdit of [
    {...map,features:[...map.features,veto]},
    {...map,features:[...map.features,cut]},
    {...map,features:map.features.map(f=>f.id==="District-street"&&f.kind==="line"?{...f,width:5}:f)},
    inherited,
    {...map,features:map.features.map(f=>f.id==="District-green"&&f.kind==="area"
      ? {...f,points:[pt(5,39),pt(130,39),pt(136,81),pt(8,81)]}:f)},
    {...map,context:{...map.context,region:"american" as const}},
  ] as const){
    const packet=await openVectorGeneration(mapEdit).page({page:west,lod:1});
    expect(packet.issues).toEqual([]);
    expect(packet.instances.filter(road)).toHaveLength(2);
    expect(packet.instances.some(spine)).toBe(false);
  }
},30_000);

it("keeps a single whole route across the two signed owners, independent of observer order",async()=>{
  const original=drawing(false);
  const shifted={...original,features:original.features.map(f=>f.id!=="Town"&&f.kind!=="point"
    ? {...f,points:f.points.map(p=>pt(p.x,p.z+53))} : f)};
  const forward=openVectorGeneration(shifted), reversed=openVectorGeneration(shifted);
  const b=await forward.page({page:adjacent,lod:2});
  const a=await forward.page({page:west,lod:2});
  const a2=await reversed.page({page:west,lod:2});
  const b2=await reversed.page({page:adjacent,lod:2});
  for(const r of [a,b,a2,b2])expect(r.issues).toEqual([]);
  expect(a.instances.filter(spine)).toHaveLength(1);
  expect(a.instances.filter(spine)).toEqual(a2.instances.filter(spine));
  expect(b.instances.some(spine)).toBe(false);expect(b2.instances.some(spine)).toBe(false);
  expect(b.dependencies).toContainEqual(west);expect(b2.dependencies).toContainEqual(west);
  const route=a.instances.find(spine);
  if(!route)throw Error("Lost park-spine owner");
  const vertices=route.meshes[0]?.positions;
  expect(vertices?.some((z,i)=>i%3===2&&z+route.at.z>128)).toBe(true);
},20_000);

/** @param map - Admitted editor drawing with a field authorizing the spine.
 * @param intensity - Explicit local equipment intensity, not a global override.
 * @returns The same streets and land, with a different optional park programme. */
function programme(map: VectorMap, intensity: number): VectorMap {
  return {...map,features:map.features.map(f=>f.id==="District-green"
    ? {...f,context:{...f.context,parkPaths:intensity}} : f)};
}

for (const skew of [false,true]) it("reserves fitted rest places off the "+(skew?"oblique":"parallel")+" public passage", async()=>{
  const map = drawing(skew), plain = openVectorGeneration(programme(map,.80));
  const equipped = openVectorGeneration(programme(map,.94));
  const compare = (i: Instance) => i.source === "District-green" && i.id.includes(":rest:");
  const variants = new Set<string>();
  for (const lod of [2,1,0] as const) {
    const original = await plain.page({page:west,lod});
    const result = await equipped.page({page:west,lod});
    expect(original.issues).toEqual([]);expect(result.issues).toEqual([]);
    expect(original.instances.filter(road)).toEqual(result.instances.filter(road));
    expect(original.instances.filter(compare)).toEqual([]);
    const base=original.instances.find(spine), path=result.instances.find(spine);
    const stock=base?.meshes[0], mesh=path?.meshes[0];
    if (!base || !path || !stock || !mesh) throw Error("Missing park connection");
    expect(path.id).toBe(base.id);
    expect(path.at).toEqual(base.at);
    // Outer sections and their original sidewalk supports are byte-for-byte identical.
    for(const offset of [0,18*23]) expect(mesh.positions.slice(offset,offset+36))
      .toEqual(stock.positions.slice(offset,offset+36));
    expect(mesh.indices).toEqual(stock.indices);
    const furniture=result.instances.filter(compare);
    expect(furniture.filter(i=>i.classId==="bench")).toHaveLength(2);
    expect(furniture.filter(i=>i.classId==="litter-bin")).toHaveLength(2);
    expect(Math.sign(Number(path.params?.restFirst))).not.toBe(Math.sign(Number(path.params?.restSecond)));
    variants.add(JSON.stringify([path.id,path.params,furniture.map(i=>[i.id,i.at,i.yaw])]));
    const grid=new SurfaceGrid(result.bounds);
    Array.from(grid.add(path,mesh));
    for (const f of furniture) {
      expect(f.meshes.length).toBeGreaterThan(0);
      // Sample actual bottom vertices (those less than 10 mm above the
      // provider pivot); no guessed metadata box can satisfy the test.
      let contacts=0;
      for(const m of f.meshes)for(let k=0;k<m.positions.length;k+=3) {
        const y=Number(m.positions[k+1]);
        if(y<-.01 || y>.010) continue;
        const p=world(f,Number(m.positions[k]),Number(m.positions[k+2]));
        const floor=grid.sample(p.x,p.z);
        expect(floor?.kind).toBe("walk");
        expect(floor?.y).toBeCloseTo(f.at.y,3);
        contacts++;
      }
      expect(contacts).toBeGreaterThan(3);
    }
    const stamp={page:west,lod,epoch:1,revision:1};
    expect(packetBytes(readPacket({result,elapsedMs:0,stamp},stamp))).toBeLessThan(LIMITS.pageBytes);
  }
  expect(variants.size).toBe(1);
},35_000);

it("keeps off-line furniture and the original spine owner across a signed page seam",async()=>{
  const original=programme(drawing(false),.94);
  // Move two bays to opposite sides of the page boundary without moving
  // the terrain, owner grid, or position of either street mouth.
  const map={...original,features:original.features.map(f=>f.id!=="Town"&&f.kind!=="point"
    ? {...f,points:f.points.map(p=>pt(p.x,p.z+65))} : f)};
  const forward=openVectorGeneration(map), reversed=openVectorGeneration(map);
  const a=await forward.page({page:west,lod:2});
  const b=await forward.page({page:adjacent,lod:2});
  const b2=await reversed.page({page:adjacent,lod:2});
  const a2=await reversed.page({page:west,lod:2});
  const rest=(i: Instance)=>i.source==="District-green"&&i.id.includes(":rest:");
  for (const q of [a,b,a2,b2]) expect(q.issues).toEqual([]);
  expect(a.instances.filter(spine)).toHaveLength(1);
  expect(a.instances.filter(spine)).toEqual(a2.instances.filter(spine));
  expect(b.instances.some(spine)).toBe(false);
  expect(b.dependencies).toContainEqual(west);
  expect(a.instances.filter(rest)).toHaveLength(2);
  expect(b.instances.filter(rest)).toHaveLength(2);
  expect(a.instances.filter(rest)).toEqual(a2.instances.filter(rest));
  expect(b.instances.filter(rest)).toEqual(b2.instances.filter(rest));
},20_000);
