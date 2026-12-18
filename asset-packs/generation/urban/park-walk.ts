import type { Area, Context, PageInput, Surface, XZ } from "../contracts";
import { boundsOf, dice, pointInPolygon } from "../core";
import { expand, spatialIndex, touches } from "../core/spatial";
import { roadY } from "./district";
import type { Parcel } from "./frontage";
import { address, corners, cut, distance, heading, occupies, offset, relative, sweep, within } from "./metric";
import type { streets } from "./network";
import { parkCourses, parkParams, parkSpineCourses, spineParams, type SpineWidth } from "./park-walk-paving";
import { parkRestAllowed, type SpineBays } from "./park-spine-bays";
import { planParkRoom } from "./park-rooms";
import type { Slot } from "./pockets";
import { allocate } from "./projection";
import type { AccessCurve } from "./quay-access-paving";

type Plan = ReturnType<typeof streets>;
type Side = -1 | 0 | 1;
type Bank = { id: string; source: string; at: XZ; yaw: number; length: number; radius: number; left: number; right: number };
type Candidate = {
  lot: Parcel;
  score: number;
  enrich?: (unclaimed: (bounds: Parcel["bounds"]) => boolean) => Parcel;
};
const modern = (c: Context) => c.region === "russia" &&
  (c.era === undefined || c.era === "modern") &&
  c.urbanDetail !== 0 && c.parkPaths !== 0 && (c.industry ?? 0) < 0.45 &&
  c.landUse !== "industrial" && c.landUse !== "service" && (c.cultivation ?? 0) < 0.16;
const parkWalkMinimum = 1.08;
const vetoAxes = ["parkPaths", "urbanDetail", "region", "era", "cultivation", "industry"] as const;

function overlaps(a: readonly XZ[], b: readonly XZ[]) {
  if (a.some(p => pointInPolygon(p, b)) || b.some(p => pointInPolygon(p, a))) return true;
  return a.some((p, i) => b.some((q, j) => {
    const x = a[(i + a.length - 1) % a.length], z = b[(j + b.length - 1) % b.length];
    return !!x && !!z && !!cut(x, p, z, q);
  }));
}
function endpoints(bank: Bank) {
  const pick = bank.length < 35 ? [3.4, 7.4] : [3.4, 7.4, 14.2, 24.1];
  return [...new Set([...pick, ...pick.map(t => bank.length - t), bank.length / 2])]
    .filter(t => t >= 3.35 && t <= bank.length - 3.35).sort((a, b) => a - b);
}

/** @param occupied - Existing residences, squares and quay approaches
 * are settled first. @param plan - The actual owned street stock.
 * @param input - Signed survey, not a fixture or camera. @param surface - Dry bearing.
 * @returns Short walks first, or one full-block spine when two drawn
 * frontages can receive a long, safely separated public connection.
 * The two footways, never the lane centre or an inferred stub, receive it.
 * No path from an anonymous field or around an explicit zero overlay. */
export function parkWalks(
  occupied: readonly Parcel[], plan: Plan, input: PageInput, surface: Surface,
): Parcel[] {
  const areas = input.map.features.filter((f): f is Area => f.kind === "area" && f.role === "field" &&
    !f.id.startsWith("~auto:") && (f.context?.parkPaths ?? 0) > 0);
  if (!areas.length || !surface.bearing) return [];
  const support = surface.bearing;
  const view = expand(input.bounds, 40);
  const lots = spatialIndex(occupied.map(value => ({ bounds: value.bounds, value })));
  const roads = spatialIndex(plan.paved.map(value => ({ bounds: value.run.bounds, value })));
  const stops = input.map.features.flatMap(f => {
    if (f.kind !== "area" || !f.context || !vetoAxes.some(k => f.context?.[k] !== undefined)) return [];
    const c = f.context;
    return c.parkPaths === 0 || c.urbanDetail === 0 ||
      (c.region !== undefined && c.region !== "russia") ||
      (c.era !== undefined && c.era !== "modern") ||
      (c.cultivation ?? 0) >= 0.16 || (c.industry ?? 0) >= 0.45
      ? [{ bounds: boundsOf(f.points), value: f.points }] : [];
  });
  const limits = spatialIndex(stops);
  const walks = spatialIndex(plan.pieces.flatMap(piece => {
    const { route, at, yaw } = piece, l = route.links[0];
    if (piece.classId !== "road" || route.links.length !== 1 || !l || l.bend || l.deck ||
        l.use || l.transitOnly || l.crossing || route.tram?.length || plan.heritage.has(piece.id))
      return [];
    const a = route.nodes[l.from], b = route.nodes[l.to];
    if (!a || !b || a.y !== 0 || b.y !== 0 || Math.abs(at.y - roadY) > 1e-5) return [];
    const section = allocate(l);
    const left = section.walkLeft ?? 0, right = section.walkRight ?? 0;
    if (Math.max(left, right) < parkWalkMinimum) return [];
    const first = offset(at, yaw, a.x, a.z), last = offset(at, yaw, b.x, b.z);
    const length = distance(first, last);
    if (length < 12) return [];
    return [{bounds: expand(boundsOf([first,last]), l.width / 2),
      value: { id: piece.id, source: piece.source, at: first, yaw: heading(first,last), radius: l.width / 2, length, left, right }}];
  }));
  const authoredStreets = new Set(input.map.features.flatMap(f => f.kind === "line" && f.role === "road" ? [f.id] : []));
  const sources = new Map(plan.pieces.map(p => [p.id, p.source]));
  const raw: Candidate[] = [];
  for (const area of areas) {
    const field = boundsOf(area.points);
    if (!touches(view, field)) continue;
    const eligible = walks(expand(field, 7)).sort((a,b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    // A cell is a selection scope, never geometry. Work only in the
    // current signed halo of a potentially long park.
    const best = new Map<string, Candidate>();
    /**
     * @param a - Start street bank. @param b - End bank (possibly the same physical run).
     * @param t - Start station in metres. @param u - End station.
     * @param aSign - Start park-facing side. @param bSign - End park-facing side.
     * @param bow - Signed inward handle length for a one-frontage excursion.
     * @param block - Additional topology of a two-street district spine.
     * Share the pocket/grade/reservation checks; use both physical mouths
     * and retain the actual park perimeter for the longer interior course.
     */
    const propose = (
      a: Bank, b: Bank, t: number, u: number, aSign: number, bSign: number,
      bow?: number, block = false,
    ) => {
      const from = offset(a.at, a.yaw, aSign * a.radius, t);
      const to = offset(b.at, b.yaw, bSign * b.radius, u);
      const len = distance(from,to);
      if (block ? len < 30 || len > 63 : len < 10 || len > 24.5) return;
      // End headings both point into the surveyed field. A street
      // parallel to the chord cannot masquerade as an aligned mouth.
      const alignment = block ? Math.min(aSign * relative(from,a.yaw,to).x,
        bSign * relative(to,b.yaw,from).x) / len : 0;
      if (block && alignment < .34) return;
      const chord = { x: (from.x + to.x) / 2, z: (from.z + to.z) / 2 };
      // For a same-bank curve both endpoints are at its kerb, but the
      // park authorizes the apex, not the midpoint of the kerb chord.
      const anchor = bow === undefined ? chord : offset(chord,a.yaw,aSign*.75*bow,0);
      const c = input.contextAt(anchor);
      if (!pointInPolygon(anchor, area.points) || !modern(c) || (c.parkPaths ?? 0) <= 0) return;
      const id = address(area.id, block ? "park-spine" : "park-walk", a.id, t.toFixed(3), b.id, u.toFixed(3));
      const seed = input.map.seed;
      const lead = bow ?? len * (0.30 + 0.06 * dice(seed, id + ":bend"));
      const curve: AccessCurve = [from, offset(from, a.yaw, aSign * lead, 0),
        offset(to, b.yaw, bSign * lead, 0), to];
      const sign = dice(seed, id + ":shelter") < 0.5 ? -1 : 1;
      const station = 5 + Math.floor(dice(seed, id + ":station") * 3);
      // A returning path should not fill the lawn with a widened sitting
      // bay. Its mean tangent follows the host; the park-facing sign is
      // the outside edge of the bow at the rest stations.
      const width: SpineWidth = alignment >= .88 && Math.abs(Math.cos(a.yaw-b.yaw)) > .94 &&
        (c.parkPaths ?? 0) >= .58 ? 3.2 : 2.4;
      const options: Side[] = block || (c.parkPaths ?? 0) < .44 ? [0]
        : bow === undefined ? [sign, sign === 1 ? -1 : 1, 0] : [aSign < 0 ? -1 : 1, 0];
      for (const side of options) {
        const rows = block ? parkSpineCourses(curve,width) : parkCourses(curve, side, station);
        if (!rows.length) continue;
        const points = rows.flatMap(q => [q.left, q.right]), bounds = boundsOf(points);
        const at = {x: (bounds.min.x+bounds.max.x)/2,z: (bounds.min.z+bounds.max.z)/2};
        const site = input.contextAt(at);
        if (!modern(site) || (site.parkPaths ?? 0) <= 0) continue;
        // Survey the stock strip first. Reuse exactly the same geometry
        // checks if an accepted park later proposes a larger public footprint.
        const survey = (rows: ReturnType<typeof parkSpineCourses>) => {
          const points = rows.flatMap(q => [q.left,q.right]), bounds = boundsOf(points);
          const section = (p: XZ, host: Bank, side: number) =>
            side * relative(host.at, host.yaw, p).x >= host.radius - 1e-7;
          if (points.some(p => !modern(input.contextAt(p)) || !section(p,a,aSign) ||
              !section(p,b,bSign) || surface.wetDistance(p) < 15 ||
              (surface.seaDistance?.(p) ?? Infinity) < 35)) return;
          if (input.reservations.some(r => touches(r.bounds, bounds))) return;
          const nearby = lots(expand(bounds, 0.08)), found = roads(bounds), veto = limits(bounds);
          let blocked = false;
          const footprint = [];
          for (let i = 1; !blocked && i < rows.length; i++) {
            const p = rows[i-1], q = rows[i];
            if (!p || !q) { blocked = true; break; }
            const quad = [p.left,p.right,q.right,q.left], box = boundsOf(quad);
            const axis = {x: q.x - p.x, z: q.z - p.z};
            const run = Math.min(distance(p.left,q.left),distance(p.right,q.right));
            footprint.push(box);
            const house = nearby.some(l => touches(l.bounds, expand(box, 0.08)) &&
              (l.roadWidth === 0 || overlaps(quad, corners(offset(l.at,l.yaw,0,(l.verge+l.kerbReach)/2),
                l.yaw, l.pavingWidth, l.depth + l.verge + l.kerbReach))));
            const g = support(quad);
            // The first/last mouth can extend a short way to the kerb
            // beyond the park boundary. It cannot follow an empty field.
            const inside = block ? i > 1 && i < rows.length - 1 : i >= 4 && i <= rows.length - 4;
            blocked = (inside &&
              (quad.some(v => !pointInPolygon(v, area.points) || (input.contextAt(v).parkPaths ?? 0) <= 0) ||
               ((bow !== undefined || block) && quad.some((v,j) => !within(area.points,v,quad[(j+1)%quad.length] ?? v,0))))) ||
              ["left","right"].some(k => {
                const p0 = k === "left" ? p.left : p.right, q0 = k === "left" ? q.left : q.right;
                return axis.x * (q0.x - p0.x) + axis.z * (q0.z - p0.z) <= 1e-5;
              }) ||
              Math.abs(q.y - p.y) > 0.052 * run || house ||
              !g || g.min < 4.999 || g.max > 5.001 || !!input.protectedLand?.(quad) ||
              !!input.landUseOverlap?.(quad, ["industrial", "service"]) ||
              veto.some(v => overlaps(quad,v)) ||
              found.some(f => f.id !== a.id && f.id !== b.id && occupies(quad, f.run));
          }
          return blocked ? undefined : { bounds, footprint };
        };
        const admission = survey(rows);
        if (!admission) continue;
        const {footprint} = admission;
        const w = bounds.max.x - bounds.min.x + 0.001, d = bounds.max.z - bounds.min.z + 0.001;
        const slots: Slot[] = [{ id, at, width: w, depth: d, y: 5,
          options: [{ classId: "public-paving",
            params: block ? spineParams(at,curve,width) : parkParams(at,curve,side,station) }] }];
        const rest = rows[station];
        if (side && rest && (site.urbanDetail ?? 1) >= 0.45 && input.lod < 2) {
          const bench = { x: rest.x + side * 2.23 * rest.side.x, z: rest.z + side * 2.23 * rest.side.z };
          const face = Math.atan2(-side * rest.side.x, -side * rest.side.z);
          const apron = [...rows.map(r => r.left), ...rows.map(r => r.right).reverse()];
          const feet = corners(bench, face, 1.92, 0.84);
          if (feet.every(p => pointInPolygon(p, apron) && side *
              ((p.x - rest.x) * rest.side.x + (p.z - rest.z) * rest.side.z) > 1.34))
            slots.push({ id: id + ":bench", at: bench, turn: face, y: 5 + rest.y, width: 2.75, depth: 2.75,
              streetside: "square", options: [{ classId: "bench",
                params: { places: 3, gap: 0, width: 0.54, shell: "wood", armEnds: false, armStep: 0 } }] });
        }
        const lot: Parcel = {
          id, at, yaw: 0, width: w, depth: d, bounds, pavingWidth: w, source: area.id,
          context: site, verge: 0, kerbReach: 0, roadWidth: 0, returns: [], parkWalk: { slots, footprint },
          density: site.density ?? 0.63, centerScore: 0, urbanity: 1, court: true,
          village: false, exposed: false, station: 0, count: 1, block: 0, corridor: a.id,
        };
        // An offset spine must never become the quota grid. Rank by
        // actual length, side seating, and a bounded per-seed preference.
        const key = block ? address(area.id,"spine")
          : address(area.id, Math.floor(at.x / 68), Math.floor(at.z / 68));
        const score = len - (side ? 1.1 : 0) + 1.2 * dice(seed, id + ":fit");
        const old = best.get(key);
        if (!old || score < old.score || (score === old.score && id < old.lot.id)) {
          // Positive walk intensity alone does not fill every green space.
          // Only the equipped whole-block programme can reserve interior
          // recesses, after the base spine's route selection is settled.
          const enrich: Candidate["enrich"] = block && len >= 34 && parkRestAllowed(site) ? unclaimed => {
            let bays: SpineBays = {first:0,second:0}, kept = admission;
            const furnishings: Slot[] = [];
            for (const [part, base] of [["first",7],["second",15]] as const) {
              const shift = Math.floor(dice(seed,id + ":rest-station:" + part) * 3);
              const aim = base + shift;
              const handed = (bays.first ? -Math.sign(bays.first)
                : dice(seed,id + ":rest-side") < 0.5 ? -1 : 1);
              for (const hand of [handed,-handed]) {
                const tryBays = {...bays,[part]:hand*aim};
                const wider = parkSpineCourses(curve,width,tryBays);
                const fit = survey(wider), row = wider[aim];
                if (!fit || !row || !unclaimed(fit.bounds)) continue;
                // The two fittings face the clear band. Their support
                // rectangles must lie on the common level portion, not
                // on a narrowing shoulder or reserved adjoining ground.
                const apron = wider.slice(aim-1,aim+2);
                const pad = apron.map(r=>r.left).concat(apron.map(r=>r.right).reverse());
                const set = (along: number, out: number): XZ => ({
                  x:row.x+hand*(row.side.x*out+row.side.z*along),
                  z:row.z+hand*(row.side.z*out-row.side.x*along),
                });
                const f = Math.atan2(-hand*row.side.x,-hand*row.side.z);
                const bench = set(-0.34,width/2+1.52), bin = set(1.05,width/2+1.68);
                const onPad = (p: XZ, w: number, d: number) => corners(p,f,w,d).every(q =>
                  pointInPolygon(q,pad) && parkRestAllowed(input.contextAt(q)) &&
                  hand*((q.x-row.x)*row.side.x + (q.z-row.z)*row.side.z) > width/2+0.45);
                if (!onPad(bench,1.92,0.84) || !onPad(bin,0.70,0.70)) continue;
                furnishings.push(
                  {id:id+":rest:"+part+":bench", at:bench, turn:f, y:5+row.y, width:2.55, depth:2.55,
                    streetside:"square", options:[{classId:"bench",
                      params:{places:3,gap:0,width:0.54,shell:"wood",armEnds:false,armStep:0}}]},
                  {id:id+":rest:"+part+":bin", at:bin, turn:f, y:5+row.y, width:0.75, depth:0.75,
                    streetside:"square", options:[{classId:"litter-bin"}]},
                );
                bays=tryBays;
                kept=fit;
                break;
              }
            }
            const room=planParkRoom(input,area,id,at,parkSpineCourses(curve,width,bays),quad=>{
              const box=boundsOf(quad), g=support(quad);
              return !!g && g.min>=4.999 && g.max<=5.001 && unclaimed(box) &&
                quad.every(p=>surface.wetDistance(p)>=15&&(surface.seaDistance?.(p)??Infinity)>=35) &&
                !input.reservations.some(r=>touches(r.bounds,box)) &&
                !lots(expand(box,.1)).some(l=>touches(l.bounds,box)) &&
                !roads(box).some(r=>occupies(quad,r.run)) &&
                !limits(box).some(mask=>overlaps(quad,mask));
            });
            if (!furnishings.length&&!room) return lot;
            // Keep the original route owner and pivot even when an
            // asymmetrical recess grows past its bounds into a next page.
            const extent = (axis: keyof XZ) => 2 * Math.max(at[axis]-kept.bounds.min[axis],
              kept.bounds.max[axis]-at[axis]) + 0.001;
            const widthM = extent("x"), depthM = extent("z");
            const extentBounds=room?boundsOf([kept.bounds.min,kept.bounds.max,room.bounds.min,room.bounds.max]):kept.bounds;
            return {...lot, bounds:extentBounds,width:widthM,depth:depthM,pavingWidth:widthM,
              parkWalk:{footprint:kept.footprint,...(room&&{room}),slots:[
                {id,at,width:widthM,depth:depthM,y:5,options:[{classId:"public-paving",
                  params:spineParams(at,curve,width,bays)}]},
                ...furnishings,
              ]}};
          } : undefined;
          best.set(key,{lot,score,...(enrich ? {enrich} : {})});
        }
        break;
      }
    };
    for (const a of eligible) for (const t of endpoints(a)) {
      const axis = offset(a.at, a.yaw, 0, t);
      if (!touches(expand(boundsOf([axis]), 24), view)) continue;
      for (const b of walks(expand(boundsOf([axis]), 34))) {
        if (a.id === b.id) continue;
        const bt = relative(b.at, b.yaw, axis);
        if (bt.z < 3.35 || bt.z > b.length - 3.35 || Math.abs(bt.x) < b.radius + a.radius + 8) continue;
        const bCentre = offset(b.at, b.yaw, 0, bt.z);
        const aSign = Math.sign(relative(a.at, a.yaw, bCentre).x);
        const bSign = Math.sign(bt.x);
        // Match the park-facing physical sidewalks, not the unrelated
        // bank across the carriageway. Both park mouths must already exist.
        if (!aSign || !bSign || (aSign < 0 ? a.left : a.right) < parkWalkMinimum ||
            (bSign < 0 ? b.left : b.right) < parkWalkMinimum) continue;
        propose(a,b,t,bt.z,aSign,bSign);
      }
    }

    if (best.size === 0) {
      // Only a genuinely single-frontage park can turn back to its own
      // street. Count physical paved sources before filtering footways:
      // loss of a facing sidewalk on a two-street site is not permission
      // to swap the requested connection for a different route.
      const touching = roads(expand(field, 7)).filter(p =>
        sources.has(p.id) && occupies(area.points,sweep(p.run.a,p.run.b,p.run.radius+5.25)));
      const adjacent = new Set(touching.flatMap(p => {
        const source = sources.get(p.id);
        return source ? [source] : [];
      }));
      const only = [...adjacent][0];
      if (adjacent.size === 1 && only && authoredStreets.has(only)) {
        for (const bank of eligible) {
          // A bent road may wrap the parcel under one source ID. Require
          // genuinely collinear physical frontage; do not mask a lost mouth.
          if (bank.source !== only || touching.some(p => [p.run.a,p.run.b].some(v =>
            Math.abs(relative(bank.at,bank.yaw,v).x)>.12))) continue;
          const stations = area.points.map(p=>relative(bank.at,bank.yaw,p));
          const lo = Math.max(3.35,Math.min(...stations.map(p=>p.z))+1.2);
          const hi = Math.min(bank.length-3.35,Math.max(...stations.map(p=>p.z))-1.2);
          // Probe only metres that the actual parcel has available.
          // Sparse shallow parcels prefer a compact curve; deeper frontage
          // can sustain a longer stay without leaving planted park land.
          for (const side of [-1,1]) {
            if ((side < 0 ? bank.left : bank.right) < parkWalkMinimum) continue;
            const depth = Math.max(...stations.map(p=>side*p.x))-bank.radius;
            if (depth < 5 || hi-lo < 11.6) continue;
            for (const [fraction, maximum] of [[.45,15.6],[.65,18.9]] as const) {
              const span = Math.max(10.5,Math.min(maximum,(hi-lo)*fraction));
              if (span > hi-lo-.3) continue;
              const lead = Math.min((depth-1.6)*1.22,span*(.46+.085*dice(input.map.seed,area.id+":promenade")));
              if (lead < 3.1) continue;
              for (const position of [.24,.5,.75]) {
                const t = lo+(hi-lo-span)*position;
                if (!touches(expand(boundsOf([offset(bank.at,bank.yaw,0,t)]),24),view)) continue;
                propose(bank,bank,t,t+span,side,side,lead);
              }
            }
          }
        }
      }
    }
    // A wide, multiblock green region requires a separate complete survey.
    // Avoid independent selections in opposite page clips of a huge Field.
    if (!best.size && Math.max(field.max.x-field.min.x,field.max.z-field.min.z) <= 112) {
      // A district-length connection is a fallback, not an extra parallel
      // strip beside an admitted shortcut or a way around missing sidewalks.
      // Only distinct roads actually drawn by the editor can be its mouths.
      // Bound the solver before its paired survey on a particularly long field.
      const banks = eligible.filter(bank=>authoredStreets.has(bank.source) &&
        occupies(area.points,sweep(bank.at,offset(bank.at,bank.yaw,0,bank.length),bank.radius+3.4)));
      if (banks.length <= 18) for (const a of banks) for (const t of endpoints(a)) {
        const axis = offset(a.at,a.yaw,0,t);
        if (!touches(expand(boundsOf([axis]),36),view)) continue;
        for (const b of banks) {
          if (a.source === b.source) continue;
          const bt = relative(b.at,b.yaw,axis);
          if (bt.z < 4.1 || bt.z > b.length - 4.1 ||
              Math.abs(bt.x) < a.radius+b.radius+26 || Math.abs(bt.x) > a.radius+b.radius+65) continue;
          const aSign = Math.sign(relative(a.at,a.yaw,offset(b.at,b.yaw,0,bt.z)).x);
          const bSign = Math.sign(bt.x);
          if (!aSign || !bSign || (aSign < 0 ? a.left : a.right) < 1.24 ||
              (bSign < 0 ? b.left : b.right) < 1.24) continue;
          propose(a,b,t,bt.z,aSign,bSign,undefined,true);
        }
      }
    }
    raw.push(...best.values());
  }
  const claims = spatialIndex(raw.map(value => ({ bounds: expand(value.lot.bounds, 9), value })));
  return raw.filter(s => touches(view, s.lot.bounds) &&
    !claims(expand(s.lot.bounds, 9)).some(p => p.score < s.score ||
      (p.score === s.score && p.lot.id < s.lot.id))).map(p =>
        p.enrich?.(bounds => !claims(expand(bounds,9)).some(q=>q!==p)) ?? p.lot);
}
