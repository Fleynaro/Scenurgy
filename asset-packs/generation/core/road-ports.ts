import type { Area, Bounds, Line, XZ } from "../contracts";
import { boundsOf, owner, pageBounds, pointInPolygon } from "./geometry";
import { type RuralRiverSpan } from "./rural-river";
import { expand, featureBounds, pointBounds } from "./spatial";
import type { SurveyInput } from "../urban/district";
import type { Surface } from "../contracts";
import { distance, offset } from "../urban/metric";
import type { RoadPiece, StreetLink } from "../urban/types";
import { allocate } from "../urban/projection";
import { streets } from "../urban/network";
import type { RuralReceiver } from "./road-continuation";

type Survey = Readonly<Omit<SurveyInput,"surveyAt"|"transitAt"> & { surface: Surface }>;
const station = (p: XZ) => Math.round(p.x*1e5)+":"+Math.round(p.z*1e5);

/** @param piece - A projected road assembly. @param index - Its local port.
 * @returns The actual projected port in signed world metres. */
function worldPort(piece: RoadPiece, index: number) {
  const n = piece.route.nodes[index]!;
  return offset(piece.at, piece.yaw, n.x, n.z);
}

/** @param pieces - The real projected road graph at the terminal owner.
 * @param terminal - Exact original town street station, world metres.
 * @param rural - Candidate country road identity. @param town - Existing town source.
 * @param arms - Outgoing points on every original projected urban arm, in metres.
 * @returns The actual retained local sockets if both roads meet the same
 * trimmed junction without erasing any arm. A nearby or newly stitched
 * approach cannot impersonate the proposed country mouth. */
function directTownMouth(
  pieces: readonly RoadPiece[], terminal: XZ, rural: string, town: string, arms: readonly XZ[],
) {
  const hub = pieces.find((p) => p.classId === "junction" && station(p.at) === station(terminal));
  if (!hub) return;
  const tips = new Set(hub.route.links.flatMap((leg) =>
    leg.transitOnly || leg.deck || leg.use ? [] : [station(worldPort(hub, leg.to))],
  ));
  const existing = new Map<string, XZ>(), attached = new Map<string, XZ>();
  for (const piece of pieces) {
    if (piece.classId !== "road" || (piece.source !== rural && piece.source !== town)) continue;
    for (const leg of piece.route.links) {
      if (leg.transitOnly || leg.deck || leg.use) continue;
      const a = worldPort(piece, leg.from), b = worldPort(piece, leg.to);
      if (distance(a, b) < 5.5) continue;
      for (const p of [a, b]) {
        const key = station(p);
        if (tips.has(key)) (piece.source === rural ? attached : existing).set(key, p);
      }
    }
  }
  const approach = attached.values().next().value;
  if (!approach || attached.size !== 1 || existing.size < arms.length) return;
  const dot = (a: XZ, b: XZ) =>
    ((a.x-terminal.x)*(b.x-terminal.x)+(a.z-terminal.z)*(b.z-terminal.z)) /
      (distance(a, terminal)*distance(b, terminal));
  // Native trimming moves a port along its own bearing, not into another
  // household's street. Also require at least one turn of 90° or less from
  // the new lane; a severe only exit isn't suitable for a country road.
  const continuing = [...existing.values()];
  if (arms.every((a) => continuing.some((b) => dot(a,b) > .998)) &&
      continuing.some((p) => dot(approach,p) <= 1e-5)) return continuing;
  return;
}


/** A close signed join is stricter than generic reachability: its old and
 * new arm must meet through one ordinary two-arm fillet (or share the exact
 * straight socket) at the same height and cross-section. A remote path or
 * an extra branch must not stand in for the short physical seam. */
function shortMouth(
  pieces: readonly RoadPiece[],
  terminal: XZ,
  which: Line,
  receiver: Extract<RuralReceiver, { shortEnd: XZ }>,
  contextAt: SurveyInput["contextAt"],
) {
  const { id, shortEnd, width } = receiver;
  const plain = (link: StreetLink) => link.width === width && !link.use &&
    !link.deck && !link.transitOnly && !link.bend && !link.raisedTramRoadBands;
  const section = (span: StreetLink, piece: RoadPiece) =>
    allocate(span, contextAt?.(piece.at, undefined, piece.context));
  type Profile = ReturnType<typeof section>;
  type Socket = XZ & { readonly y: number; readonly section?: Profile };
  const coherent = (a: Profile, b: Profile) => a.lanes === 2 && b.lanes === 2 &&
    a.laneWidth >= 2.3 && a.laneWidth === b.laneWidth && a.shoulder === b.shoulder &&
    a.walkLeft === a.walkRight && a.walkLeft === b.walkLeft && b.walkLeft === b.walkRight;
  const vertex = (piece: RoadPiece, i: number) => {
    const n = piece.route.nodes[i]!;
    return { ...worldPort(piece, i), y: piece.at.y + n.y };
  };
  const hub = pieces.find((p) => p.classId === "junction" && station(p.at) === station(terminal));
  const tips = new Map<string, Socket>();
  if (hub) {
    if (hub.route.links.length !== 2 || hub.route.tram?.length || hub.route.slipLane ||
        !hub.route.links.every(plain)) return false;
    for (const link of hub.route.links) {
      const tip = vertex(hub, link.to);
      tips.set(station(tip), { ...tip, section: section(link, hub) });
    }
    if (tips.size !== 2) return false;
  }
  const share = (source: string, from: XZ): Array<Socket & { readonly section: Profile }> => {
    const result: Array<Socket & { readonly section: Profile }> = [];
    for (const piece of pieces) {
      if (piece.classId !== "road" || piece.source !== source || piece.route.tram?.length) continue;
      for (const link of piece.route.links) {
        if (!plain(link)) continue;
        const a = vertex(piece, link.from), b = vertex(piece, link.to);
        const length = distance(a, b);
        if (length < 5.5) continue;
        for (const [at, away] of [[a, b], [b, a]] as const) {
          const key = station(at), tip = tips.get(key);
          if (hub ? !tip || Math.abs(tip.y - at.y) > .001 : key !== station(terminal)) continue;
          const dot = ((away.x - at.x) * (from.x - terminal.x) +
            (away.z - at.z) * (from.z - terminal.z)) / (length * distance(from, terminal));
          const profile = section(link, piece);
          if (dot >= .998 && (!tip?.section || coherent(tip.section, profile)))
            result.push({ ...at, section: profile });
        }
      }
    }
    return result;
  };
  if (which.points.length !== 2) return false;
  const [a, b] = which.points;
  const key = station(terminal);
  const away = a && station(a) === key ? b : b && station(b) === key ? a : undefined;
  if (!away) return false;
  const original = share(id, shortEnd), continuation = share(which.id, away);
  const [one] = original, [other] = continuation;
  return original.length === 1 && continuation.length === 1 && !!one && !!other &&
    (hub ? station(one) !== station(other) : station(one) === station(other)) &&
    Math.abs(one.y - other.y) <= .001 && coherent(one.section, other.section);
}


/** Traverse just the proposed dry road and the physical mouths at its
 * original tips. Generic town reachability could incorrectly certify two
 * disconnected halves linked via another publisher's roads. The entire
 * bypass must be its own connected, ordinary, at-grade motor course. */
function completeDryCourse(
  pieces: readonly RoadPiece[],
  which: Line,
  start: XZ,
  receiver: Extract<RuralReceiver, { dryCourse: unknown }>,
) {
  const end = receiver.dryCourse.end;
  const marked = new Set(which.points.map(station));
  const root = station(start), goal = station(end);
  if (root === goal || !marked.has(root) || !marked.has(goal)) return false;
  const course = new Map<string, Set<string>>(), originals = new Map<string, Set<string>>();
  const owned = new Set<string>(), terminals = new Map<string, Set<string>>();
  const bind = (map: Map<string, Set<string>>, at: string, to: string) => {
    const row = map.get(at) ?? new Set();
    row.add(to);
    map.set(at, row);
  };
  for (const piece of pieces) {
    const { source, route } = piece, where = station(piece.at);
    const dryRoad = source === which.id;
    if (dryRoad && (piece.classId === "bridge" || route.tram?.length ||
        route.links.some(l => l.deck || l.use || l.transitOnly))) return false;
    const localHub = piece.classId === "junction" && marked.has(where);
    if (!dryRoad && !localHub && source !== receiver.id && source !== receiver.dryCourse.road) continue;
    for (const edge of route.links) {
      if (edge.deck || edge.use || edge.transitOnly || edge.width !== which.width) continue;
      const a = station(worldPort(piece, edge.from)), b = station(worldPort(piece, edge.to));
      const n = route.nodes[edge.from]!, m = route.nodes[edge.to]!;
      // Keep precise vertical identity at both mouth sockets and at every
      // middle station; a different level is not a connected passage.
      const u = a + ":" + Math.round((piece.at.y + n.y) * 1000);
      const v = b + ":" + Math.round((piece.at.y + m.y) * 1000);
      if (u === v) continue;
      if (dryRoad || localHub) {
        bind(course, u, v); bind(course, v, u);
        if (dryRoad) { owned.add(u); owned.add(v); }
        if (a === root || a === goal) bind(terminals, a, u);
        if (b === root || b === goal) bind(terminals, b, v);
      } else {
        bind(originals, source, u); bind(originals, source, v);
      }
    }
  }
  const reaches = (from: readonly string[]) => {
    const seen = new Set(from), pending = [...from];
    for (const p of pending) for (const v of course.get(p) ?? [])
      if (!seen.has(v)) { seen.add(v); pending.push(v); }
    return seen;
  };
  const first = [...terminals.get(root) ?? []], last = [...terminals.get(goal) ?? []];
  if (first.length !== 1 || last.length !== 1 || owned.size < 4) return false;
  // At a mouth, one ordinary existing road shares the exact no-trim
  // socket (or one port of its two-arm fillet) with this proposal.
  const mouth = (p: string, address: string, source: string) => {
    const hub = pieces.find(q => q.classId === "junction" && station(q.at) === address);
    if (hub && hub.route.links.length !== 2) return false;
    const socket = originals.get(source);
    return socket?.has(p) || [...course.get(p) ?? []].some(q => socket?.has(q));
  };
  if (!mouth(first[0]!, root, receiver.id) || !mouth(last[0]!, goal, receiver.dryCourse.road)) return false;
  const reached = reaches(first);
  return reached.has(last[0]!) && [...owned].every(p => reached.has(p));
}

/** Verify the very same native graph that will trim and render the mouth.
 * An XZ endpoint inside a settlement polygon is not itself a connection:
 * the real owner must still fit the receiving arms, and both attached
 * materials must survive lane projection. No page is requested here. */
export function ruralPort(which: Line, terminal: XZ, survey: (bounds: Bounds) => Survey, receiver?: RuralReceiver) {
  const point = (at: XZ) => survey(pageBounds(owner(at)));
  const plannedCourse = receiver && typeof receiver !== "string" && "dryCourse" in receiver ? receiver : undefined;
  const local = plannedCourse ? survey(expand(boundsOf(which.points), 112)) : point(terminal);
  try {
    const graph = streets({ ...local, surveyAt: point, transitAt: survey }, local.surface);
    if (graph.issues.some(i => i.source === which.id ||
      (plannedCourse && (i.source === plannedCourse.id || i.source === plannedCourse.dryCourse.road)))) return false;
    if (plannedCourse) return completeDryCourse(graph.pieces, which, terminal, plannedCourse);
    if (receiver && typeof receiver !== "string" && "shortEnd" in receiver)
      return shortMouth(graph.pieces, terminal, which, receiver, local.contextAt);
    const links=new Map<string,{ to:string, rural:boolean, real:number }[]>();
    const socket = receiver && typeof receiver !== "string" && "socket" in receiver ? receiver : undefined;
    const mates = socket && directTownMouth(graph.pieces, terminal, which.id, socket.id, socket.socket);
    if (socket && !mates) return false;
    if (socket?.ruralTee && (!graph.pieces.some(p =>
      p.classId === "junction" && station(p.at) === station(terminal) &&
      p.route.links.length === 3 && p.route.links.every(l => !l.deck && !l.use && !l.transitOnly)) ||
      graph.pieces.some(p => p.source === socket.id && p.classId === "bridge" &&
        distance(p.at, terminal) < 85)))
      return false;
    if (socket && !socket.collector) return true;
    // A local street socket is not a proof of inter-town access to the
    // author's collector. Trace the surviving motor component from the
    // new mouth without using the new country link as a shortcut.
    const target = socket?.collector ?? (typeof receiver === "string" ? receiver : receiver?.id);
    const chord = receiver && typeof receiver !== "string" && "chord" in receiver
      ? receiver.chord : undefined;
    if(chord&&!graph.pieces.some(p=>p.classId==="junction"&&station(p.at)===station(terminal)&&
      p.route.links.filter(l=>!l.transitOnly).length===3))return false;
    function sides(a:XZ,b:XZ,dry:boolean,source:string) {
      if(target&&source!==target)return 0;
      if(socket?.collector && !dry) return 0;
      if(!chord)return 3;
      if(!dry)return 0;
      const [l,r]=chord, dx=r.x-l.x,dz=r.z-l.z, length=Math.hypot(dx,dz);
      if(length<.1)return 0;
      const across=(p:XZ)=>Math.abs((p.x-terminal.x)*dz-(p.z-terminal.z)*dx)/length;
      if(across(a)>.001||across(b)>.001)return 0;
      const along=(p:XZ)=>((p.x-terminal.x)*dx+(p.z-terminal.z)*dz)/length;
      const first=along(a),last=along(b);
      // Reject painted connections, a stub inside the fan, and the wrong
      // stroke on the same side. Both lists carry usable public road.
      return Math.max(first,last)<-2&&Math.abs(first-last)>3?1:
        Math.min(first,last)>2&&Math.abs(first-last)>3?2:0;
    }
    for (const { route, at, yaw, source, classId } of graph.pieces)
      for (const leg of route.links) {
        if (leg.transitOnly || (socket?.collector && (leg.use || leg.deck))) continue;
        const node = (i:number) => {
          const q=route.nodes[i]!;
          return offset(at,yaw,q.x,q.z);
        };
        const a=node(leg.from),b=node(leg.to),u=station(a),v=station(b);
        if (u===v) continue;
        const real=sides(a,b,!leg.deck&&classId==="road",source);
        for (const [from,to] of [[u,v],[v,u]] as const) {
          const list=links.get(from)??[];
          list.push({ to, rural:source===which.id, real });
          links.set(from,list);
        }
      }
    // The shared hub may be attributed to the new street even on its
    // old drive arms. Start at the proven original carriageway sockets,
    // then follow only the retained local motor graph from them.
    const work = socket?.collector && mates ? mates.map(station) : [station(terminal)];
    const seen = new Set(work);
    let rural=false, existing=0;
    for(let i=0;i<work.length;i++)
      for(const edge of links.get(work[i]!)??[]){
        if(edge.rural){
          if(socket?.collector) continue;
          rural=true;
        }else existing|=edge.real;
        if((rural || socket?.collector) && existing===3)return true;
        if(!seen.has(edge.to)){seen.add(edge.to);work.push(edge.to);}
      }
    return false;
  } catch(error) {
    // A discretionary country link may not consume the remaining space
    // of an already-complex authorial hub. Leave inability to fit optional.
    if (error instanceof RangeError) return false;
    throw error;
  }
}

/** The production graph must project exactly one normal deck, plus a
 * contiguous usable approach at both abutments. No wet road fragment or
 * same-river neighbour can act as a stand-in for this span. */
export function ruralBridge(road: Line, span: RuralRiverSpan, survey: (bounds: Bounds) => Survey) {
  const point = (at: XZ) => survey(pageBounds(owner(at)));
  const scope = survey(expand(boundsOf(span.abutment), 126));
  try {
    const graph = streets({ ...scope, surveyAt: point, transitAt: survey }, scope.surface);
    if (graph.issues.some(i => i.source === road.id)) return false;
    const decks = graph.pieces.filter(p => p.classId === "bridge");
    const spans = decks.filter(p => p.source === road.id);
    const deck = spans[0], link = deck?.route.links[0];
    if (spans.length !== 1 || !deck || deck.route.links.length !== 1 || !link?.deck ||
        !(Number(link.deck.piers) > 0) || link.use || link.transitOnly ||
        decks.some(p => p.source !== road.id && distance(deck.at,p.at) < 112))
      return false;
    let a = worldPort(deck,link.from), b = worldPort(deck,link.to);
    const [left,right] = span.abutment;
    if (distance(a,right)<distance(a,left)) [a,b] = [b,a];
    if (distance(a,left) > .04 || distance(b,right) > .04) return false;
    const approached = (p:XZ) => graph.pieces.some(leg =>
      leg.source === road.id && leg.classId === "road" && leg.route.links.some(l => {
        if (l.deck || l.use || l.transitOnly || l.width < link.width - .001) return false;
        const i = worldPort(leg,l.from), j = worldPort(leg,l.to);
        return distance(i,j) >= 4 && (station(p) === station(i) || station(p) === station(j));
      }));
    return approached(a) && approached(b);
  } catch(error) {
    if (error instanceof RangeError) return false;
    throw error;
  }
}

type NativeTownPort = Readonly<{ at: XZ; approaches: readonly XZ[] }>;

/** Read actual baseline street junction centres and usable native terminals.
 * The authored polygon is the search domain, never the destination itself. */
export function publicTownPorts(
  town: Area, survey: (bounds: Bounds) => Survey, toward?: XZ, exact?: true,
): NativeTownPort[] {
  const box = featureBounds(town);
  // The baseline origin audit stays small. At a larger receiving town,
  // inspect just the facing neighbourhood, never its whole road graph.
  if(!toward&&Math.max(box.max.x-box.min.x,box.max.z-box.min.z)>680)return [];
  const center={x:(box.min.x+box.max.x)/2,z:(box.min.z+box.max.z)/2};
  let localBox=box;
  if(toward){
    let closest=Infinity, edge=center;
    for(const [i,a] of town.points.entries()){
      const b=town.points[(i+1)%town.points.length]!, dx=b.x-a.x,dz=b.z-a.z;
      const length=dx*dx+dz*dz||1, portion=Math.max(0,Math.min(1,((toward.x-a.x)*dx+(toward.z-a.z)*dz)/length));
      const x=a.x+dx*portion,z=a.z+dz*portion,square=(x-toward.x)**2+(z-toward.z)**2;
      if(square<closest){closest=square;edge={x,z};}
    }
    const shaftX=center.x-edge.x,shaftZ=center.z-edge.z,len=Math.hypot(shaftX,shaftZ)||1;
    const focus={x:edge.x+shaftX/len*58,z:edge.z+shaftZ/len*58};
    localBox=expand(pointBounds(focus),94);
  }
  const point = (at: XZ) => survey(pageBounds(owner(at)));
  const local = survey(localBox);
  try {
    const graph = streets({ ...local, surveyAt: point, transitAt: survey }, local.surface);
    if (graph.issues.some(i=>i.source===town.id)) return [];
    type RoadNode = { at: XZ; adjacent: Map<string, XZ>; town: boolean; dry: boolean; };
    const nodes = new Map<string,RoadNode>();
    const get = (at: XZ) => {
      const key=station(at);
      let node=nodes.get(key);
      if (!node) {
        node={ at, adjacent:new Map(), town:false, dry:true };
        nodes.set(key,node);
      }
      return node;
    };
    for (const {route,at,yaw,source,classId} of graph.pieces)
      for (const leg of route.links) {
        if (leg.transitOnly) continue;
        const world = (n:number) => {
          const q=route.nodes[n]!;
          return offset(at,yaw,q.x,q.z);
        };
        const a=world(leg.from),b=world(leg.to),ka=station(a),kb=station(b);
        if(ka===kb)continue;
        for(const [from,to,key] of [[a,b,kb],[b,a,ka]] as const){
          const n=get(from);
          n.adjacent.set(key,to);
          n.town ||= source===town.id && leg.width>=4.8;
          n.dry &&= classId!=="bridge" && classId!=="interchange" && !leg.deck;
        }
      }
    // A projected arm tip can be several metres from its original street
    // station. It has native triangles, but asking for a road to that tip
    // would trigger terminal stitching instead of connecting those streets.
    const original = exact ? new Set(graph.kept.flatMap((r) => r.source === town.id
      ? [station(r.a), station(r.b)] : [])) : undefined;
    return [...nodes.values()].filter(n=>n.town&&n.dry&&n.adjacent.size<=3&&
      (!original || original.has(station(n.at))) &&
      pointInPolygon(n.at,town.points)&&local.surface.wetDistance(n.at)>13)
      .map(n=>({at:n.at,approaches:[...n.adjacent.values()]}));
  } catch(error){
    if(error instanceof RangeError)return [];
    throw error;
  }
}
