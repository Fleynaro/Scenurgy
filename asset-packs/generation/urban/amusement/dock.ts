import { fixtures } from "@scenurgy/public-space-pack";
import type { Asset, XYZ } from "../../contracts";

type Vec = readonly [number, number, number];
const xyz = (v: Vec): XYZ => ({ x: v[0], y: v[1], z: v[2] });

/** @param a - Already resolved public stock, with the *effective* settings.
 * Native support, port and all-tier bounds are separate from the visible
 * LOD. Never infer a boarding height from the lowest displayed triangle. */
function survey(a: Asset, signal?: AbortSignal) {
  const item = fixtures.find((f) => f.id === a.classId);
  if (!item || a.providerId !== "public-space." + a.classId) return;
  const { lod: _level, ...settings } = a.params;
  const plan = item.native.buildNative(settings, 2, signal).construction;
  const port = (key: string) => plan.attachments.find((t) => t.id === "datum." + key)?.pose.position;
  if (!plan.supports.length || plan.supports.some((s) => Math.abs(s.pose.position[1]) > 1e-6)) return;
  const { min, max } = plan.bounds;
  return { asset: { ...a, min: xyz(min), max: xyz(max) }, port };
}

/** @param ride - One registered carousel at the requested detail.
 * @param signal - Worker cancellation. Insist on a real chamfered
 * grounded first step at the approach port. A decorative band at that Z
 * or a guessed circular pavilion radius cannot stand in for a landing.
 * The station survey also checks the static crown fits behind the step
 * in every tier, so the entire ride can use normal disjoint envelopes. */
export function carouselThreshold(ride: Asset, signal?: AbortSignal) {
  if (ride.classId !== "carousel") return;
  const s = survey(ride, signal);
  if (!s) return;
  const foot = s.port("entry"), board = s.port("boarding"), centre = s.port("axis");
  if (!foot || !board || !centre) return;
  const reach = foot[2], radius = Number(ride.params.radius), half = Number(ride.params.aisle) / 2;
  if (![reach, radius, half].every(Number.isFinite) || !(half > 0 && reach > radius) ||
      foot[0] !== 0 || foot[1] !== 0 || board[0] !== 0 || board[1] !== centre[1] ||
      board[2] !== radius || centre[0] !== 0 || centre[2] !== 0 ||
      Math.abs(s.asset.max.z - reach) > 1e-4 || Math.abs(s.asset.min.y) > 1e-4) return;
  // A square AABB corner is empty on a milled tread. Measure both the
  // flat heel and the contact lip of the same retained tread. Its width
  // must return to the full authored aisle one bevel behind that lip.
  const corners: [number, number][] = [];
  let inner = Infinity;
  if (!vertices(ride, (key, x, y, z) => {
    if (key === "base.step.0" && Math.abs(y) < 1e-4) {
      corners.push([x,z]);
      inner = Math.min(inner, z);
    }
    return z <= reach + 1e-4;
  }) || !(inner < radius)) return;
  // Native rectangular section policy: two quarter-arc cuts, one, then
  // none at Far. Both milled versions share the same tangent stations.
  const bevel = ride.params.lod === "far" ? 0 : 0.15 * Math.min(half, (reach - inner) / 2);
  const touches = (x: number, z: number) =>
    corners.some(([u,v]) => Math.abs(x - u) < 1e-4 && Math.abs(z - v) < 1e-4);
  for (const side of [-1,1]) {
    if (!touches(side * (half - bevel), reach) || !touches(side * half, reach - bevel)) return;
  }
  return { asset: s.asset, reach };
}

/** @param a - One real rendered item. @param see - Visitor for each signed
 * member's indexed coordinates. Untagged or partially surveyed stock fails
 * closed: the open space under a wheel is not a blanket collision waiver. */
function vertices(a: Asset, see: (key: string, x: number, y: number, z: number) => boolean) {
  for (const m of a.meshes) {
    let next = 0;
    for (const range of m.surfaces ?? []) {
      if (range.firstIndex !== next || !range.indexCount) return false;
      next += range.indexCount;
      for (let i = range.firstIndex; i < next; ++i) {
        const k = Number(m.indices[i]) * 3;
        if (!see(range.part, Number(m.positions[k]), Number(m.positions[k+1]), Number(m.positions[k+2])))
          return false;
      }
    }
    if (next !== m.indices.length) return false;
  }
  return true;
}

/** @param wheel - Native frame and moving stock. @param entry - Docked
 * landing, canopy, gate and approach. @param hub - Real rotation axis.
 * @param dz - Signed offset of the slab from the wheel's local origin.
 *
 * A dropped cabin always keeps its local Z extent. For rotor parts the
 * largest radius of each triangle occurs at a vertex (convex norm), so
 * hubY − maxRadius bounds the bottom of EVERY angular pose. The tall
 * kiosk lies beyond the rotor; the rails below it. For the four diagonal
 * trestles prove that their entire inside faces lie outside a slanted
 * half-space containing the complete queue up to the canopy. */
function separated(wheel: Asset, entry: Asset, hub: Vec, dz: number) {
  const slope = Number(wheel.params.spread) * Number(wheel.params.radius) / hub[1];
  const side = Math.max(-entry.min.x, entry.max.x) + slope * entry.max.y + 0.06;
  let cabin = -Infinity, rotor = -Infinity, ceiling = Infinity, legs = 0;
  if (!vertices(wheel, (key, x, y, z) => {
    if (key.startsWith("rotor.")) {
      rotor = Math.max(rotor, z);
      ceiling = Math.min(ceiling, hub[1] - Math.hypot(x - hub[0], y - hub[1]));
      return true;
    }
    if (key.startsWith("car")) {
      cabin = Math.max(cabin, z);
      return true;
    }
    if (!key.startsWith("frame.")) return false;
    if (!key.includes(".side.")) return y > entry.max.y + 0.06;
    ++legs;
    const sign = key.includes(".side.-1.") ? -1 : 1;
    return sign * x + slope * y > side;
  })) return false;
  if (!legs || !Number.isFinite(rotor + ceiling + cabin) ||
      cabin + 0.02 > dz + entry.min.z) return false;
  let kiosk = Infinity, rail = -Infinity;
  if (!vertices(entry, (key, _x, y, z) => {
    if (key.startsWith("booth.")) kiosk = Math.min(kiosk, dz + z);
    else rail = Math.max(rail, y);
    return true;
  })) return false;
  // The arm swings towards the wheel. During this quarter-turn even its
  // most distant corner must stay on the slab side of the boarding datum.
  return Number.isFinite(rail + kiosk) && kiosk > rotor + 0.04 && rail < ceiling - 0.08 &&
    Math.hypot(Number(entry.params.lane) - 0.19, 0.068) < 1.18;
}

/** @param wheel - Observation-wheel provider. @param entry - Separate
 * admission provider. @param signal - Optional worker cancellation.
 * @returns One certified dock and the actual stair foot, or no court.
 * The signed separation test applies to this pair only, never to the
 * public walk, furniture or any unrelated occupied land. */
export function dock(wheel: Asset, entry: Asset, signal?: AbortSignal) {
  if (wheel.classId !== "observation-wheel" || entry.classId !== "ride-entry") return;
  const w = survey(wheel, signal), e = survey(entry, signal);
  if (!w || !e) return;
  const axis = w.port("hub"), door = w.port("boarding"), stop = e.port("boarding"), foot = e.port("entry");
  if (!axis || !door || !stop || !foot ||
      Math.abs(door[1] - stop[1]) > 1e-6 || door[0] !== stop[0] ||
      Math.abs(foot[1]) > 1e-6 || Math.abs(foot[2] - entry.max.z) > 1e-4) return;
  const dz = door[2] - stop[2];
  if (!separated(wheel, entry, axis, dz)) return;
  return {
    wheel: w.asset, entry: e.asset, dz,
    arrival: { x: foot[0], z: foot[2] + dz },
  };
}

/** @param ride - Already resolved native covered circuit.
 * @param signal - Current asset job. @returns The actual supported entry
 * width and extent. The park joins the approach to the apron, never the
 * farther roof/eave or an unsupported decorative facing edge. */
export function bumperThreshold(ride:Asset,signal?:AbortSignal) {
  if (ride.classId!=="bumper-cars") return;
  const certified=survey(ride,signal);
  if (!certified) return;
  const foot=certified.port("entry");
  const width=Number(ride.params.entryWidth);
  if (!foot || !Number.isFinite(width) || width<2.65 || width>3.2 ||
      Math.abs(foot[0])>1e-6 || Math.abs(foot[1]-.05)>1e-6 ||
      Math.abs(foot[2]-certified.asset.max.z)>1e-4) return;
  const reach=foot[2];
  // Probe across the clear physical mouth and 38 cm along the first
  // part of its gentle integral ramp. Do not demand that the native
  // top remain at y=.05 on the whole differently graded interior floor.
  const rows=[-.49,-.24,0,.24,.49].flatMap(x=>[0,.15,.38].map(station=>
    ({x:x*width,z:reach-station,station,found:false})));
  for (const mesh of ride.meshes)
    for(const part of mesh.surfaces?.length ? mesh.surfaces : [{part:mesh.part,firstIndex:0,indexCount:mesh.indices.length}]){
      if (part.part!=="boarding.apron"&&!part.part.endsWith(".boarding.apron"))continue;
      const vertex=(i:number)=>{
        const j=3*Number(mesh.indices[i]),p=mesh.positions;
        return {x:p[j]!,y:p[j+1]!,z:p[j+2]!};
      };
      for(let i=part.firstIndex;i<part.firstIndex+part.indexCount;i+=3){
        const a=vertex(i),b=vertex(i+1),c=vertex(i+2);
        const hx=b.x-a.x,hz=b.z-a.z,kx=c.x-a.x,kz=c.z-a.z,det=hx*kz-hz*kx;
        if (det> -1e-6) continue; // exclude underside, fascia and vertical faces
        for(const row of rows) {
          const dx=row.x-a.x,dz=row.z-a.z;
          const u=(dx*kz-dz*kx)/det,v=(hx*dz-hz*dx)/det;
          if(u< -1e-5 || v< -1e-5 || u+v>1+1e-5)continue;
          const y=a.y+u*(b.y-a.y)+v*(c.y-a.y);
          if(y>=.05-1e-4 && y<=.05+.12*row.station+1e-4)row.found=true;
        }
      }
    }
  if(!rows.every(r=>r.found)) return;
  return {asset:certified.asset,reach,width};
}
