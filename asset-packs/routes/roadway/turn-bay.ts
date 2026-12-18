import { offset, routeFrame, type Point, type RoutePath } from "../core/index";
import { RouteSkin } from "../core/skin";
import { pavedTop, type Footway } from "./footway";
import { measuredWidth } from "./interchange/verify";
import { roadPalette, roadPorts, roadSection, type RoadSettings } from "./section";

/** The tapered lane is part of one already surveyed public approach. */
export interface TurnBay {
  /** The five-lane socket; its opposite still has the four original lanes. */
  readonly end: "start" | "end";
  readonly originalWidth: number;
  /** Standing length before the two banks taper into the original stock. */
  readonly storage: number;
  readonly taper: number;
}

export const turningBayWidth = { min:20.5, max:22 } as const;

/** Shared swept right-of-way, also used before parcel and utility placement. */
export function turnBayWidthAt(wide:number,bay:TurnBay,d:number) {
  const a=Math.min(1,Math.max(0,(d-bay.storage)/bay.taper));
  return wide+(bay.originalWidth-wide)*a*a*(3-2*a);
}

export function turnBaySection(wide: RoadSettings, bay: TurnBay, length: number) {
  const old = (bay.originalWidth - wide.walkLeft - wide.walkRight - 2*wide.shoulder)/4;
  if (wide.lanes !== 5 || wide.laneWidth < 3.1 || old < 3.15 ||
      Math.abs(wide.walkLeft-wide.walkRight)>1e-7 || wide.walkLeft<1.85 ||
      wide.curb !== .15 || wide.crossing || wide.holes || wide.course !== "asphalt" ||
      !Number.isFinite(bay.storage) || !Number.isFinite(bay.taper) ||
      bay.storage<16 || bay.taper<24 || length<bay.storage+bay.taper+5 ||
      (bay.end!=="start"&&bay.end!=="end"))
    throw new RangeError("Turn pocket lacks a full-level standing lane and its transition");
  const width=roadSection(wide).width;
  if (width<turningBayWidth.min-1e-7 || width>turningBayWidth.max+1e-7)
    throw new RangeError("Turn pocket needs a separate wide paved reserve");
  const narrow = { ...wide, lanes:4, laneWidth:old, opposing:.5 };
  return { narrow, reach:bay.storage+bay.taper };
}

/** A right-hand-traffic approach is measured outward from the target hub.
 * All four through lanes have an uninterrupted corridor. Only the median-adjacent
 * inbound left-turn lane grows; the outbound carriageway never inherits it.
 * The two curb lines taper with the real strips instead of overlaying paint
 * on the old road. Keep the original walking height at both native sockets. */
export function projectTurnBay(path: RoutePath, p: RoadSettings, bay: TurnBay,
  lod: 0|1|2, signal?: AbortSignal, footway?: Footway) {
  signal?.throwIfAborted();
  if (path.bend || path.rise || path.bank || !footway || footway.postfit)
    throw new RangeError("Turn pocket requires a straight dry street bed");
  const {narrow,reach}=turnBaySection(p,bay,path.length);
  const skin=new RouteSkin("network",lod,roadPalette(p));
  const frame0=routeFrame(path,0), frame1=routeFrame(path,1);
  const base=bay.end==="start"?frame0:frame1, sign=bay.end==="start"?1:-1;
  function point(d:number,x:number,y=0):Point {
    return offset({...base,center:[
      base.center[0]+sign*d*base.forward[0],base.center[1],base.center[2]+sign*d*base.forward[2],
    ]},sign*x,y);
  }
  function bounds(d:number) {
    const a=Math.min(1,Math.max(0,(d-bay.storage)/bay.taper)), eased=a*a*(3-2*a);
    const lanes=p.laneWidth+(narrow.laneWidth-p.laneWidth)*eased;
    const middle=.5*p.laneWidth*(1-eased), edge=2*lanes+middle;
    return [-edge,-lanes-middle,-middle,middle,lanes+middle,edge] as const;
  }
  const stations=[0,bay.storage,reach,path.length,...Array.from({length:Math.ceil(reach/2.5)-1},(_,i)=>(i+1)*2.5)]
    .filter((d,i,all)=>d<=path.length&&all.indexOf(d)===i).sort((a,b)=>a-b);
  const sections=stations.map(bounds);
  const at=(d:number)=> {
    let i=0;
    while(i<stations.length-2 && stations[i+1]!<d)i++;
    const u=stations[i]!,v=stations[i+1]!,a=sections[i]!,b=sections[i+1]!;
    return a.map((x,j)=>x+(b[j]!-x)*(d-u)/(v-u));
  };
  const name="link.e0.turn-pocket";
  for(let i=1;i<stations.length;i++){
    const a=stations[i-1]!,b=stations[i]!, q=sections[i-1]!,r=sections[i]!;
    for(let k=0;k<5;k++){
      if(k===2 && q[3]!-q[2]!<1e-8)continue;
      const A=point(a,q[k]!), B=point(b,r[k]!), C=point(b,r[k+1]!), D=point(a,q[k+1]!);
      const tag=name+(k===2?".motor.left-storage":".motor.through."+k);
      if(k===2 && r[3]!-r[2]!<1e-8) skin.tri(tag,"road",A,B,D,true);
      else skin.quad(tag,"road",A,B,C,D,true);
    }
    for(const hand of [-1,1] as const){
      const k=hand<0?0:5;
      const aa=q[k]!,bb=r[k]!, ka=aa+hand*p.shoulder,kb=bb+hand*p.shoulder;
      const walk=hand<0?p.walkLeft:p.walkRight;
      const A=point(a,ka,p.curb),B=point(a,ka+hand*walk,p.curb);
      const C=point(b,kb+hand*walk,p.curb),D=point(b,kb,p.curb);
      const from=point(a,ka),to=point(b,kb),tag=name+(hand<0?".inbound":".outbound");
      if(hand<0){
        skin.quad(tag+".shoulder","verge",from,to,point(b,bb),point(a,aa),true);
        skin.quad(tag+".curb","kerb",from,A,D,to,true);
        pavedTop(skin,tag+".sidewalk",footway,A,B,C,D);
        skin.contactQuad(A,B,C,D);
        skin.quad(tag+".bed","base",B,point(a,ka-walk,-p.thickness),point(b,kb-walk,-p.thickness),C);
      } else {
        skin.quad(tag+".shoulder","verge",point(a,aa),point(b,bb),to,from,true);
        skin.quad(tag+".curb","kerb",to,D,A,from,true);
        pavedTop(skin,tag+".sidewalk",footway,D,C,B,A);
        skin.contactQuad(D,C,B,A);
        skin.quad(tag+".bed","base",C,point(b,kb+walk,-p.thickness),point(a,ka+walk,-p.thickness),B);
      }
    }
  }
  function paint(id:string, start:number,end:number, x:(v:number[])=>number, width:number, material="paint") {
    const knots=[start,...stations.filter(d=>start<d&&d<end),end];
    for(let i=1;i<knots.length;i++){
      const a=knots[i-1]!,b=knots[i]!;if(b-a<1e-5)continue;
      const l=x(at(a)),r=x(at(b)),h=.009;
      skin.quad(name+"."+id,material,point(a,l-width/2,h),point(b,r-width/2,h),point(b,r+width/2,h),point(a,l+width/2,h));
    }
  }
  const line=p.stripe;
  if(line){
    const from=.75, to=path.length;
    if(p.edgeLine)for(const k of [0,5])paint("edge",0,to,x=>x[k]!+(k===0?line:-line),line);
    for(const hand of (p.doubleLine?[-1,1]:[0]))paint("median",0,to,x=>x[3]!+hand*line*.9,line,"divider");
    const period=p.dash+p.gap;
    for(const k of [1,4])for(let s=from;s<to;s+=period)
      paint("through-guide",s,Math.min(s+p.dash,to),x=>x[k]!,line);
    paint("left-queue",from,Math.min(8.5,bay.storage),x=>x[2]!,line);
    for(let s=10;s<reach-3.2;s+=3.75)
      paint("left-entry",s,Math.min(s+1.55,reach-3.2),x=>x[2]!,line);
    // The existing zebra remains on the hub side of the seam. The stop line
    // and two directional arrows are on the actual inbound storage lane.
    const q=at(.95), h=.01;
    skin.quad(name+".stop-bar","paint",point(.79,q[0]!+.22,h),point(1.11,q[0]!+.22,h),
      point(1.11,q[3]!-.19,h),point(.79,q[3]!-.19,h));
    for(const z of [5.1,bay.storage-4]) {
      const F=(x:number,d:number)=>point(z+d,x,.012);
      skin.quad(name+".left-arrow","paint",F(-.16,0),F(-.16,1.65),F(.16,1.65),F(.16,0));
      skin.quad(name+".left-arrow","paint",F(-.16,0),F(.16,0),F(.16,-.68),F(-.16,-.48));
      skin.quad(name+".left-arrow","paint",F(.12,-.74),F(.12,-.40),F(.59,-.40),F(.59,-.74));
      skin.tri(name+".left-arrow","paint",F(.59,-1.01),F(.59,-.11),F(1.13,-.56));
      // Keep the two adjacent through arrows independent of the turning arrow.
      for(const k of [-1,-2]) {
        const x=k*p.laneWidth;
        skin.quad(name+".through-arrow","paint",F(x-.13,-.42),F(x-.13,1.57),F(x+.13,1.57),F(x+.13,-.42));
        skin.tri(name+".through-arrow","paint",F(x-.47,-.42),F(x+.47,-.42),F(x,-1.34));
      }
    }
  }
  const ports=([ "start","end" ] as const).flatMap(end=>roadPorts(path,end===bay.end?p:narrow)
    .filter(v=>v.id===end||v.id.startsWith(end+".")).map(v=>({...v,id:"link.e0."+v.id})));
  for(const port of ports)measuredWidth(skin.contact,{first:0,last:skin.contact.length},port);
  return {...skin.project(signal),ports,joins:0,gaps:[]};
}
