import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import type { Bounds, Context, Lod, Surface, XZ } from "../contracts";
import { boundsOf, owner } from "../core/geometry";
import type { Obligation } from "../core/prepare";
import { offset, relative } from "./metric";
import type { RoadPiece } from "./types";

type Apron = NonNullable<Obligation["approach"]>;
type Point = XZ & { y: number };
type Shell = { at: Point; yaw: number; meshes: readonly GalleryMesh[] };
export type VenueStreet = (apron: Apron, lod: Lod) => Promise<Shell | undefined>;

/** Level stock only: projecting with a different terrain snapshot may
 * otherwise move an apparently valid edge after the driving surface fits. */
export function russianVenue(context: Context | undefined) {
  return context?.region === "russia" && (context.era === "modern" || context.era === undefined) &&
    !context.urbanRelief && context.density !== 0;
}

/** @param apron - Surveyed gate-to-kerb approach in world metres.
 * @returns Convex reservation, narrow at the original stadium gate and
 * wider at the public street. Allow only 12 cm of fitting play at either lip. */
export function precinctBoundary(apron: Apron): readonly XZ[] {
  const opening = (apron.precinct?.mouth ?? apron.width) / 2;
  const gate = apron.width / 2, length = apron.depth / 2 + 0.12;
  return [
    offset(apron.at, apron.yaw, -gate, -length),
    offset(apron.at, apron.yaw, gate, -length),
    offset(apron.at, apron.yaw, opening, length),
    offset(apron.at, apron.yaw, -opening, length),
  ];
}

/** @param apron - Source-pinned automatic venue, not a user stock request.
 * @returns One ungraded authored road span long enough to host the whole
 * original mouth away from a socket, drive saddle, bend or stacked route. */
export function venueStreetPiece(apron: Apron, pieces: readonly RoadPiece[]) {
  const street = apron.industrialStreet ?? apron.stadiumStreet;
  if (!street) return;
  const centre = (apron.depth + street.width) / 2;
  const found = pieces.filter((p) => {
    const r = p.route, link = r.links[0];
    if (p.source !== street.id || p.classId !== "road" || !link ||
        r.links.length !== 1 || r.drives?.length || r.tram?.length || r.turnHeads?.length ||
        link.deck || link.bend || link.use || link.width !== street.width) return false;
    const a = r.nodes[link.from], b = r.nodes[link.to];
    if (!a || !b || Math.abs(a.y-b.y)>0.001) return false;
    const x = relative(apron.at, apron.yaw, offset(p.at, p.yaw, a.x, a.z));
    const y = relative(apron.at, apron.yaw, offset(p.at, p.yaw, b.x, b.z));
    const margin = (apron.precinct?.mouth ?? apron.width) * 0.5 + 2;
    return Math.abs(x.z-centre)<0.002 && Math.abs(y.z-centre)<0.002 &&
      Math.min(x.x,y.x)<-margin && Math.max(x.x,y.x)>margin;
  });
  return found.length===1 ? found[0] : undefined;
}

/** @param apron - Surveyed industrial mouth on an authored service road.
 * @param piece - Native straight span at the identical station.
 * @returns One standard 3.8 m single-vehicle drop inside the wider gate.
 * Off-axis roads, missing host profiles and terminal sockets cannot acquire a cut. */
export function industrialDriveway(apron: Apron, piece: RoadPiece) {
  if (!apron.industrialStreet || venueStreetPiece(apron, [piece]) !== piece) return;
  const link = piece.route.links[0]!;
  const a = piece.route.nodes[link.from]!, b = piece.route.nodes[link.to]!;
  const q = relative(piece.at, piece.yaw, apron.at);
  if (Math.abs(b.x - a.x) > .001 || b.z - a.z < 10 ||
      q.z - a.z < 5 || b.z - q.z < 5 || Math.abs(q.x) < link.width / 2) return;
  return { station: q.z - a.z, side: q.x < 0 ? -1 as const : 1 as const };
}

type Face = readonly [Point,Point,Point];
type Socket = { z:number; y:number };
type Row = { x:number; streetX:number; venue:Socket; street:Socket };
const EPS = 1e-6;
const step = 0.002;

function upward(a:Point,b:Point,c:Point) {
  return (b.z-a.z)*(c.x-a.x)-(b.x-a.x)*(c.z-a.z)>EPS;
}

/** Tagged exterior walking triangles only; roof faces, top of standing
 * walls, asphalt and the decorative outer bevel cannot sponsor an entry. */
function courses(body:Shell, apron:Apron, route:boolean, includeFlushOuterStone=false,
  park=false, industrial=false) {
  const result:Face[]=[];
  const pivot=relative(apron.at,apron.yaw,body.at), turn=body.yaw-apron.yaw;
  const angle=Math.cos(turn), cross=Math.sin(turn);
  const half=(route ? apron.precinct?.mouth ?? apron.width : apron.width)/2, end=apron.depth/2;
  for(const m of body.meshes)for(const part of m.surfaces??[]){
    // A supported garden-side stone is the real exterior wearing course
    // beside the walk, not another lane or a bevel. A caller using this
    // receiver must still pass every ordinary depth, grade and native-row
    // check; vertical or physically absent edging never becomes a path.
    if(route?!(m.material==="routes:walk" ||
        m.material==="routes:kerb" && (part.part.endsWith(".street-lip") ||
          includeFlushOuterStone && part.part.endsWith(".garden-lip"))):
        !(park ? m.part !== "bedding" && (m.material === "paving" || m.material === "paving-edge")
          : industrial ? part.part === "yard.paving" || part.part === "yard.road"
            : part.part.startsWith("access.walk.")))continue;
    const point=(index:number):Point=>{
      const i=3*Number(m.indices[index]), x=Number(m.positions[i]), z=Number(m.positions[i+2]);
      return {x:pivot.x+angle*x+cross*z,z:pivot.z-cross*x+angle*z,y:body.at.y+Number(m.positions[i+1])};
    };
    for(let j=part.firstIndex;j<part.firstIndex+part.indexCount;j+=3){
      const a=point(j),b=point(j+1),c=point(j+2);
      // For the fair, fit the original horizontal top of the one
      // supplied plaza slab, never the outer bevel or foundation faces.
      if(park && !route && Math.max(a.y,b.y,c.y)-Math.min(a.y,b.y,c.y)>0.00005)continue;
      if(!upward(a,b,c) || Math.min(a.x,b.x,c.x)>half+EPS || Math.max(a.x,b.x,c.x)<-half-EPS)continue;
      if(route ? Math.max(a.z,b.z,c.z)<end-0.02||Math.min(a.z,b.z,c.z)>end+0.35
        : Math.max(a.z,b.z,c.z)<-end-0.35||Math.min(a.z,b.z,c.z)>-end+0.02)continue;
      result.push([a,b,c]);
    }
  }
  return result;
}

function section(face:Face,x:number) {
  const ends:Socket[]=[];
  for(let j=0;j<3;j++){
    const a=face[j]!,b=face[(j+1)%3]!, u=a.x-x,v=b.x-x;
    if(Math.abs(u)<=EPS)ends.push(a);
    if((u<-EPS&&v>EPS)||(u>EPS&&v<-EPS)){
      const t=u/(u-v);
      ends.push({z:a.z+(b.z-a.z)*t,y:a.y+(b.y-a.y)*t});
    }
  }
  ends.sort((a,b)=>a.z-b.z);
  const a=ends[0],b=ends.at(-1);
  return a&&b&&b.z-a.z>EPS?[a,b] as const:undefined;
}

function edge(faces:readonly Face[],x:number,nominal:number,street:boolean,publicCourt=false,parkRim=false) {
  const sections=faces.flatMap(face=>{const line=section(face,x);return line?[line]:[];});
  const available=sections.map(([a,b])=>street?a:b)
    .filter(p=>Math.abs(p.z-nominal)<0.28)
    .sort((a,b)=>street?a.z-b.z:b.z-a.z);
  const hit=available[0];
  if(!hit)return;
  // Require usable existing pavement INSIDE either lip, not a tiny optic
  // or the cut-off tip of a tessellated polygon. Solve heights using the
  // same section, admitting a mild native slope but no separate wall top.
  // This native slab's distinct 28 cm rim has an inner bevel at Near.
  // Read its own continuous wearing course, not an unrelated face behind
  // that profile break. Legacy precinct and sports tests are unchanged.
  const depth=parkRim ? [0.02,0.08,0.13,0.21] : publicCourt
    ? [0.02,0.13,0.27,0.6,0.97,1.39] : [0.02,0.13,0.27];
  for(const offset of depth){
    const z=hit.z+offset*(street?1:-1);
    if(!sections.some(([a,b])=>z>=a.z-EPS&&z<=b.z+EPS&&
      Math.abs(a.y+(b.y-a.y)*(z-a.z)/(b.z-a.z)-hit.y)<=0.025))return;
  }
  return hit;
}

function samePages(before:Bounds, after:Bounds) {
  const a=owner(before.min), b=owner({x:before.max.x-EPS,z:before.max.z-EPS});
  const l=owner(after.min), r=owner({x:after.max.x-EPS,z:after.max.z-EPS});
  return l.x>=a.x&&l.z>=a.z&&r.x<=b.x&&r.z<=b.z;
}

function grade(a:Point,b:Point,c:Point) {
  const ux=b.x-a.x, uy=b.y-a.y, uz=b.z-a.z, vx=c.x-a.x, vy=c.y-a.y, vz=c.z-a.z;
  const nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx;
  return Math.hypot(nx,nz)/Math.abs(ny);
}

function geometry(rows:readonly Row[], datum:number,bottom:number, park=false,
  industrial=false):GalleryMesh[]|undefined {
  const positions:number[]=[],normals:number[]=[],indices:number[]=[];
  const top=(x:number,p:Socket):Point=>({x,z:p.z,y:p.y-datum});
  const lower=(p:Point):Point=>({...p,y:bottom-datum});
  function quad(a:Point,b:Point,c:Point,d:Point) {
    const at=positions.length/3;
    // Triangles use their actual cross product; near-equal endpoint grades
    // can still put the two triangles in slightly different planes.
    for(const [p,q,r] of [[a,b,c],[a,c,d]] as const){
      const ux=q.x-p.x,uy=q.y-p.y,uz=q.z-p.z,vx=r.x-p.x,vy=r.y-p.y,vz=r.z-p.z;
      const n=[uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx];
      const length=Math.hypot(...n);
      if(length<=EPS)return false;
      const i=positions.length/3;
      for(const v of [p,q,r]){
        positions.push(v.x,v.y,v.z);
        normals.push(n[0]!/length,n[1]!/length,n[2]!/length);
      }
      indices.push(i,i+1,i+2);
    }
    return positions.length/3>at;
  }
  const end:(readonly [Point,Point])[]=[];
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1]!,b=rows[i]!;
    const p=top(a.x,a.venue),q=top(a.streetX,a.street),r=top(b.streetX,b.street),s=top(b.x,b.venue);
    const limit=park ? .052 : .12;
    if(!upward(p,q,r)||!upward(p,r,s)||grade(p,q,r)>limit||grade(p,r,s)>limit||!quad(p,q,r,s))return;
    end.push([p,q],[s,r]);
  }
  const deckCount=indices.length;
  for(let i=0;i<end.length;i+=2) {
    const [a,b]=end[i]!,[d,c]=end[i+1]!;
    if(!quad(lower(a),lower(d),lower(c),lower(b))||
        !quad(a,d,lower(d),lower(a)) || !quad(b,lower(b),lower(c),c)) return;
    if(i===0&&!quad(a,lower(a),lower(b),b))return;
    if(i===end.length-2&&!quad(d,c,lower(c),lower(d)))return;
  }
  const key=park?"amusement-court-entry":industrial?"industry-gate-entry":"venue-entry";
  const scope=park ? "/amusement/access" : industrial ? "/industry/access" : "/stadium/access";
  const part=parseLocalId(key,scope);
  const tread=parseLocalId(key+".walk",scope);
  const foundation=parseLocalId(key+".foundation",scope);
  return [{part,material:"paving",stock:"paving",color:[0.59,0.605,0.606],roughness:0.91,
    positions:new Float32Array(positions),normals:new Float32Array(normals),indices:new Uint16Array(indices),
    surfaces:[
      {part:tread,slot:tread,firstIndex:0,indexCount:deckCount},
      {part:foundation,slot:foundation,firstIndex:deckCount,indexCount:indices.length-deckCount},
    ]}];
}

/** @param apron - Surveyed axis, native gate width and optional wider public mouth.
 * @param venue - Actual supported stadium apron triangles.
 * @param walkway - Actual signed receiving street geometry, not an inferred kerb line.
 * @param ground - Shared terrain and wet-footprint field.
 * @param reserved - World-page ownership already granted to the complete approach.
 * @param datum - Pedestrian stock origin in world metres.
 * @param admit - Checks the actual footprint against local use and protection.
 * @param receiver - Flush-stone host, native low fair rim, or an industrial
 * wearing course to a lowered street. Other venue fit limits stay unchanged.
 * @returns One supported course between two ordered native lips. A precinct
 * fans out to a broad city footway without widening the original stadium
 * gate. Neither mode may extend to a page outside the accepted reservation. */
export function stadiumEntry(apron:Apron, venue:Shell, walkway:Shell, ground:Surface,
  reserved:Bounds, datum:number, admit:(walk:readonly XZ[])=>boolean, receiver?: "flush-stone" | "amusement" | "industry") {
  const park=receiver==="amusement", industrial=receiver==="industry";
  const mouth=apron.precinct?.mouth ?? apron.width;
  if(apron.width<2.1 || apron.width>(industrial?14:6) || apron.depth<3 ||
    apron.depth>(apron.precinct?16:8) || mouth<apron.width || mouth>18)return;
  const v=courses(venue,apron,false,false,park,industrial),
    w=courses(walkway,apron,true,receiver==="flush-stone" || industrial);
  if(!v.length||!w.length)return;
  const half=apron.width/2, streetHalf=mouth/2, end=apron.depth/2, flare=mouth/apron.width;
  // Transform native street vertices into the gate's station domain. Each
  // row retains two different lateral coordinates; both endpoint profiles
  // thus keep all their native breaks when the quad strip fans out.
  const pins=[-half,half];
  for(const [faces, scale] of [[v,1],[w,flare]] as const)
    for(const face of faces)for(const p of face){
      const x=p.x/scale;
      if(x>-half+EPS&&x<half-EPS)pins.push(x);
    }
  const stations=pins.sort((a,b)=>a-b).filter((p,i,a)=>i===0||p-a[i-1]!>0.0002);
  if(stations.length>(apron.precinct || industrial?32:18))return;
  const sample=(x:number)=>{
    const streetX=x*flare;
    const venue=edge(v,x,-end,false,false,park),street=edge(w,streetX,end,true,apron.sports);
    if(!venue||!street||Math.abs(venue.z+end)>0.17||Math.abs(street.z-end)>0.17||
      Math.max(venue.y,street.y)-Math.min(venue.y,street.y)>(park ? .25 : industrial ? .17 : .08)||
      Math.min(venue.y,street.y)<datum+(park ? .043 : .075)||Math.max(venue.y,street.y)>datum+0.38)return;
    return {x,streetX,venue,street};
  };
  const rows:Row[]=[];
  for(const x of stations){
    const row=sample(x);
    if(!row)return;
    const before=rows.at(-1);
    if(before){
      const mid=sample((before.x+row.x)/2);
      if(!mid||(["venue","street"] as const).some(k=>
        Math.abs(mid[k].z-(before[k].z+row[k].z)/2)>step||
        Math.abs(mid[k].y-(before[k].y+row[k].y)/2)>step))return;
    }
    rows.push(row);
  }
  const edgePoints=rows.flatMap(row=>[offset(apron.at,apron.yaw,row.x,row.venue.z),
    offset(apron.at,apron.yaw,row.streetX,row.street.z)]);
  const joined=boundsOf(edgePoints), first=rows[0]!,last=rows.at(-1)!;
  const lo=Math.min(...rows.map(row=>row.venue.z)),hi=Math.max(...rows.map(row=>row.street.z));
  const groundLoop=[offset(apron.at,apron.yaw,-half,lo),offset(apron.at,apron.yaw,half,lo),
    offset(apron.at,apron.yaw,streetHalf,hi),offset(apron.at,apron.yaw,-streetHalf,hi)];
  if(!samePages(reserved,joined)||!admit(groundLoop))return;
  const soil=ground.bearing?.(groundLoop);
  if(!soil||soil.max-soil.min>0.033||Math.abs(soil.max-datum)>0.025||
      [...edgePoints,apron.at].some(p=>ground.waterAt(p)!==undefined))return;
  const endpoints=[first.venue.y,last.venue.y,first.street.y,last.street.y];
  if(Math.min(...endpoints)<soil.max+(park ? .043 : .07))return;
  const stock=geometry(rows,datum,soil.min-0.012,park,industrial);
  return stock&&{meshes:stock, rise:(endpoints.reduce((a,b)=>a+b,0)/endpoints.length)-datum};
}
