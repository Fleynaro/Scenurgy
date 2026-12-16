import { expect, it } from "vitest";
import { openVectorGeneration, pageBounds, type Feature, type VectorMap } from "@scenurgy/generation-pack";
import { validateMap } from "@scenurgy/generation-pack/authoring";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import { createFeature } from "../../../apps/client/generation/vectors";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { bladeRoots, bladeGeometry, groundOwners, TILE } from "../../../apps/client/generation/blade-plan";

it("honours drawn district and clearing permissions around an authored river and lake", async () => {
  const page = {x: 0, z: 0};
  const source: VectorMap = {
    version: 1, mode: "exterior", seed: 23041, features: [],
    context: {region: "russia", era: "modern", density: .42, plantCover: 0, urbanDetail: .85},
  };
  // The actual board palette, then the import validator; no fabricated
  // occurrence, per-root ecology override or provider bypass.
  function polygon(role: "city" | "district" | "context" | "lake",
                   x: number, z: number, u: number, v: number) {
    const f = createFeature(source,"area",role,[{x,z},{x:u,z},{x:u,z:v},{x,z:v}],0);
    if (f?.kind !== "area") throw Error("Unavailable shape: " + role);
    return f;
  }
  const water = createFeature(source,"line","river",[{x:64,z:-192},{x:64,z:320}],0);
  if (water?.kind !== "line") throw Error("No river");
  const features: Feature[] = [
    polygon("city",-150,-147,294,271),
    {...polygon("district",-6,-4,135,137),context:{plantCover:.7,centrality:.2}},
    {...polygon("context",20,7,34,120),priority:2,context:{plantCover:0}},
    {...water,width:16}, polygon("lake",91,54,118,82),
  ];
  const checked = validateMap(JSON.parse(JSON.stringify({...source,features})));
  expect(checked.issues).toEqual([]);
  if (!checked.map) throw Error("Missing editor map");
  const map = checked.map, surface = surfaceFor(map);
  expect(surface.waterAt({x:64,z:68})).toBeDefined();
  expect(surface.waterAt({x:104,z:68})).toBeDefined();
  const result = await openVectorGeneration(map).page({page,lod:1});
  expect(result.issues).toEqual([]);
  const items = result.instances, sites = groundOwners(items);
  const owners = new Map(sites.filter(s=>s.field).map(s=>[s.owner.id,s]));
  const grid = new SurfaceGrid(pageBounds(page));
  for (const i of items) for (const m of i.meshes) Array.from(grid.add(i,m));
  const channels = items.filter(i=>i.classId==="water");
  expect(channels.length).toBeGreaterThan(0);
  let min = Infinity, verts = 0, west = 0, east = 0;
  for (const s of owners.values()) {
    const {x,z} = s.owner.at;
    if (s.density !== .7 || (x>=20 && x<=34 && z>=7 && z<=120))
      throw Error("Misread district or clearing");
  }
  const bounds = pageBounds(page);
  for (let tx=0;tx<bounds.max.x/TILE;tx++) for (let tz=0;tz<bounds.max.z/TILE;tz++) {
    const roots=bladeRoots(sites,items,map.seed,tx,tz).filter(r=>owners.has(r.owner));
    if (!roots.length) continue;
    const g=bladeGeometry(roots,tx,tz);
    for (const [j,r] of roots.entries()) {
      if (r.x<64) west++; else east++;
      for (let k=0;k<g.positions.length;k+=3) {
        const a=Number(g.positions[k]), b=Number(g.positions[k+1]), c=Number(g.positions[k+2]);
        const t=16*j;
        const axis=(v:number)=>a*Number(g.transforms[t+v])+b*Number(g.transforms[t+4+v])+
          c*Number(g.transforms[t+8+v])+Number(g.transforms[t+12+v]);
        const p={x:tx*TILE+axis(0),z:tz*TILE+axis(2)};
        if (grid.sample(p.x,p.z)?.kind!=="terrain" || surface.waterAt(p)!==undefined)
          throw Error("Leaf above water, road, walk or void");
        min=Math.min(min,surface.wetDistance(p));
        verts++;
      }
    }
  }
  console.log("EditorFringe",{owners:owners.size,west,east,verts,min,channels:channels.length});
  expect(Math.min(west,east)).toBeGreaterThan(0);
  expect(min).toBeGreaterThan(0);
},16000);
