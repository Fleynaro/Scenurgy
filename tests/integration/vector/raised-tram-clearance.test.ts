import assert from "node:assert/strict";
import { it } from "vitest";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import { heading, offset } from "../../../asset-packs/generation/urban/metric";
import { allocate } from "../../../asset-packs/generation/urban/projection";
import { tramFrame, tramHeight } from "../../../asset-packs/generation/urban/transit";
import { openVectorGeneration, owner, pageBounds, type Bounds, type Instance, type VectorMap, type XZ } from "@scenurgy/generation-pack";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import { streets, type RoadPiece } from "@scenurgy/generation-pack/urban";

type Course = NonNullable<RoadPiece["route"]["tram"]>[number];
type P3 = [number, number, number];
type Face = readonly [P3, P3, P3];

/** @param variant - Near-orthogonal civic collector or rotated arterial.
 * @param chainage - Metres from the start of the Director's raised track.
 * @returns A complete native editor drawing, its joint and the lower axis. */
function crossing(variant: 1 | 2, chainage: number) {
  const rail = variant === 1
    ? [[-279,-510],[-278,-190],[-248,137],[-228,474]]
    : [[90,-553],[246,-261],[447,114],[574,386]];
  const [first, next] = rail;
  assert(first && next);
  const p = ([x = 0, z = 0]: readonly number[]): XZ => ({ x, z });
  const joint = offset(p(first), heading(p(first), p(next)), 0, chainage);
  const line = variant === 1
    ? [[joint.x - 224, joint.z - 4], [joint.x + 224, joint.z + 4], [482, joint.z - 11]]
    : [[joint.x - 246, joint.z + 99], [joint.x + 246, joint.z - 99]];
  const [a, b] = line;
  assert(a && b);
  const width = variant === 1 ? 13 : 17.4;
  const map: VectorMap = {
    version: 1, mode: "exterior", seed: variant === 1 ? 273 : 284,
    context: { region: "russia", density: variant === 1 ? .84 : .76, urbanSpread: .83, urbanRelief: 0 },
    features: [
      { kind: "area", role: "city", id: "Town",
        points: (variant === 1
          ? [[-540,-509],[400,-533],[592,-170],[589,395],[281,624],[-450,519],[-624,95]]
          : [[-492,-537],[406,-590],[671,-332],[729,143],[568,487],[-395,420],[-640,-129]]).map(p) },
      { kind: "line", role: "road", id: "Lower-street", points: line.map(p), width },
      { kind: "line", role: "tram", id: "Rail-viaduct", points: rail.map(p),
        width: variant === 1 ? 21 : 21.4, height: variant === 1 ? 7.2 : 8 },
    ],
  };
  return { map, joint, yaw: heading(p(a), p(b)), width };
}

/** @param map - Full admitted drawing. @param at - Crossing to include.
 * @param size - Radius used for the test demand, in metres.
 * @returns Real projected topology from prepared owner and adjacent surveys. */
function network(map: VectorMap, at: XZ, size: number) {
  const { prepared, issues } = prepareMap(map);
  assert(prepared, JSON.stringify(issues));
  assert.deepEqual(issues, []);
  const window = (bounds: Bounds) => {
    const local = prepared.featuresFor(bounds), surface = surfaceFor(local);
    return { bounds, map: local, surface, contextAt: prepared.contextAt, reservations: [],
      ...(prepared.protectedLand && { protectedLand: prepared.protectedLand }),
      ...(prepared.landUseCovers && { landUseCovers: prepared.landUseCovers }) };
  };
  const key = (p: XZ) => p.x + ":" + p.z;
  const pages = new Map([[key(owner(at)), owner(at)]]);
  for (const dx of [-size, size]) for (const dz of [-size, size]) {
    const which = owner({x: at.x + dx, z: at.z + dz});
    pages.set(key(which), which);
  }
  const owned = new Map<string, RoadPiece>();
  const reports = [];
  for (const page of pages.values()) {
    const input = window(pageBounds(page));
    const result = streets({ ...input, surveyAt: q => window(pageBounds(owner(q))), transitAt: window }, input.surface);
    reports.push(...result.issues);
    for (const p of result.pieces) if (key(owner(p.at)) === key(page)) owned.set(p.id, p);
  }
  const joint = [...owned.values()].find(p => p.classId === "junction" &&
    Math.hypot(p.at.x - at.x, p.at.z - at.z) < .01);
  assert(joint);
  return { joint, owned, reports, pages: [...pages.values()] };
}

/** @param item - Native occurrence. @param match - Indexed part selector.
 * @returns Rendered triangles already transformed into world coordinates. */
function faces(item: Instance, match: RegExp): Face[] {
  const c = Math.cos(item.yaw), s = Math.sin(item.yaw);
  const faces: Face[] = [];
  for (const m of item.meshes) for (const r of m.surfaces ?? []) {
    if (!match.test(r.part)) continue;
    const vertex = (k: number): P3 => {
      const j = 3 * Number(m.indices[k]);
      const [x, y, z] = [Number(m.positions[j]), Number(m.positions[j+1]), Number(m.positions[j+2])];
      return [item.at.x + x*c + z*s,item.at.y+y,item.at.z+z*c-x*s];
    };
    for (let j = r.firstIndex; j < r.firstIndex + r.indexCount; j += 3)
      faces.push([vertex(j), vertex(j+1), vertex(j+2)]);
  }
  return faces;
}

/** @param fs - Native stock. @param p - Wheel, walking or rail contact.
 * @returns All vertical hits, including the lower face of the steel. */
function vertical(fs: readonly Face[], p: XZ) {
  const values: number[] = [];
  for (const [a,b,c] of fs) {
    const ux=b[0]-a[0], uz=b[2]-a[2], vx=c[0]-a[0], vz=c[2]-a[2], det=ux*vz-uz*vx;
    if (Math.abs(det)<1e-8) continue;
    const x=p.x-a[0], z=p.z-a[2], u=(x*vz-z*vx)/det, v=(ux*z-uz*x)/det;
    if (u >= -5e-6 && v >= -5e-6 && u+v <= 1+5e-6)
      values.push(a[1] + u*(b[1]-a[1]) + v*(c[1]-a[1]));
  }
  return values;
}

/** @param piece - Signed occurrence. @param rail - Its matching native course.
 * @param f - Fractional station. @param bank - One of the four actual heads.
 * @returns World position on the installed running top. */
function head(piece: RoadPiece, rail: Course, f: number, bank: number) {
  const q = tramFrame(rail, f);
  return { ...offset(piece.at,piece.yaw,q.x + q.rx*bank,q.z + q.rz*bank), y: piece.at.y + q.y + .13 };
}

for (const [variant,chainage] of [[1,132],[2,135]] as const)
  it("joins the four heads over a verified lower road and preserves both drive directions " + variant, async () => {
    const { map,joint: target,yaw,width } = crossing(variant,chainage);
    const { joint,owned,reports,pages } = network(map,target,76);
    assert.deepEqual(reports,[]);
    const track = joint.route.tram?.[0];
    assert(track);
    assert(joint.route.links.length === 4 && joint.route.links.filter(l => l.raisedTramRoadBands).length === 2);
    const oldLow = Math.min(tramHeight(track,track.start), tramHeight(track,track.end));
    // This is the old failing input, not one already accepted on a plateau.
    assert(oldLow > 5.3 && oldLow < 5.55);
    const peers = [...owned.values()].flatMap(p => (p.route.tram ?? []).map(t => ({p,t})))
      .filter(({p,t}) => p !== joint && t.id === track.id &&
        (Math.abs(t.end-track.start)<1e-5 || Math.abs(t.start-track.end)<1e-5));
    assert.equal(peers.length, 2);
    const crop = {min:{x: target.x-76,z: target.z-76},max:{x: target.x+76,z: target.z+76}};
    const rootX = Math.floor(joint.at.x/8)*8, rootZ = Math.floor(joint.at.z/8)*8;
    const world = openVectorGeneration(map);
    for (const lod of [2,0] as const) {
      const items = new Map<string,Instance>();
      for (const page of lod === 0 ? [...pages].reverse() : pages) {
        const r = await world.page({page,lod,crop});
        assert.deepEqual(r.issues,[]);
        for (const p of r.instances) if (p.providerId === "routes:network") items.set(p.id,p);
      }
      const hub = items.get(joint.id);
      assert(hub && hub.params?.tramPiers === 0 && hub.params?.exits === 4 && hub.params?.tramMotorPorts === 4);
      const heightTags = /^tram\.\d+\.bay\.\d+\.(deck|girder)$/;
      const overhead = [hub,...peers.flatMap(({p}) => {const i=items.get(p.id);return i ? [i] : []})]
        .flatMap(i => faces(i,heightTags));
      assert(overhead.length > 20);
      const grid = new SurfaceGrid({min:{x:rootX-64,z:rootZ-64},max:{x:rootX+64,z:rootZ+64}});
      for (const p of items.values()) for (const m of p.meshes) for (const _ of grid.add(p,m)) { /* consume */ }
      const section = allocate({from:0,to:1,width});
      const lanes=section.lanes ?? 0, laneWidth=section.laneWidth ?? 0;
      let under = 0, clear = Infinity;
      for (let d=-46;d<=46;d+=.5) for (let i=0;i<lanes;i++) for (const tyre of [-.76,.76]) {
        const w=offset(joint.at,yaw,(i+.5-lanes/2)*laneWidth+tyre,d);
        const surface=grid.sample(w.x,w.z,joint.at.y);
        assert(surface?.kind === "road" && Math.abs(surface.y - joint.at.y)<1e-4,
          JSON.stringify({variant,lod,w,surface}));
        const at=vertical(overhead,w).filter(y => y >= surface.y - .001);
        if (at.length) { under++; clear=Math.min(clear,Math.min(...at)-surface.y); }
      }
      assert(under > 70 && clear > 4.65,JSON.stringify({variant,lod,under,clear}));
      const rails = /^tram\.\d+\.bay\.\d+\.(in|out)\.(left|right)\.head$/;
      const ownHeads = faces(hub,rails);
      // Both approaches meet the same gauge, tangents and rendered tops.
      for (const {p,t} of peers) {
        const instance=items.get(p.id);
        assert(instance);
        const fs=faces(instance,rails);
        const outgoing=Number(t.start > track.start);
        for (const bank of [-2.2575,-.8225,.8225,2.2575]) {
          const here=head(joint,track,outgoing,bank), next=head(p,t,1-outgoing,bank);
          assert(Math.hypot(here.x-next.x,here.z-next.z,here.y-next.y)<1e-5);
          assert(vertical(ownHeads,here).some(y => Math.abs(y-here.y)<1e-4));
          assert(vertical(fs,next).some(y => Math.abs(y-next.y)<1e-4));
        }
      }
    }
  }, 120_000);

it("retains the insufficient-height refusal and ordinary road at a genuinely low crossing", async () => {
  const {map,joint:target,yaw} = crossing(1,108);
  const {joint,reports} = network(map,target,0);
  assert.equal(joint.route.tram,undefined);
  assert(reports.some(i => i.source === "Rail-viaduct" && i.code === "conflict"));
  const page = await openVectorGeneration(map).page({page:owner(joint.at),lod:2,
    crop:{min:{x:target.x-32,z:target.z-32},max:{x:target.x+32,z:target.z+32}}});
  const i = page.instances.find(p => p.id === joint.id);assert(i);
  assert.equal(faces(i,/^tram\./).length,0);
  const rootX=Math.floor(joint.at.x/8)*8, rootZ=Math.floor(joint.at.z/8)*8;
  const g=new SurfaceGrid({min:{x:rootX-32,z:rootZ-32},max:{x:rootX+32,z:rootZ+32}});
  for (const m of i.meshes) for (const _ of g.add(i,m)) { /* consume */ }
  for (const x of [-2,0,2]) for (let z=-10;z<=10;z+=.5) {
    const p=offset(joint.at,yaw,x,z);
    assert.equal(g.sample(p.x,p.z,joint.at.y)?.kind,"road");
  }
}, 120_000);
