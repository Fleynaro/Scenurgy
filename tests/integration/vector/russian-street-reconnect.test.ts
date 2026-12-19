import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { LIMITS, openVectorGeneration, owner, pageBounds, type Bounds, type Page, type VectorMap, type XZ } from "@scenurgy/generation-pack";
import { caveReservations, surfaceFor } from "@scenurgy/generation-pack/terrain";
import { streets } from "@scenurgy/generation-pack/urban";
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import { segmentDistance } from "../../../asset-packs/generation/core/geometry";
import { station } from "../../../asset-packs/generation/urban/junction";
import { distance, heading, interpolate, offset } from "../../../asset-packs/generation/urban/metric";
import type { RoadPiece } from "../../../asset-packs/generation/urban/types";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";

function drawing(seed: number) {
  const map = russiaWorldExamples.find(entry => entry.map.seed === seed)?.map;
  assert(map);
  return map;
}
function observer(map: VectorMap) {
  const { prepared, issues } = prepareMap(map);
  assert(prepared, JSON.stringify(issues));
  function tile(bounds: Bounds) {
    const map = prepared!.featuresFor(bounds), surface = surfaceFor(map);
    return { bounds, map, surface, reservations: caveReservations(map, surface),
      ...(prepared!.protectedLand && { protectedLand: prepared!.protectedLand }),
      ...(prepared!.landUseCovers && { landUseCovers: prepared!.landUseCovers }) };
  }
  return (page: Page) => {
    const box = tile(pageBounds(page));
    const plan = streets({ ...box, contextAt: prepared.contextAt, transitAt: tile,
      surveyAt: p => tile(pageBounds(owner(p))) }, box.surface);
    assert.deepEqual(plan.issues, []);
    return plan;
  };
}
function newLinks(pieces: readonly RoadPiece[]) {
  return pieces.filter(p => p.id.includes("recovered-local"));
}
function sockets(piece: RoadPiece) {
  return piece.route.nodes.map(n => offset(piece.at, piece.yaw, n.x, n.z));
}
function windowFor(a: XZ, b: XZ): Bounds {
  const min = { x: Math.floor((Math.min(a.x,b.x)-24)/8)*8, z: Math.floor((Math.min(a.z,b.z)-24)/8)*8 };
  const side = Math.ceil(Math.max(Math.max(a.x,b.x)-min.x+24,Math.max(a.z,b.z)-min.z+24)/8)*8;
  return { min, max: { x: min.x + side, z: min.z + side } };
}
function graph(pieces: readonly RoadPiece[], origin: XZ, target: XZ, excludeNew = false) {
  const arcs = new Map<string, Map<string, number>>();
  function put(from: string, to: string, weight: number) {
    if (from === to) return;
    const edges = arcs.get(from) ?? new Map<string, number>();
    edges.set(to, Math.min(weight, edges.get(to) ?? Infinity));
    arcs.set(from, edges);
  }
  for (const piece of pieces) {
    if (excludeNew && newLinks([piece]).length) continue;
    const points = sockets(piece);
    for (const r of piece.route.links) {
      if (r.transitOnly) continue;
      const a = points[r.from]!, b = points[r.to]!;
      const y1 = piece.at.y + piece.route.nodes[r.from]!.y,
        y2 = piece.at.y + piece.route.nodes[r.to]!.y;
      const x = station(a) + ":" + Math.round(y1 * 1000),
        y = station(b) + ":" + Math.round(y2 * 1000);
      // A vertical interchange crossing would not be a motor interchange.
      put(x, y, distance(a, b)); if (r.use !== "ramp") put(y, x, distance(a,b));
    }
  }
  const first = station(origin) + ":5080", last = station(target) + ":5080";
  const costs = new Map([[first, 0]]), queue = new Set([first]);
  while (queue.size) {
    let at = first, best = Infinity;
    for (const q of queue) if (costs.get(q)! < best) { at = q; best = costs.get(q)!; }
    queue.delete(at);
    if (at === last) return best;
    for (const [next, cost] of arcs.get(at) ?? []) {
      const price = best + cost;
      if (price >= (costs.get(next) ?? Infinity)) continue;
      costs.set(next, price); queue.add(next);
    }
  }
  return Infinity;
}

const river = drawing(23041);
const sourceSockets = [
  { x: -120.617293, z: -23.296361 },
  { x: 139.019255, z: 35.227818 },
] as const;
const receivers = ["Main-boulevard", "Central-street"] as const;

/** @returns Two recovered connections between separately authored source
 * streets, using genuine original local approaches several blocks apart. */
function accepted(map = river, area = { min: { x: -3,z: -2 }, max: { x: 2,z: 2 } }) {
  const read = observer(map);
  const records = new Map<string, RoadPiece>();
  for (let z = area.min.z; z <= area.max.z; ++z) for (let x = area.min.x; x <= area.max.x; ++x) {
    for (const piece of read({ x,z }).pieces) {
      const address = owner(piece.at);
      if (address.x === x && address.z === z) records.set(piece.id, piece);
    }
  }
  return [...records.values()];
}

function connection(pieces: readonly RoadPiece[], n: number) {
  return routeAt(pieces, sourceSockets[n]!);
}

/** Resolve the actual two native mouths and the local span between them. */
function routeAt(pieces: readonly RoadPiece[], p: XZ) {
  const stem = newLinks(pieces).find(piece => {
    const next = pieces.find(k => k.classId === "junction" &&
      distance(k.at, p) < .002 && k.route.links.some(l => sockets(k)[l.to] &&
        sockets(piece).some(s => distance(s, sockets(k)[l.to]!) < .002)));
    return !!next;
  });
  assert(stem, JSON.stringify({ p, links: newLinks(pieces).map(k => sockets(k)) }));
  const near = pieces.find(x => x.classId === "junction" && distance(x.at, p) < .002);
  assert(near);
  const tee = pieces.find(x => x.classId === "junction" && x !== near && x.route.links.length === 3 &&
    sockets(x).some(q => sockets(stem).some(k => distance(k, q) < .002)));
  assert(tee);
  return { stem, near, tee };
}

describe("in-city local road clearance and reachability", () => {
  it("repairs two provably long detours without changing the authored receiver", () => {
    const pieces = accepted(), restored = newLinks(pieces);
    assert.equal(restored.length, 2);
    for (const n of [0,1]) {
      const { near, stem, tee } = connection(pieces,n);
      const authored = river.features.find(f => f.id === receivers[n]);
      assert(authored?.kind === "line");
      assert.equal(near.route.links.length,2);
      assert.equal(stem.route.links[0]?.width, 8.8);
      assert(tee.route.links.filter(l => l.width === authored.width).length === 2);
      assert(authored.points.some((q,i) => i > 0 && segmentDistance(tee.at, authored.points[i-1]!, q) < 1e-7));
      const a = graph(pieces, near.at, tee.at, true), b = graph(pieces, near.at, tee.at);
      assert(a > 300 && a < 430 && b > 31 && b < 70 && a - b > 235,
        JSON.stringify({ n, oldDistance: a, newDistance: b }));
      const read = observer({ ...river, features: [...river.features].reverse() });
      for (const p of [near.at, stem.at, tee.at]) {
        const data = read(owner(p));
        for (const item of [near, stem, tee])
          assert.deepEqual(data.pieces.find(x => x.id === item.id), item);
      }
    }
  });

  it("refuses the undersized estate edge, the tram and the gated depot approach", () => {
    const plan = observer(drawing(39))({ x: 0, z: 1 });
    assert.equal(newLinks(plan.pieces).length,0);
    const trimmed = plan.pieces.find(p => p.source === "Terminal-city" &&
      p.route.turnHeads?.length && sockets(p).some(s => distance(s,{ x: 43.820714, z: 116.255485 }) < .001));
    assert(trimmed);
    assert(plan.pieces.some(p => p.id.includes("motor-gate")));
    assert(plan.pieces.some(p => p.route.tram?.some(t => t.garage)));
    const edge = observer(drawing(176))({ x: -2, z: -1 });
    assert.equal(newLinks(edge.pieces).length,0);
    assert(edge.pieces.some(p => sockets(p).some(s => distance(s, { x: -254.786248, z: -25.844136 }) < .001)));
  });

  it("leaves an explicitly reserved field unpaved instead of forcing a shortcut", () => {
    const declared: VectorMap = { ...river, features: [...river.features, {
      id: "Continuous-city-green-reserve", kind: "area", role: "field",
      points: [{ x: -148,z: -22 },{ x: -101,z: -22 },{ x: -101,z: 8 },{ x: -148,z: 8 }],
      context: { plantCover: .6, cultivation: 0 },
    }] };
    const read = observer(declared);
    for (const page of [{ x: -1, z: -1 },{ x: -1, z: 0 }]) {
      const pieces = read(page).pieces;
      assert(!pieces.some(p => p.classId === "junction" && distance(p.at,sourceSockets[0]) < .002));
    }
  });

  it("bakes real shared road contacts through both connections in all three native LODs", async () => {
    const pieces = accepted(), engine = openVectorGeneration(river);
    for (const n of [0,1]) {
      const { near, stem, tee } = connection(pieces,n), crop = windowFor(near.at,tee.at);
      const pages = new Map([near,stem,tee].map(k=>{const p = owner(k.at);return [station(p),p] as const;}));
      for (const lod of [1, 2, 0] as const) {
        const grid = new SurfaceGrid(crop);
        const installed = new Set<string>();
        const wanted = new Set([near.id, stem.id, tee.id]);
        for (const page of pages.values()) {
          const result = await engine.page({ page, lod, crop });
          assert.deepEqual(result.issues,[]);
          const stamp = { page, lod, revision: 8, epoch: 2 } as const;
          assert(packetBytes(readPacket({ result, stamp, elapsedMs: 0 },stamp)) <= LIMITS.pageBytes);
          for (const i of result.instances.filter(i=>wanted.has(i.id))) {
            installed.add(i.id);
            for (const m of i.meshes) Array.from(grid.add(i,m));
          }
        }
        for (const p of [near,stem,tee]) assert(installed.has(p.id),p.id);
        const yaw = heading(near.at, tee.at);
        for (let t = .04; t < .98; t += .014) for (const track of [-1.12,1.12]) {
          const p = offset(interpolate(near.at,tee.at,t),yaw,track,0);
          const hit = grid.sample(p.x,p.z);
          assert(hit?.kind === "road" && Math.abs(hit.y - 5.08) < .002, JSON.stringify({ n,lod,t,track,hit }));
        }
        const targetRoad = tee.route.links.filter(l=>l.width!==8.8);
        const a = sockets(tee)[targetRoad[0]!.to]!, b = sockets(tee)[targetRoad[1]!.to]!;
        const straight = heading(a,b);
        for(let t=.02;t<1;t+=.016)for(const track of [-1.75,1.75]){
          const p = offset(interpolate(a,b,t),straight,track,0), hit=grid.sample(p.x,p.z);
          assert(hit?.kind === "road" && Math.abs(hit.y - 5.08) < .002, JSON.stringify({ n,lod,t,track,hit }));
        }
        // The connector's raised promenade remains a real walking surface,
        // not an edge decoration or a strip over the opposing motor lane.
        const link = stem.route.links[0]!, feet = link.walks ?? [1.4,1.4], [start,end] = sockets(stem);
        for (const side of [-1,1] as const) if (feet[side === -1 ? 0 : 1] > .5) {
          for (let t = .14; t <= .9; t += .05) {
            const p = offset(interpolate(start!,end!,t),stem.yaw,side * (link.width/2 - .28),0);
            const hit = grid.sample(p.x,p.z);
            assert(hit?.kind === "walk" && Math.abs(hit.y - 5.23) < .002, JSON.stringify({ n,lod,t,side,hit }));
          }
        }
      }
    }
  }, 120_000);
});


/** @returns A modern generated housing district and a separately drawn
 * oblique through avenue. The exact outline comes from a normal Director
 * drawing, not a replacement road graph for the test. */
function obliqueAvenue(): VectorMap {
  const focus = { x: 12,z: -33 }, w = 470, h = 398;
  const mm = (n: number) => Math.round(n * 1000) / 1000 || 0;
  function at(x: number, z: number) {
    const p = offset(focus,.16,x,z);
    return { x: mm(p.x), z: mm(p.z) };
  }
  return {
    version: 1, mode: "exterior", seed: 204,
    context: { region: "russia", era: "modern", density: .72, urbanDetail: .82 },
    features: [
      { kind: "area", role: "city", id:"signed-city", points: [at(-w,-h),at(w,-h),at(w,h),at(-w,h)] },
      { kind: "area", role: "district", id:"housing-slope",
        context: { landUse:"residential", density:.78 },
        points: [at(-.88*w,-.81*h),at(.87*w,-.81*h),at(.87*w,-.22*h),at(-.88*w,-.22*h)] },
      { kind: "line", role:"road", id:"district-avenue", width:18,
        points: [at(-w*1.11,-h*.46),at(w*.21,h*.12),at(w*1.15,h*.31)] },
    ],
  };
}
const avenueWitnesses = [
  {
    map: { ...river, seed: 23042, features: river.features.map(f =>
      f.kind === "line" && f.role === "road" && ["Main-boulevard","Central-street"].includes(f.id)
        ? { ...f, width:18 } : f) },
    id: "Main-boulevard", start: { x:-190.710869,z:-19.573974 },
    area: { min:{ x:-4,z:-3 },max:{ x:1,z:2 } },
  },
  {
    map: obliqueAvenue(), id:"district-avenue", start:{ x:-314.842391,z:-159.187298 },
    area: { min:{ x:-5,z:-3 },max:{ x:0,z:1 } },
  },
] as const;

/** @param at - Centre of the native seated T. @param from - Inbound yaw.
 * @param to - Outbound yaw. @param fromLane - Inbound lane offset in metres.
 * @param toLane - Outbound offset. @param contact - Real tyre contact query.
 * @returns Whether an ordinary passenger car can roll through on a tangent
 * circular trajectory, rather than hitting the inside corner at a fixed
 * lateral offset or teleporting between two visible triangles. */
function curvedContact(
  at: XZ, from: number, to: number, fromLane: number, toLane: number,
  contact: (p: XZ) => boolean,
) {
  const angle = Math.atan2(Math.sin(to - from),Math.cos(to - from));
  if (Math.abs(angle) < .1 || Math.abs(angle) > 2.45) return false;
  const u = offset(at,from,fromLane,0), v = offset(at,to,toLane,0);
  const vx = Math.sin(to), vz = Math.cos(to);
  const straight = ((v.x-u.x)*vz - (v.z-u.z)*vx)/(Math.sin(from)*vz - Math.cos(from)*vx);
  const cross = offset(u,from,0,straight), sign = Math.sign(angle);
  return [6.4,5.9,5.4,4.9].some(radius => {
    const first = offset(cross,from,0,-radius*Math.tan(Math.abs(angle)/2));
    const pivot = offset(first,from,sign*radius,0);
    for (let i = 0; i <= 100; ++i) {
      const yaw = from + angle*i/100;
      for (const tyre of [-.71,.71])
        if (!contact(offset(pivot,yaw,-sign*radius+tyre,0))) return false;
    }
    return true;
  });
}

for (const w of avenueWitnesses) it("restores a local approach without consuming any through lane, seed " + w.map.seed, async () => {
  const all = accepted(w.map,w.area);
  const {stem,near,tee} = routeAt(all,w.start);
  const line = w.map.features.find(f=>f.id===w.id);
  assert(line?.kind==="line" && line.width===18);
  assert(line.points.some((q,i)=>i>0 && segmentDistance(tee.at,line.points[i-1]!,q)<.000001));
  assert.equal(tee.route.links.filter(r=>r.width===18).length,2);
  assert.equal(near.route.links.length,2);
  const before=graph(all,near.at,tee.at,true), after=graph(all,near.at,tee.at);
  assert(before>330 && before<500 && after>39 && after<76 && before-after>270,
    JSON.stringify({ seed:w.map.seed,before,after }));
  console.info("FOUR_LANE_LOCAL", JSON.stringify({ seed:w.map.seed,before,after,
    at:tee.at,from:near.at,owners:[near,stem,tee].map(p=>owner(p.at)) }));

  const reversed=observer({...w.map,features:[...w.map.features].reverse()});
  for(const p of [stem,tee,near])
    assert.deepEqual(reversed(owner(p.at)).pieces.find(i=>i.id===p.id),p);

  const tips=tee.route.links.filter(l=>l.width===18).map(l=>sockets(tee)[l.to]!);
  const through=heading(tips[0]!,tips[1]!), approach=heading(near.at,tee.at);
  const positions: XZ[] = [near.at,tee.at];
  for(const t of [-38,38])for(const x of [-9,9])positions.push(offset(tee.at,through,x,t));
  const crop=windowFor(
    {x:Math.min(...positions.map(p=>p.x)),z:Math.min(...positions.map(p=>p.z))},
    {x:Math.max(...positions.map(p=>p.x)),z:Math.max(...positions.map(p=>p.z))},
  );
  const pages=new Map<string,Page>();
  for (const p of [near.at,stem.at,tee.at,...positions]) {
    const page=owner(p);pages.set(station(page),page);
  }

  const world=openVectorGeneration(w.map), roadIds=new Set([near.id,stem.id,tee.id]);
  for (const lod of [0,1,2] as const) {
    const grid=new SurfaceGrid(crop), received=new Set<string>();
    for (const page of [...pages.values()].reverse()) {
      const result=await world.page({page,lod,crop});
      assert.deepEqual(result.issues,[]);
      const stamp={page,lod,epoch:1,revision:1} as const;
      assert(packetBytes(readPacket({result,stamp,elapsedMs:0},stamp))<=LIMITS.pageBytes);
      for (const item of result.instances.filter(i=>i.providerId==="routes:network")) {
        if (roadIds.has(item.id)) received.add(item.id);
        for (const m of item.meshes) if (m.material==="routes:road" || m.material==="routes:walk")
          Array.from(grid.add(item,m));
      }
    }
    assert.equal(received.size,roadIds.size);
    const isRoad=(p:XZ)=>{
      const sample=grid.sample(p.x,p.z);
      return sample?.kind==="road" && Math.abs(sample.y-5.08)<.005;
    };
    // The stock 18 m profile is 4 × 3.375 m plus two 2 m walks
    // and two 0.25 m shoulders. Probe both tyres in all four lanes
    // upstream, through the new junction and downstream.
    for(let t=-32;t<=32;t+=.62)for(const lane of [-5.0625,-1.6875,1.6875,5.0625])
      for(const tyre of [-.71,.71]) {
        const at=offset(tee.at,through,lane+tyre,t);
        assert(isRoad(at),JSON.stringify({seed:w.map.seed,lod,at,t,lane, got:grid.sample(at.x,at.z)}));
      }
    const alongStem=sockets(stem), l=stem.route.links[0]!;
    for(let t=.08;t<=.92;t+=.04)for(const side of [-1,1] as const) {
      const walk=l.walks?.[side===-1?0:1]??1.4;
      if (walk < .55) continue;
      const at=offset(interpolate(alongStem[0]!,alongStem[1]!,t),stem.yaw,side*(l.width/2-.28),0);
      const v=grid.sample(at.x,at.z);
      assert(v?.kind==="walk"&&Math.abs(v.y-5.23)<.008,JSON.stringify({seed:w.map.seed,lod,t,side,v,at}));
    }
    // At least one drivable turn from the local approach onto the avenue
    // and one in the opposite direction. This is road contact, not traffic simulation.
    assert(tips.some(p=>curvedContact(tee.at,approach,heading(tee.at,p),1.22,1.6875,isRoad)),
      "No compact-car trajectory onto the arterial");
    assert(tips.some(p=>curvedContact(tee.at,heading(p,tee.at),approach+Math.PI,1.6875,1.22,isRoad)),
      "No compact-car trajectory off the arterial");
  }
},120_000);

it("refuses a signed field, disabled detail or non-four-lane stock on the same approach", () => {
  const w=avenueWitnesses[1], noDetail: VectorMap = { ...w.map,
    context:{...w.map.context,urbanDetail:0} };
  const field:VectorMap={...w.map,features:[...w.map.features,{kind:"area",role:"field",
    id:"reserved-part-of-the-neighbourhood",
    points:[{x:-352,z:-147},{x:-290,z:-147},{x:-290,z:-109},{x:-352,z:-109}]}]};
  const invalidWidth:VectorMap={...w.map,features:w.map.features.map(f=>
    f.id===w.id&&f.kind==="line"?{...f,width:21}:f)};
  for(const map of [noDetail,field,invalidWidth]) {
    const plan=observer(map)(owner(w.start));
    assert(!plan.pieces.some(p=>p.classId==="junction"&&distance(p.at,w.start)<.002));
  }
});
