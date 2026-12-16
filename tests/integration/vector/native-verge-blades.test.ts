import { openVectorGeneration, LIMITS, pageBounds, type VectorMap } from "@scenurgy/generation-pack";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { bladeRoots, bladeGeometry, groundOwners, MAX_BLADES, TILE } from "../../../apps/client/generation/blade-plan";
import { expect, it } from "vitest";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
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

const page={x:2,z:1};
const map=hillside(30691,1,18);

// The normal 92 m suburban overrun keeps this page mostly graded.
// With an authored compact edge (9.2 m), the same street leads onto
// the natural hillside. Use the terrain as generated in both cases.
for (const compact of [false, true]) it("grounds every shoot on native urban fringe; compact=" + String(compact), async()=>{
  const gen=openVectorGeneration(compact ? {...map,context:{...map.context,urbanSpread:.08}} : map);
  const ids:string[]=[];
  for (const lod of [1,0,2] as const){
    const result=await gen.page({page,lod});
    expect(result.issues).toEqual([]);
    const stamp={page,lod,epoch:1,revision:1};
    const packet={stamp,result,elapsedMs:0};
    const bytes=packetBytes(readPacket(packet,stamp));
    const instances=result.instances;
    const sites=groundOwners(instances);
    const spots=sites.filter(s=>s.field);
    const permits=new Map(sites.map(s=>[s.owner.id,s]));
    if(lod===2){
      expect(spots.length).toBe(0);
      continue;
    }
    const cut=instances.map(item=>{
      if(item.params?.shoots===undefined)return item;
      const params={...item.params};
      delete params.shoots;
      return {...item,params};
    });
    const prior=packetBytes(readPacket({...packet,result:{...result,instances:cut}},stamp));
    expect(bytes).toBeLessThan(LIMITS.pageBytes);
    expect(bytes-prior).toBe(spots.length*20);
    const grid=new SurfaceGrid(pageBounds(page));
    // Include walkways and road lanes too: soil under a driveway is not
    // permission to grow a blade through its visible top.
    for (const occ of instances)
      for(const mesh of occ.meshes) Array.from(grid.add(occ,mesh));
    let max=0,count=0,feet=0,residual=0,nonflat=0;
    const visits=new Set<string>();
    const signature:string[]=[];
    let shot: {x:number;z:number;y:number;count:number;grade:number} | undefined;
    for(const s of spots){
      const tx=Math.floor(s.owner.at.x/TILE),tz=Math.floor(s.owner.at.z/TILE);
      if(visits.has(tx+":"+tz))continue;
      visits.add(tx+":"+tz);
      const roots=bladeRoots(sites,instances,map.seed,tx,tz);
      expect(roots.length*6).toBeLessThanOrEqual(MAX_BLADES);
      const g=bladeGeometry(roots,tx,tz);
      for(const [j,r] of roots.entries()){
        // Graded patios have gx/gz too. Classify by actual authorisation,
        // never by a rendering attribute. An unknown owner is still fatal.
        const anchor=permits.get(r.owner);
        if(!anchor) throw Error("Unclaimed root");
        if(!anchor.field){
          if(anchor.owner.classId!=="public-paving" ||
              !anchor.beds.length || grid.sample(r.x,r.z)?.kind!=="walk")
            throw Error("Unknown or unsupported neighbouring bed");
          continue;
        }
        if(r.gx===undefined || r.gz===undefined || anchor.owner.params?.brush ||
            Math.hypot(anchor.owner.at.x-r.x,anchor.owner.at.z-r.z)>1.87)
          throw Error("No permission for grass");
        signature.push([r.owner,r.seed,r.x,r.z,r.height].join(":"));
        count++;
        const slope=Math.hypot(r.gx,r.gz);
        max=Math.max(slope,max);
        if(slope>.016)nonflat++;
        if(!shot || Math.min(.1,slope)*roots.length>Math.min(.1,shot.grade)*shot.count)
          shot={x:r.x,z:r.z,y:r.y,count:roots.length,grade:slope};
        const t=16*j;
        for(let k=0;k<g.positions.length;k+=3){
          const a=Number(g.positions[k]),b=Number(g.positions[k+1]),c=Number(g.positions[k+2]);
          const channel=(v:number)=>a*Number(g.transforms[t+v])+b*Number(g.transforms[t+4+v])
            +c*Number(g.transforms[t+8+v])+Number(g.transforms[t+12+v]);
          const x=tx*TILE+channel(0),z=tz*TILE+channel(2);
          const at=grid.sample(x,z);
          if(at?.kind!=="terrain" || Math.hypot(anchor.owner.at.x-x,anchor.owner.at.z-z)>2.04)
            throw Error("Leaf outside permitted terrain");
          if(b!==0)continue;
          residual=Math.max(residual,Math.abs(at.y-channel(1)-.002));
          feet++;
        }
      }
    }
    console.log("VergeGrass",JSON.stringify({compact,lod,bytes,prior,anchors:spots.length,tiles:visits.size,count,max,feet,residual,nonflat,shot}));
    expect(count).toBeGreaterThan(100);
    if(compact) expect(nonflat).toBeGreaterThan(10);
    expect(feet).toBe(count*12);
    expect(residual).toBeLessThan(.00195);
    ids.push(signature.sort().join("|"));
  }
  expect(ids[0]===ids[1]).toBe(true);
},31000);

it("withholds the permit in winter, snow, low detail, and foreign styles",async()=>{
  for(const patch of [{winter:1},{snow:.21},{plantCover:0},{urbanDetail:0},{region:"american" as const}]){
    const gen=openVectorGeneration({...map,context:{...map.context,...patch}});
    const result=await gen.page({page,lod:1});
    expect(result.issues).toEqual([]);
    expect(result.instances.some(s=>s.params?.shoots!==undefined)).toBe(false);
  }
},31000);

// Probe the actual verge packet, not an isolated example: drought, slope,
// road claims and the handed terrain frame still choose the stock.
it("grows airy non-planar shoots inside the signed verge allowance", async () => {
  const town = openVectorGeneration({ ...map, context: { ...map.context, urbanSpread: 0.08 } });
  const tips = new Map<string, number[]>();
  for (const lod of [1, 0] as const) {
    const result = await town.page({ page, lod });
    expect(result.issues).toEqual([]);
    const plants = result.instances.filter(i => i.providerId === "generation:edge-flora");
    expect(new Set(plants.map(i => i.meshes[0]?.surfaceMap?.rgba)).size).toBe(1);
    let sprouts = 0, bushes = 0, reach = 0, width = 0, lean = 1;
    for (const plant of plants) {
      const m = plant.meshes[0];
      if (!m?.surfaceMap || !m.normals) throw Error("No rooted stock");
      const { positions: p, surfaceMap: { uv } } = m;
      const stems: number[] = [];
      // The first two quarters are fine grasses. The last two represent
      // individual stems, with a narrow base and a tilted, twisted tip.
      for (let i = 0; i < p.length; i += 12) {
        for (let j = 0; j < 4; j++)
          reach = Math.max(reach, Math.hypot(Number(p[i + 3*j]), Number(p[i + 3*j + 2])));
        if (Number(uv[i / 3 * 2]) < 0.5) continue;
        const x = Number(p[i + 6]) - Number(p[i]);
        const z = Number(p[i + 8]) - Number(p[i + 2]);
        const dx = Number(p[i + 9]) - Number(p[i + 3]);
        const dz = Number(p[i + 11]) - Number(p[i + 5]);
        width = Math.max(width, Math.hypot(dx, dz));
        // A vertical card (even if tilted as a whole) has parallel edges.
        lean = Math.min(lean, Math.abs(x * dz - dx * z) / (Math.hypot(x, z) * Math.hypot(dx, dz)));
        stems.push(...p.subarray(i, i + 12));
      }
      const count = stems.length / 12;
      if (plant.params?.brush) bushes += count;
      else sprouts += count;
      const budget = plant.params?.brush ? (lod ? 108 : 260) : (lod ? 68 : 168);
      if (m.indices.length / 3 > budget) throw Error("Growth budget");
      if (lod === 1) tips.set(plant.id, stems);
      else {
        const prefix = tips.get(plant.id);
        if (!prefix || prefix.some((v, k) => v !== stems[k])) throw Error("Stem popped between tiers");
      }
    }
    console.log("VergeSprays", JSON.stringify({ lod, sprouts, bushes, reach, width, lean }));
    expect(sprouts).toBeGreaterThan(80);
    expect(bushes).toBeGreaterThan(80);
    expect(lean).toBeGreaterThan(0.30);
    expect(reach).toBeLessThan(2.04);
    expect(width).toBeLessThan(0.75);
  }
}, 16000);

// A single jittered root per 1/6 m cell cannot satisfy this check, even
// by multiplying the size of the cards. Work on the actual garden-fringe
// packet, not on synthesized turf or a count of all scheduled instances.
it("fills spare room with uneven, grounded runners on both signed river banks", async () => {
  const town = russiaWorldExamples.find(e => e.map.seed === 23041 && !e.map.context?.winter)?.map;
  if (!town) throw Error("Missing River town");
  const world = openVectorGeneration(town);
  for (const axis of [-2, 1]) {
    const page = { x: axis, z: axis };
    const result = await world.page({page, lod: 1});
    expect(result.issues).toEqual([]);
    const items = result.instances, sites = groundOwners(items);
    const plants = new Map(sites.filter(s => s.field).map(s => [s.owner.id,s]));
    const cells = new Set<string>(), roots = new Set<string>();
    const areas = new Map<string, number>();
    const grid = new SurfaceGrid(pageBounds(page));
    for (const item of items) for (const mesh of item.meshes) Array.from(grid.add(item, mesh));
    const reverse = [...items].reverse(), reversed = groundOwners(reverse);
    let short = 0, tall = 0;
    const {min,max} = pageBounds(page);
    for (let tx=min.x/TILE; tx<max.x/TILE; tx++) for (let tz=min.z/TILE; tz<max.z/TILE; tz++) {
      const row = bladeRoots(sites,items,town.seed,tx,tz);
      if (row.length*6 > MAX_BLADES) throw Error("Tile over budget");
      if (!row.length) continue;
      expect(row).toEqual(bladeRoots(reversed,reverse,town.seed,tx,tz));
      for (const r of row) {
        const site = plants.get(r.owner);
        if (!site) continue; // An adjoining private garden has its own test.
        const {x,z,height} = r;
        if (Math.floor(x/TILE)!==tx || Math.floor(z/TILE)!==tz ||
            Math.hypot(x-site.owner.at.x,z-site.owner.at.z)>1.87 || site.owner.params?.brush)
          throw Error("Inherited an unrelated grass lease");
        const soil = grid.sample(x,z);
        if (soil?.kind !== "terrain" || Math.abs(soil.y-r.y)>.00001)
          throw Error("Missing native support");
        const address = x+":"+z;
        if (roots.has(address)) throw Error("Repeated root");
        roots.add(address);
        cells.add(Math.floor(x*6)+":"+Math.floor(z*6));
        const area = Math.floor(x)+":"+Math.floor(z);
        areas.set(area,(areas.get(area) ?? 0)+1);
        if (height<.085) short++;
        if (height>.265) tall++;
      }
    }
    const bins = [...areas.values()];
    // Several stems must share subcells, while both sparse square metres
    // and stands denser than the 36-cell primary lattice stay visible.
    expect(roots.size-cells.size).toBeGreaterThan(roots.size*.04);
    expect(bins.filter(n=>n>36).length).toBeGreaterThan(3);
    expect(bins.filter(n=>n<=6).length).toBeGreaterThan(20);
    expect(short).toBeGreaterThan(roots.size*.02);
    expect(tall).toBeGreaterThan(roots.size*.005);
  }
}, 24000);
