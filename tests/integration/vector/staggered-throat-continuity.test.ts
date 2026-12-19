import assert from "node:assert/strict";
import { it } from "vitest";
import { openVectorGeneration, pageBounds, type Lod, type PageResult } from "@scenurgy/generation-pack";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import { directTraffic, projectStreet, streets, type RoadPiece } from "@scenurgy/generation-pack/urban";
import type { Point, RoutePort } from "@scenurgy/routes-pack/core";
import { checkRoadJoin } from "@scenurgy/routes-pack/roadway";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { prepareMap } from "../../../asset-packs/generation/core/prepare";

const z = 18;
const laneCenters = [-5.075, -1.675, 1.675, 5.075];
const west = { x: -1, z: 0 };
const east = { x: 0, z: 0 };
const sample = russiaWorldExamples.find((x) => x.name.endsWith("Staggered market junctions"));
if (!sample) throw Error("Missing editable Staggered Market reference");
const roads = sample.map.features.filter((f) => f.kind === "line" && f.role === "road");
assert.deepEqual(roads.map((r) => r.id), ["Market-avenue", "South-market-feed", "North-workshop-feed"]);

/** @param gap - Spacing of the authored T nodes, in metres.
 * @param mode - Recreate an ordinary local map or explicitly retain a
 * travel/land context that must not use the close-mouth pattern.
 * @returns A real three-line document through the same Editor admission. */
function authored(gap: number, mode: "russia" | "american" | "relief" | "tram" = "russia") {
  const half = gap / 2;
  const points = [
    [{ x: -90, z }, { x: 90, z }],
    [{ x: -half, z: -76 }, { x: -half, z }],
    [{ x: half, z }, { x: half, z: 106 }],
  ];
  return {
    ...sample!.map,
    context: { ...sample!.map.context, region: mode === "american" ? "american" as const : "russia" as const,
      density: 0, wetness: 0, urbanRelief: mode === "relief" ? .75 : 0, urbanDetail: 1 },
    features: roads.map((line, i) => ({ ...line, points: points[i]!,
      ...(i === 0 && mode === "tram" ? { role: "tram" as const } : {}) })),
  };
}

/** @param gap - Signed station spacing in the editable avenue.
 * @param mode - An explicit veto mode where applicable.
 * @returns Both independent planner owners and their unaltered source map. */
function survey(gap: number, mode?: Parameters<typeof authored>[1]) {
  const map = authored(gap, mode);
  const { prepared, issues } = prepareMap(map);
  assert(prepared && issues.length === 0);
  const plan = (page: typeof west) => {
    const m = prepared.forPage(page);
    return streets({ bounds: pageBounds(page), map: m, contextAt: prepared.contextAt, reservations: [] },
      surfaceFor(m));
  };
  const hubs = plan(west).pieces.filter((p) => p.classId === "junction" && p.at.z === z)
    .sort((a,b) => a.at.x-b.at.x);
  assert.deepEqual(hubs.map((p)=>Math.round(p.at.x * 1000) / 1000), [-gap/2, gap/2]);
  const middle = (page: typeof west) => plan(page).pieces.find((p)=>p.classId==="road" &&
    p.source === roads[0]!.id && Math.abs(p.at.x) < .002 && Math.abs(p.at.z-z)<.001);
  return { map, prepared, plan, hubs, middle };
}

/** @param owner - One signed native occurrence.
 * @param ports - Its traced local contact sockets.
 * @returns Their common world frame for true normal/width seam tests. */
function worldPorts(owner: RoadPiece, ports: readonly RoutePort[]): RoutePort[] {
  const c = Math.cos(owner.yaw), s = Math.sin(owner.yaw);
  const rotate = ([x,y,z]: Point): Point => [x*c+z*s,y,z*c-x*s];
  return ports.map((p)=>{
    const [x,y,z] = rotate(p.center);
    return { ...p, center: [owner.at.x+x, owner.at.y+y, owner.at.z+z],
      right:rotate(p.right),forward:rotate(p.forward),up:rotate(p.up) };
  });
}

/** @param pages - Actual stock committed by the two sides of the tile seam.
 * @returns Drive's real surfaced geometry, without hiding gaps under terrain. */
function contact(pages: readonly PageResult[]) {
  const native = new Map(pages.flatMap(p=>p.instances).map(i=>[i.id,i]));
  const { min } = pageBounds(west);
  const grid = new SurfaceGrid({ min, max:{x:min.x+256,z:min.z+256} });
  for(const item of native.values()){
    if(item.classId!=="road"&&item.classId!=="junction")continue;
    for(const mesh of item.meshes) for(const _ of grid.add(item,mesh)) {}
  }
  return grid;
}

it("keeps eight wheel tracks connected across two close authored Ts and their signed seams", async () => {
  const q = survey(27.7);
  const middle = q.middle(west);
  assert(middle);
  assert.deepEqual(q.middle(east), middle);
  assert.deepEqual(q.plan(east).pieces.filter((x)=>q.hubs.some(h=>h.id===x.id)).sort((a,b)=>a.at.x-b.at.x), q.hubs);
  const length=Math.abs(middle.route.nodes[1]!.z-middle.route.nodes[0]!.z);
  assert(length>=2.01 && length<2.05);
  assert(middle.route.links[0]?.width===18);
  const scene=openVectorGeneration(q.map);
  for(const lod of [0,1,2] as const satisfies readonly Lod[]){
    const pages=await Promise.all([scene.page({page:west,lod}),scene.page({page:east,lod})]);
    assert(pages.every(p=>p.issues.length===0),JSON.stringify(pages.map(p=>p.issues)));
    const ground=contact(pages);
    for(const lane of laneCenters)for(const wheel of [-.72,.72]){
      for(let i=0;i<=400;i++){
        const x=-28+56*i/400, y=z+lane+wheel;
        const h=ground.sample(x,y,5.08);
        assert(h?.kind==="road"&&Math.abs(h.y-5.08)<.001,JSON.stringify({lod,x,y,h}));
      }
    }
    const mw=worldPorts(middle,projectStreet(middle.route,q.prepared.contextAt(middle.at),lod).ports);
    assert.equal(mw.filter(p=>p.surface==="road").length,2);
    for(const hub of q.hubs){
      const c=q.prepared.contextAt(hub.at);
      const routed=directTraffic(hub,c)?.route??hub.route;
      const ends=worldPorts(hub,projectStreet(routed,c,lod).ports);
      const positive=hub.at.x>0;
      const around=mw.filter(x=>positive?x.center[0]>0:x.center[0]<0);
      assert.deepEqual(around.map(x=>x.surface).sort(),["road","walk","walk"]);
      const receiving: RoutePort[]=[];
      for(const s of around){
        const h=ends.find(f=>f.surface===s.surface && Math.hypot(...f.center.map((v,i)=>v-s.center[i]!))<.001);
        assert(h);
        receiving.push(h);
        if(s.surface==="road"){
          assert.equal(s.width,14);assert.equal(h.profile?.lanes,4);
        }
      }
      const join=checkRoadJoin(around,receiving);
      assert(join.ok,JSON.stringify({lod,around,receiving,join}));
    }
  }
}, 20000);

it("leaves the separated 36 metre pair and its actual through lanes intact", async () => {
  const q = survey(36);
  assert(q.middle(west));
  assert(q.hubs.every(h=>h.route.nodes.slice(1).every(v=>Math.abs(Math.hypot(v.x,v.z)-13.1)<.0001)));
  const scene=openVectorGeneration(q.map);
  const pages=await Promise.all([scene.page({page:west,lod:1}),scene.page({page:east,lod:1})]);
  assert(pages.every(p=>p.issues.length===0));
  const ground=contact(pages);
  for(const lane of laneCenters)for(const wheel of [-.72,.72])
    for(let x=-19;x<=19;x+=.1)
      assert(ground.sample(x,z+lane+wheel,5.08)?.kind==="road");
}, 12000);

it("does not admit an impossible pair, railway, raised district, or unselected regional stock", () => {
  for(const [spacing,mode] of [[20,"russia"],[27.7,"american"],[27.7,"relief"],[27.7,"tram"]] as const){
    const q=survey(spacing,mode);
    if(mode==="tram")assert(q.hubs.some(h=>h.route.tram?.length));
    assert(!q.middle(west));
    assert(q.plan(east).issues.some(i=>i.message.includes("No physical room between road junctions")));
    assert(q.hubs.every(h=>h.route.nodes.slice(1).every(v=>Math.abs(Math.hypot(v.x,v.z)-13.1)<.0001)));
  }
});
