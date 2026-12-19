import { buildStructure, surveyedLayout, sockets } from "../../../asset-packs/star-wars/levels/mb2-sdestroyer/layout";

type Point = readonly [x:number,z:number];
type Floor = readonly [Point,Point,Point];
type Edge = readonly [Point,Point];
const step=.4;
const key=(x:number,z:number)=>x+","+z;
function put<T>(out: Map<string,T[]>, shape: readonly Point[], value:T, pad=0) {
  const x=shape.map(p=>p[0]), z=shape.map(p=>p[1]);
  for(let i=Math.floor((Math.min(...x)-pad)/step);i<=Math.floor((Math.max(...x)+pad)/step);i++)
    for(let j=Math.floor((Math.min(...z)-pad)/step);j<=Math.floor((Math.max(...z)+pad)/step);j++) {
      const k=key(i,j), existing=out.get(k);
      if(existing) existing.push(value); else out.set(k,[value]);
    }
}
const cross=(a:Point,b:Point,p:Point)=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
function support(p:Point,[a,b,c]:Floor) {
  const edges=[cross(a,b,p),cross(b,c,p),cross(c,a,p)];
  return edges.every(x=>x>=-1e-6) || edges.every(x=>x<=1e-6);
}
function blocked([x,z]:Point, [[a,b],[c,d]]:Edge,bodyClearance:number) {
  const u=c-a,v=d-b, length=u*u+v*v;
  const t=length>1e-12 ? Math.max(0,Math.min(1,((x-a)*u+(z-b)*v)/length)) : 0;
  return Math.hypot(x-a-u*t,z-b-v*t)<bodyClearance;
}

/** Lower-stock diagnostic: connected static raster contacts, not an
 * avatar sweep. Opening controllers, jumps, step-up and elevated ledges
 * are intentionally not simulated by this check. */
export function lowerRouteAtlas(candidate?:Float32Array, bodyClearance=.18) {
  const layout=surveyedLayout(), contacts=candidate??buildStructure(layout,1).contact;
  const floors=new Map<string,Floor[]>(), obstacles=new Map<string,Edge[]>();
  for(let i=0;i<contacts.length;i+=9) {
    const tri=[i,i+3,i+6].map(j=>[contacts[j]!,contacts[j+1]!,contacts[j+2]!] as const);
    const y=tri.map(p=>p[1]), lo=Math.min(...y),hi=Math.max(...y);
    const pts=tri.map(p=>[p[0],p[2]] as Point) as unknown as Floor;
    if(lo>=-.06 && hi<=.10 && Math.abs(cross(pts[0],pts[1],pts[2]))>1e-6) put(floors,pts,pts);
    for(const h of [.23,.83,1.43]) {
      if(h<=lo || h>=hi) continue;
      const cut: Point[]=[];
      for(let j=0;j<3;j++){
        const a=tri[j]!,b=tri[(j+1)%3]!;
        if((a[1]>h)===(b[1]>h)) continue;
        const t=(h-a[1])/(b[1]-a[1]);
        cut.push([a[0]+t*(b[0]-a[0]),a[2]+t*(b[2]-a[2])]);
      }
      if(cut.length===2) {
        const edge=[cut[0]!,cut[1]!] as const;
        put(obstacles,edge,edge,bodyClearance);
      }
    }
  }
  const stand=new Set<string>();
  const grid=(k: string)=>k.split(",").map(Number) as [number,number];
  const center=(x:number,z:number):Point=>[(x+.5)*step,(z+.5)*step];
  for(const [k,stock] of floors) {
    const pos=center(...grid(k));
    if(stock.some(t=>support(pos,t))&&!obstacles.get(k)?.some(e=>blocked(pos,e,bodyClearance))) stand.add(k);
  }
  const components=new Map<string,number>(), areas:number[]=[];
  for(const k of stand){
    if(components.has(k))continue;
    const id=areas.length, queue=[k];
    components.set(k,id);
    for(let h=0;h<queue.length;h++){
      const [x,z]=grid(queue[h]!);
      for(const peer of [key(x+1,z),key(x-1,z),key(x,z+1),key(x,z-1)]){
        if(!stand.has(peer)||components.has(peer)) continue;
        components.set(peer,id); queue.push(peer);
      }
    }
    areas.push(queue.length);
  }
  const mouths = layout.gates.flatMap(g=>([-1,1] as const).map(sign=>{
    const {at}=sockets(g,sign), a:[number,number]=[at[0],at[2]], axis=g.axis===0?0:1;
    const origin=center(Math.floor(a[0]/step),Math.floor(a[1]/step));
    const hits:{i:number,d:number,p:Point}[]=[];
    for(let q=-4;q<=4;q++) for(let r=-4;r<=4;r++){
      const p:Point=[origin[0]+q*step,origin[1]+r*step];
      const outward=sign*(p[axis]!-a[axis]!);
      const side=Math.abs(p[1-axis]!-a[1-axis]!);
      if(outward<.15||outward>1.18||side>.55) continue;
      const id=components.get(key(Math.floor(p[0]/step),Math.floor(p[1]/step)));
      if(id!==undefined) hits.push({i:id,d:Math.hypot(outward-.52,side),p});
    }
    hits.sort((x,y)=>x.d-y.d||areas[y.i]!-areas[x.i]!);
    return {gate:g.id,sign,comp:hits[0]?.i??null,point:hits[0]?.p??null};
  }));
  const counts=[...new Set(mouths.map(x=>x.comp))].map(i=>({i,n:mouths.filter(x=>x.comp===i).length,cells:i===null?0:areas[i]}));
  /** A static grid itinerary is just a proposal. Native clearance, support
   * and the exact fixed cargo, including low boxes, are rechecked on every step. */
  const itinerary=(from:Point,to:Point):readonly Point[]=>{
    const loc=([x,z]:Point)=>key(Math.floor(x/step),Math.floor(z/step));
    const a=loc(from),b=loc(to);
    if(!stand.has(a)||!stand.has(b)||components.get(a)!==components.get(b)) return [];
    const frontier=[a],prev=new Map<string,string>([[a,a]]);
    for(let i=0;i<frontier.length&&!prev.has(b);i++) {
      const current=frontier[i]!, [x,z]=grid(current);
      for(const p of [key(x+1,z),key(x-1,z),key(x,z+1),key(x,z-1)]) {
        if(!stand.has(p)||prev.has(p))continue;
        prev.set(p,current);frontier.push(p);
      }
    }
    const route:Point[]=[];
    for(let k=b;k!==a;k=prev.get(k)!)route.push(center(...grid(k)));
    return route.reverse();
  };
  return {cellSize:step,supportedCells:stand.size,counts,mouths,itinerary};
}
