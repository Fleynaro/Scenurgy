import type { Bounds, Line, XZ } from "../contracts";
import { owner, pageBounds } from "./geometry";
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
export function ruralPort(which: Line, terminal: XZ, survey: (bounds: Bounds) => Survey) {
  const point = (at: XZ) => survey(pageBounds(owner(at)));
  const local = point(terminal);
  try {
    const graph = streets({ ...local, surveyAt: point, transitAt: survey }, local.surface);
    if (graph.issues.some(i => i.source === which.id)) return false;
    const links=new Map<string,{ to:string, rural:boolean }[]>();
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
          list.push({ to, rural:source===which.id });
          links.set(from,list);
        }
      }
    const first=station(terminal), seen=new Set([first]), work=[first];
    let rural=false, existing=false;
    for(let i=0;i<work.length;i++)
      for(const edge of links.get(work[i]!)??[]){
        if(edge.rural)rural=true;
        else existing=true;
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
