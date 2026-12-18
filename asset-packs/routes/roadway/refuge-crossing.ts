import type { Pavement } from "./paving";
import type { RoadSettings } from "./section";
import type { RoutePath } from "../core/index";

/** A refuge is tied to an existing at-grade arm's mouth, not a new road. */
export type RefugeEnd = "start" | "end";
export interface RefugeProfile {
  readonly end: RefugeEnd;
  readonly crossing: readonly [number, number];
  readonly width: number;
  readonly laneWidth: number;
  readonly cuts: readonly number[];
  readonly bank: (s: number) => number;
  readonly island: (s: number) => boolean;
  readonly inPocket: (s: number) => boolean;
}
export const minimumRefugeRoad = 20;
const minimumDrivingLane = 3;

/** Buy the median solely with surplus motor width. Never take pavement
 * from the two existing footways, assume a fifth lane, or accept a narrower
 * outside socket. Shapes taper back to the original lane centres before the
 * receiving road. The aisle through the island has zero vertical step. */
export function admitRefuge(path: RoutePath, p: RoadSettings, end: RefugeEnd): RefugeProfile {
  const width = Math.min(1.66, p.lanes*p.laneWidth - 4*minimumDrivingLane);
  if ((end !== "start" && end !== "end") || path.length < minimumRefugeRoad ||
      path.bend || path.rise || path.bank || p.holes || p.crossing || p.curb !== .15 ||
      p.lanes !== 4 || p.opposing !== .5 || width < 1.4-1e-8 ||
      Math.min(p.walkLeft,p.walkRight)<1.4)
    throw new RangeError("A refuge needs four full motor lanes, two walks and a flat approach");
  const half = width/2, near = 5.2, far = 7.1;
  const tail = Math.min(15.1,11.9+(path.length-minimumRefugeRoad)*.13);
  const profile = [[1.3,0],[1.71,.21*half],[2.24,.67*half],[3.1,half],[near,half],[far,half],
    [tail-2.2,half],[tail-1.2,.67*half],[tail-.48,.23*half],[tail,0]] as const;
  const station = (s: number) => end==="start" ? s : path.length-s;
  const crossing = end==="start" ? [near,far] as const : [station(far),station(near)] as const;
  function bank(s: number) {
    const d=station(s);
    for(let i=1;i<profile.length;i++){
      const a=profile[i-1]!,b=profile[i]!;
      if(d>=a[0]&&d<=b[0])return a[1]+(b[1]-a[1])*(d-a[0])/(b[0]-a[0]);
    }
    return 0;
  }
  return {
    end,crossing,width,laneWidth:(4*p.laneWidth-width)/4,
    cuts:profile.map(k=>station(k[0])).sort((a,b)=>a-b),bank,
    island:s=>station(s)>1.3 && station(s)<tail && (station(s)<near || station(s)>far),
    inPocket:s=>station(s)>1.3 && station(s)<tail,
  };
}

/** Render four physically separate swept motor strips and real walking
 * stock in the centre. There is no ordinary road mesh below the median.
 * Merge physical sample stations with the existing wearing-course grid.
 * Only a level section is admitted, so shoulders and foundations need no
 * extra curved samples and both original sockets stay byte-for-byte level. */
export function buildRefugePavement(row: Pavement, refuge: RefugeProfile) {
  const {skin,p,section}=row, running=section.running;
  const stations=[...new Set([...row.frames.map((_,i)=>row.station(i)),...refuge.cuts])].sort((a,b)=>a-b);
  for(let i=1;i<stations.length;i++){
    const a=stations[i-1]!,b=stations[i]!;
    if(b-a<1e-7)continue;
    const h0=refuge.bank(a),h1=refuge.bank(b);
    const edges=(h:number)=>[-running,-(running+h)/2,-h,h,(running+h)/2,running];
    const x=edges(h0),y=edges(h1);
    for(const [lane,k] of [0,1,3,4].entries()){
      skin.quad(row.id+".lane."+lane,"road",row.point(a,x[k]!),row.point(b,y[k]!),
        row.point(b,y[k+1]!),row.point(a,x[k+1]!),true);
    }
    if(h0+h1<=1e-8)continue;
    const raised=refuge.island((a+b)/2), height=raised?p.curb:0;
    const tag=row.id+(raised?".refuge.cap":".refuge.landing");
    const A=row.point(a,-h0,height),B=row.point(b,-h1,height),
      C=row.point(b,h1,height),D=row.point(a,h0,height);
    if(h0<=1e-8)skin.tri(tag,"walk",A,B,C,true);
    else if(h1<=1e-8)skin.tri(tag,"walk",A,B,D,true);
    else skin.quad(tag,"walk",A,B,C,D,true);
    if(raised){
      skin.quad(row.id+".refuge.kerb","kerb",row.point(a,-h0),row.point(b,-h1),B,A,true);
      skin.quad(row.id+".refuge.kerb","kerb",row.point(a,h0),D,C,row.point(b,h1),true);
    }
  }
  for(const [i,s] of refuge.crossing.entries()){
    const w=refuge.width/2;
    const a=row.point(s,-w),b=row.point(s,w),c=row.point(s,w,p.curb),d=row.point(s,-w,p.curb);
    if(i)skin.quad(row.id+".refuge.end","kerb",b,a,d,c,true);
    else skin.quad(row.id+".refuge.end","kerb",a,b,c,d,true);
  }
}

/** All markings follow the actual moving lane boundaries. The centre is
 * a two-stage walk, not a fifth running lane. Keep both zebra halves off
 * the flush landing; painted lines convey no drive collision. */
export function markRefuge(row: Pavement, refuge: RefugeProfile) {
  const {p,skin,section,path}=row;
  if(!p.stripe)return;
  const [a,b]=refuge.crossing, w=refuge.width/2, half=p.stripe/2;
  function line(tag:string,s0:number,s1:number,edge:(s:number)=>number) {
    const knots=[s0,...refuge.cuts.filter(t=>t>s0&&t<s1),s1];
    for(let j=1;j<knots.length;j++){
      const u=knots[j-1]!,v=knots[j]!,x=edge(u),y=edge(v);
      skin.quad(row.id+".refuge."+tag,"paint",row.point(u,x-half,.009),row.point(v,y-half,.009),
        row.point(v,y+half,.009),row.point(u,x+half,.009));
    }
  }
  const intervals=[[0,a-.24],[b+.24,path.length]] as const;
  for(const sign of [-1,1]){
    const edge=(s:number)=>sign*(section.running+refuge.bank(s))/2;
    for(const [lo,hi] of intervals){
      if(p.edgeLine)row.ribbon("refuge.outer","paint",lo,hi,sign*(section.running-.13)-half,sign*(section.running-.13)+half,.009);
      const period=Math.max(3.5,p.dash+p.gap);
      for(let d=lo;d<hi;d+=period)line("lane",d,Math.min(hi,d+Math.min(3,p.dash)),edge);
    }
  }
  const lo=refuge.cuts[0]!, hi=refuge.cuts.at(-1)!;
  for(const sign of [-1,1]) {
    if(!p.doubleLine && sign>0)continue;
    const x=sign*(p.doubleLine ? .85*p.stripe : 0);
    if(lo>.1)row.ribbon("refuge.median","divider",0,lo,x-half,x+half,.009);
    if(hi<path.length-.1)row.ribbon("refuge.median","divider",hi,path.length,x-half,x+half,.009);
  }
  const courses=[[-section.running,-w],[w,section.running]] as const;
  for(const [side,[start,stop]] of courses.entries()){
    const n=Math.max(2,Math.floor((stop-start)/.8)),step=(stop-start)/n;
    for(let j=0;j<n;j++)row.ribbon("refuge.zebra."+side+"."+j,"paint",a,b,
      start+(j+.22)*step,start+(j+.78)*step,.01);
  }
}
