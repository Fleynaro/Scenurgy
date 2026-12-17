import type { Area, Bounds, Line, XZ } from "../contracts";
import { owner, pageBounds, pointInPolygon } from "./geometry";
import { expand, featureBounds, pointBounds } from "./spatial";
import type { SurveyInput } from "../urban/district";
import type { Surface } from "../contracts";
import { offset } from "../urban/metric";
import { streets } from "../urban/network";

type Survey = Readonly<Omit<SurveyInput,"surveyAt"|"transitAt"> & { surface: Surface }>;
const station = (p: XZ) => Math.round(p.x*1e5)+":"+Math.round(p.z*1e5);

/** Verify the very same native graph that will trim and render the mouth.
 * An XZ endpoint inside a settlement polygon is not itself a connection:
 * the real owner must still fit the receiving arms, and both attached
 * materials must survive lane projection. No page is requested here. */
export function ruralPort(which: Line, terminal: XZ, survey: (bounds: Bounds) => Survey, receiver?: string) {
  const point = (at: XZ) => survey(pageBounds(owner(at)));
  const local = point(terminal);
  try {
    const graph = streets({ ...local, surveyAt: point, transitAt: survey }, local.surface);
    if (graph.issues.some(i => i.source === which.id)) return false;
    const links=new Map<string,{ to:string, rural:boolean, real:boolean }[]>();
    for (const { route, at, yaw, source } of graph.pieces)
      for (const leg of route.links) {
        if (leg.transitOnly) continue;
        const node = (i:number) => {
          const q=route.nodes[i]!;
          return station(offset(at,yaw,q.x,q.z));
        };
        const a=node(leg.from),b=node(leg.to);
        if (a===b) continue;
        for (const [from,to] of [[a,b],[b,a]] as const) {
          const list=links.get(from)??[];
          list.push({ to, rural:source===which.id, real:!receiver || source===receiver });
          links.set(from,list);
        }
      }
    const first=station(terminal), seen=new Set([first]), work=[first];
    let rural=false, existing=false;
    for(let i=0;i<work.length;i++)
      for(const edge of links.get(work[i]!)??[]){
        if(edge.rural)rural=true;
        else if (edge.real) existing=true;
        if(rural&&existing)return true;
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

type NativeTownPort = Readonly<{ at: XZ; approaches: readonly XZ[] }>;

/** Read actual baseline street junction centres and usable native terminals.
 * The authored polygon is the search domain, never the destination itself. */
export function publicTownPorts(town: Area, survey: (bounds: Bounds) => Survey, toward?: XZ): NativeTownPort[] {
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
    return [...nodes.values()].filter(n=>n.town&&n.dry&&n.adjacent.size<=3&&
      pointInPolygon(n.at,town.points)&&local.surface.wetDistance(n.at)>13)
      .map(n=>({at:n.at,approaches:[...n.adjacent.values()]}));
  } catch(error){
    if(error instanceof RangeError)return [];
    throw error;
  }
}
