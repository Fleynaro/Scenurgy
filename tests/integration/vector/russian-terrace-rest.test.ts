import {
  openVectorGeneration, LIMITS, owner, type Instance, type Page, type XZ, type Lod, type VectorMap,
} from "@scenurgy/generation-pack";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { expect, it } from "vitest";

const loop = (a: number, b: number, c: number, d: number) =>
  [{ x: a, z: b }, { x: c, z: b }, { x: c, z: d }, { x: a, z: d }];

/** A dense residential overlay above a hand-drawn Russian foothill town;
 * no artificial terrain sampler or per-address provider overrides. */
function hillside(seed: number, relief = 1, width = 15): VectorMap {
  return {
    seed, version: 1, mode: "exterior",
    context: { region: "russia", era: "modern", urbanDetail: 0.85, warmth: 0.46,
      cost: 0.39, density: 0.42, urbanRelief: relief },
    features: [
      { id: "Kama", kind: "area", role: "city", points: loop(-322, -317, 337, 345) },
      { id: "Hill-district", kind: "area", role: "context", points: loop(-272, -275, 291, 294),
        context: { density: 0.73, centrality: 0.44 } },
      { id: "North-road", kind: "line", role: "road", width,
        points: [{ x: -317, z: 41 }, { x: 312, z: 41 }] },
    ],
  };
}

function world(i: Instance, x: number, z: number) {
  const c = Math.cos(i.yaw), s = Math.sin(i.yaw);
  return { x: i.at.x + c * x + s * z, z: i.at.z - s * x + c * z };
}

async function native(map: VectorMap, pages: readonly Page[], lod: Lod) {
  const gen = openVectorGeneration(map), rows = new Map<string, Instance>();
  for (const page of pages) {
    const result = await gen.page({ page, lod });
    expect(result.issues).toEqual([]);
    const stamp = { page, lod, revision: 1, epoch: 1 } as const;
    const bytes = packetBytes(readPacket({ result, stamp, elapsedMs: 0 }, stamp));
    expect(bytes).toBeLessThanOrEqual(LIMITS.pageBytes);
    for (const item of result.instances) {
      if (/:(?:terrace|verge-seat|verge-bin)$/.test(item.id)) {
        expect(owner(item.at)).toEqual(page);
        expect(rows.has(item.id)).toBe(false);
      }
      rows.set(item.id, item);
    }
  }
  return [...rows.values()];
}



function survey(pad: Instance, rows: readonly Instance[]) {
  const id = pad.id.slice(0, -":terrace".length);
  if (!pad.params) throw Error("Missing public landing");
  const {restSide, frontWalk, depth, axes} = pad.params;
  const side = Number(restSide);
  if (side !== 1 && side !== -1) throw Error("No side seat");
  const walk = Number(frontWalk), end = Number(depth) / 2;
  expect(walk).toBeGreaterThanOrEqual(1.9);
  const toe = end - Number(pad.params.apron) - 0.9;
  const inner = Number(axes) + 1.2;
  const seats = rows.filter(i=>i.id.startsWith(id+":verge-"));
  if (!seats.some(s=>s.classId==="bench")) throw Error("Missing seat for "+id);
  expect(seats.filter(i=>i.classId==="bench")).toHaveLength(1);
  const tree=rows.find(t=>t.id===id+":terrace-tree");
  // Use the true centered 3×3 foreground. SurfaceGrid indexes complete
  // eight-metre cells: a non-page-aligned window can produce fractional
  // row offsets even though every individual pad fits in the crop.
  const grid = new SurfaceGrid({min:{x:0,z:0},max:{x:384,z:384}});
  for (const m of pad.meshes) if(m.material==="paving") Array.from(grid.add(pad,m));
  const terrain = (x:number,z:number) => {
    const u=world(pad,x,z), h=grid.sample(u.x,u.z);
    if(h?.kind!=="walk") throw Error("Missing rest-landing contact");
    return h.y;
  };
  let contacts=0, worst=0, lastFoot=-Infinity;
  for(const seat of seats) {
    const c=Math.cos(pad.yaw),s=Math.sin(pad.yaw);
    expect(Math.cos(seat.yaw-pad.yaw)).toBeCloseTo(1,5);
    if(seat.classId==="bench"){
      expect(seat.params?.shell).toBe("wood");
      expect(seat.params?.gap).toBe(0);
    }
    const vertices=[];
    for(const m of seat.meshes) {
      const p=m.positions;
      for(let j=0;j<p.length;j+=3) {
        const u=world(seat,Number(p[j]),Number(p[j+2]));
        const dx=u.x-pad.at.x,dz=u.z-pad.at.z;
        const x=c*dx-s*dz,z=s*dx+c*dz;
        vertices.push({x,z,y:seat.at.y+Number(p[j+1])});
      }
    }
    const lo=Math.min(...vertices.map(v=>v.y));
    for(const {x,z,y} of vertices) {
      if (x*side < inner+0.23 || x*side>inner+3.4 || z < toe+0.12 || z > toe+1.4)
        throw Error("Street rest fixture overhang");
      lastFoot=Math.max(lastFoot,z-toe);
      if (y-lo<.002) {
        worst=Math.max(worst, Math.abs(y-terrain(x,z)));
        contacts++;
      }
    }
  }
  expect(contacts).toBeGreaterThanOrEqual(4);
  expect(worst).toBeLessThan(.01);
  // The occupied edge faces a paved entrance turn and a free sightline:
  // no stair or through-walk is allocated to the bench itself.
  const legroom=1.95-lastFoot;
  expect(legroom).toBeGreaterThan(.55);
  // Traverse the actual outside spur at the edges, centre and across the
  // rest turn. Basis: signed X outwards from the stair, +Z to the street.
  for (let dz=.01;dz<end-toe;dz+=.05)
    for(const dx of [-2.39,-1.2,-.01]) terrain(side*(inner+dx),toe+dz);
  for(let dx=-2.37;dx<=3.47;dx+=.09)
    for (const dz of [1.39,1.7,1.93]) terrain(side*(inner+dx),toe+dz);
  for(let dx=-Number(pad.params.walkLeft)+.05;dx<Number(pad.params.walkRight)-.04;dx+=.12)
    for(const dz of [.04,.94,walk-.04]) terrain(dx,end-dz);
  if(tree){
    for(const m of tree.meshes) {
      let limit=-Infinity;
      for(let k=0;k<m.positions.length;k+=3){
        const v=world(tree,Number(m.positions[k]),Number(m.positions[k+2]));
        const dz=Math.sin(pad.yaw)*(v.x-pad.at.x)+Math.cos(pad.yaw)*(v.z-pad.at.z);
        limit=Math.max(limit,dz);
      }
      expect(limit).toBeLessThan(toe-.18);
    }
  }
  const focus=world(pad,side*(inner+1.6),toe+.74);
  console.log("RestProof",JSON.stringify({id,contacts,worst,side,walk,legroom,objects:seats.length,focus,y:seats[0]?.at.y,yaw:pad.yaw,tree:!!tree}));
  return {contacts,worst};
}

it("rests on a real outer stair turn while keeping the surveyed walk, sightline and tree clear",async()=>{
  const page={x:1,z:1};
  let reference:string[]|undefined;
  for(const lod of [1,0,2] as const){
    const rows=await native(hillside(30691,1,18),[page],lod);
    const all=rows.filter(i=>i.id.endsWith(":terrace")&&i.params?.restSide);
    const benches=rows.filter(i=>i.id.endsWith(":verge-seat"));
    console.log("TerraceRest",JSON.stringify({lod,terraces:all.length,benches:benches.length,trees:rows.filter(i=>i.id.endsWith(":terrace-tree")).length}));
    expect(rows.filter(i=>i.id.endsWith(":terrace-tree"))).toHaveLength(7);
    expect(benches.length).toBeGreaterThan(0);
    const groups = benches.map(i=>JSON.stringify(
      (JSON.parse(i.id.slice(0,-":verge-seat".length)) as unknown[]).slice(0,-1)));
    expect(new Set(groups).size).toBe(benches.length);
    const signed=benches.map(i=>JSON.stringify([i.id,i.at,i.yaw])).sort();
    if(reference)expect(signed).toEqual(reference);else reference=signed;
    let admitted=0;
    for(const pad of all){
      const address=pad.id.slice(0,-":terrace".length);
      if(!benches.some(i=>i.id===address+":verge-seat")){
        const p=pad.params;
        const x=Number(p?.restSide)*(Number(p?.axes)+1.2+1.6),
          z=Number(p?.depth)/2-Number(p?.apron)-.9+.74;
        expect(owner(world(pad,x,z))).not.toEqual(page);
        continue;
      }
      survey(pad,rows);
      admitted++;
    }
    expect(admitted).toBeGreaterThan(0);
    expect(all.some(i=>Math.abs(i.at.x-250.36)<.1)).toBe(false);
  }
},26000);

it("does not turn a no-planting or disabled public parcel into a rest stop",async()=>{
  const map=hillside(30691,1,18);
  for(const restriction of [{plantCover:0},{parkPaths:0},{region:"american" as const}]){
    const rows=await native({...map, context:{...map.context,...restriction}},[{x:1,z:1}],1);
    expect(rows.some(i=>i.id.endsWith(":verge-seat")||i.params?.restSide)).toBe(false);
  }
},22000);
