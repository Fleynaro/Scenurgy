import { type V } from "../workshop/section";
import { ArenaFixture, contour, turnPoint, type Profile, type SkinDraw, type Stock } from "./skin";
import type { ArenaPlan } from "./index";

/** Common building envelope. Neither radius nor crop owns the public lip. */
export function layout(p: ArenaPlan) {
  const halfX = p.width / 2, lip = p.depth / 2;
  return {
    halfX, lip, roof: lip - .24,
    rinkX: halfX - .85, rinkZ: lip - 1.05, centreZ: -.28,
    deck: .17, top: p.headroom + p.rise + .18, gate: p.entryWidth / 2,
  };
}
type Site = ReturnType<typeof layout>;
const facets = [8, 5, 3] as const;
const rimStations = (l: 0|1|2) => 4 * (facets[l] + 1);
const columnX = (p:ArenaPlan,i:number) => (i/3-.5)*(p.width-.61);
const landingZ = (s:Site) => s.centreZ+s.rinkZ;
const landingY = (s:Site,z:number) => .05 + (s.deck-.05)*(s.lip-z)/(s.lip-landingZ(s));
/** Change a ring's horizontal recipe without reseeding its LOD. */
function heightRing(c: readonly Profile[], y: number, zShift: number): V[] {
  return c.map(({x,z}) => [x,y,z + zShift]);
}
function boxRing(x:number,z:number,r:number,y:number,zShift:number,level:0|1|2) {
  return heightRing(contour(x,z,r,facets[level]),y,zShift);
}

/** Floor plan edges. Curve groups follow their actual tangents.
 * The +Z front straight is split at the measured, permanently clear entry. */
function railEdges(s: Site, radius:number, level:0|1|2, thickness:number) {
  const a = contour(s.rinkX,s.rinkZ,radius,facets[level]);
  const b = contour(s.rinkX+thickness,s.rinkZ+thickness,radius+thickness,facets[level]);
  type Edge = readonly [Profile, Profile, Profile, Profile, boolean, boolean];
  const edges: Edge[] = [];
  for(let i=0;i<a.length;i++){
    const j=(i+1)%a.length, left=a[i]!, right=a[j]!, outerLeft=b[i]!, outerRight=b[j]!;
    if(Math.abs(left.z-s.rinkZ)>1e-8 || Math.abs(right.z-s.rinkZ)>1e-8)
      edges.push([left,right,outerLeft,outerRight,false,false]);
    else{
      const x=s.gate+.04;
      edges.push([left,{x,z:right.z},outerLeft,{x,z:outerRight.z},false,true],
        [{x:-x,z:left.z},right,{x:-x,z:outerLeft.z},outerRight,true,false]);
    }
  }
  return edges;
}

/** A complete wall and a rubber contact strip share the exact projected
 * ring stations. Offsetting corner radii preserves the tangent centres. */
function surround(f: ArenaFixture, p:ArenaPlan, s:Site) {
  const paint = (
    name:string, material:"metal"|"pad", y0:number, y1:number, thickness:number,
  ) => f.skin(name,"bumper",material,[0,y0,s.centreZ],2,l=>8*(rimStations(l)+1)+4,(d,l)=>{
    for(const [a,b,c,e,cutA,cutB] of railEdges(s,p.corner,l,thickness)) {
      const rx=(a.x+b.x)*.5,rz=(a.z+b.z)*.5,z=s.centreZ;
      const flip = Math.sign(thickness);
      const lows:V[]=[[a.x,y0,a.z+z],[b.x,y0,b.z+z],[c.x,y0,c.z+z],[e.x,y0,e.z+z]];
      const highs:V[]=[[a.x,y1,a.z+z],[b.x,y1,b.z+z],[c.x,y1,c.z+z],[e.x,y1,e.z+z]];
      d.quad(lows[0]!,lows[1]!,highs[1]!,highs[0]!,[-flip*rx,0,-flip*rz]);
      d.quad(lows[2]!,lows[3]!,highs[3]!,highs[2]!,[flip*rx,0,flip*rz]);
      d.quad(highs[0]!,highs[1]!,highs[3]!,highs[2]!,[0,1,0]);
      d.quad(lows[0]!,lows[1]!,lows[3]!,lows[2]!,[0,-1,0]);
      if(cutA)d.quad(lows[0]!,lows[2]!,highs[2]!,highs[0]!,[1,0,0]);
      if(cutB)d.quad(lows[1]!,lows[3]!,highs[3]!,highs[1]!,[-1,0,0]);
    }
  });
  paint("circuit.side-frame","metal",s.deck-.02,s.deck+.48,.125);
  paint("circuit.inner-contact","pad",s.deck+.12,s.deck+.28,-.035);
}

/** Native apron top matches the public walk y exactly. Threshold widths
 * remain pinned when panel, cab or roof details are culled. */
function flooring(f:ArenaFixture,p:ArenaPlan,s:Site) {
  f.skin("circuit.floor","track","trim",[0,s.deck,s.centreZ],2,l=>4*rimStations(l),(d,l)=>{
    const a=boxRing(s.rinkX,s.rinkZ,p.corner,.025,s.centreZ,l);
    const b=boxRing(s.rinkX,s.rinkZ,p.corner,s.deck,s.centreZ,l);
    d.strip(a,b,[0,0,s.centreZ],"outer");d.cap(b,[0,s.deck,s.centreZ]);d.cap(a,[0,.025,s.centreZ],false);
  });
  const z=landingZ(s);
  f.skin("boarding.apron","loading-apron","stone",[0,.05,s.lip],2,()=>10,d=>{
    const x=s.gate,y=.05,n=s.deck;
    const a:V=[-x,y,s.lip],b:V=[x,y,s.lip],c:V=[x,n,z],e:V=[-x,n,z];
    const a0:V=[-x,0,s.lip],b0:V=[x,0,s.lip],c0:V=[x,0,z],e0:V=[-x,0,z];
    d.quad(a,b,c,e,[0,1,0]);
    d.quad(a0,b0,b,a,[0,0,1]);d.quad(b0,c0,c,b,[1,0,0]);d.quad(e0,a0,a,e,[-1,0,0]);
    d.quad(a0,e0,c0,b0,[0,-1,0]);
  });
  f.foot("threshold",[0,0,s.lip-.12]);
  f.foot("rear",[0,0,-s.rinkZ+s.centreZ+.14]);
  f.datum("entry",[0,.05,s.lip]);
  f.datum("circuit",[0,s.deck,s.centreZ]);
  for(const sign of [-1,1] as const){
    const k=sign===-1?"west":"east", x=sign*(s.gate+.10);
    const key="boarding."+k, outer=s.lip-.16;
    // Both ends meet upright steel. The full 2*gate mouth is still unobstructed:
    // the posts and their entire footplates start outside that width.
    f.foot(k+"-boarding-post",[x,0,outer]);
    f.foot(k+"-boarding-jamb",[x,0,z]);
    f.box(key+".foot","footing","metal",[x,.028,outer],[.16,.056,.18],{solid:false});
    f.box(key+".jamb-foot","footing","metal",[x,.028,z],[.16,.056,.15],{solid:false});
    f.box(key+".outer-post","post","metal",[x,.375,outer],[.079,.75,.081]);
    f.box(key+".jamb","gate","metal",[x,(s.deck+.92)*.5,z],[.12,s.deck+.92,.13]);
    f.bar(key+".rail","handrail","trim",[x,.70,outer],[x,.82,z],.027,{solid:false});
    // The colored threshold line follows the two genuine slab grades, rather
    // than presenting a horizontal strip suspended over the sloping approach.
    const a=sign*(s.gate-.19)-.055,b=a+.11;
    f.skin(key+".sill-mark","marking","paint",[sign*(s.gate-.19),s.deck,z],1,()=>12,d=>{
      const ends=[[z-.56,s.deck],[z,s.deck],[z+.34,landingY(s,z+.34)]] as const;
      for(let i=1;i<ends.length;i++){
        const [z0,y0]=ends[i-1]!,[z1,y1]=ends[i]!,lift=.0012;
        d.quad([a,y0+lift,z0],[b,y0+lift,z0],[b,y1+lift,z1],[a,y1+lift,z1],[0,1,0]);
        d.quad([a,y0,z0],[a,y0+lift,z0],[a,y1+lift,z1],[a,y1,z1],[-1,0,0]);
        d.quad([b,y0,z0],[b,y0+lift,z0],[b,y1+lift,z1],[b,y1,z1],[1,0,0]);
      }
    });
  }
  // Steel tread joints are localized to the installed straight middle; the
  // curved corner bends remain the same material, not disguised with shading.
  for(let k=-3;k<=3;k++) {
    const z=s.centreZ+k*.82;
    f.box("circuit.tread-"+(k+3),"marking","metal",[0,s.deck+.0018,z],[2*(s.rinkX-.48),.0036,.014],{last:0,solid:false});
  }
}

const glyphs:Readonly<Record<string,readonly string[]>>={
  "А":["01110","10001","11111","10001","10001"],
  "В":["11110","10001","11110","10001","11110"],
  "Т":["11111","00100","00100","00100","00100"],
  "О":["01110","10001","10001","10001","01110"],
  "Д":["00110","01010","01010","11111","10001"],
  "Р":["11110","10001","11110","10000","10000"],
  "М":["10001","11011","10101","10001","10001"],
  "B":["11110","10001","11110","10001","11110"],
  "U":["10001","10001","10001","10001","01110"],
  "M":["10001","11011","10101","10001","10001"],
  "P":["11110","10001","11110","10000","10000"],
  "E":["11111","10000","11110","10000","11111"],
  "R":["11110","10001","11110","10010","10001"],
  "C":["01111","10000","10000","10000","01111"],
  "A":["01110","10001","11111","10001","10001"],
  "S":["01111","10000","01110","00001","11110"],
};

/** A letter is an addressed vector plate (no copied image or font license).
 * Each occupied texel-like square is true geometry facing the approach. */
function marquee(f:ArenaFixture,p:ArenaPlan,s:Site) {
  const z=s.roof-.11,y=p.headroom+.14;
  const word=p.cyrillic?"АВТОДРОМ":"BUMPER CARS";
  const scale=.078, contentSpan=word.length*6*scale;
  f.box("sign.box","plaque","paint",[0,y,z],[contentSpan+.95,.59,.16],{solid:false});
  f.box("sign.inner","frame","metal",[0,y,z+.087],[contentSpan+.62,.45,.022],{solid:false});
  for(let slot=0;slot<word.length;slot++){
    const c=word[slot], g=c?glyphs[c]:undefined;
    if(!g) continue;
    const x=-contentSpan*.5+slot*6*scale;
    const zf=z+.104;
    f.skin("sign.letter-"+slot,"marquee-letter","ivory",[x,y,zf],2,() => 50,d=>{
      for(let j=0;j<g.length;j++)for(let i=0;i<5;i++){
        if(g[j]?.[i]!=="1")continue;
        const a=x+i*scale,b=y+(2-j)*scale,s=scale*.9;
        d.quad([a,b,zf],[a+s,b,zf],[a+s,b+s,zf],[a,b+s,zf],[0,0,1]);
      }
    });
  }
}

/** Curve height above the portals. The same exact eave and ridge stations
 * remain at all LODs; only curves between them take fewer samples. */
function roof(f:ArenaFixture,p:ArenaPlan,s:Site) {
  const w=s.halfX,z=s.roof;
  const at=(x:number,t:number,u:number):V=>[x,p.headroom+p.rise*(1-t*t)+u,z*t];
  const ribCount=[12,8,4] as const;
  for(let bay=0;bay<p.bays;bay++){
    const a=-w+2*w*bay/p.bays,b=-w+2*w*(bay+1)/p.bays;
    f.skin("canopy.canvas-"+bay,"roof-panel",bay%3===1?"canvasBand":"canvas",[.5*(a+b),p.headroom+p.rise,0],2,
      l=>4*ribCount[l],(d,l)=>{
        const n=ribCount[l];
        for(let i=0;i<n;i++){
          const t=-1+2*i/n,u=-1+2*(i+1)/n;
          d.quad(at(a,t,.052),at(b,t,.052),at(b,u,.052),at(a,u,.052),[0,1,0]);
          d.quad(at(a,t,0),at(b,t,0),at(b,u,0),at(a,u,0),[0,-1,0]);
        }
      });
  }
  for(const sign of [-1,1] as const){
    const side=sign===-1?"rear":"front";
    const uprightZ=sign*(z-.22);
    // Full box section reaches both the canvas end and the post row. An eave
    // aligned only to the outer canvas edge leaves a gap behind the columns.
    f.box("canopy."+side+".eave","beam","metal",[0,p.headroom-.072,sign*(z-.11)],[p.width-.06,.19,.30],{solid:false});
    for(let i=0;i<4;i++){
      const x=columnX(p,i);
      f.foot(side+"-column-"+i,[x,0,uprightZ]);
      f.box("frame."+side+"-foot-"+i,"footing","stone",[x,.065,uprightZ],[.25,.13,.28],{solid:false});
      f.box("frame."+side+"-column-"+i,"post","metal",[x,p.headroom*.5,uprightZ],[.122,p.headroom,.126]);
      const elbow:V=[x+Math.sign(-x)*.77,p.headroom-.108,uprightZ];
      f.bar("frame."+side+"-brace-"+i,"brace","trim",[x,p.headroom-.92,uprightZ],elbow,[.032,.025],{last:1,solid:false});
    }
  }
  for(let station=0;station<=p.bays;station++){
    const x=(station/p.bays-.5)*(p.width-.07);
    // The upper face of a rib overlaps the fabric skin by 12 mm along the
    // same tessellated curve. Independent chord counts can make the fabric
    // float at Near or let the small ribs protrude through Far's canvas.
    const a=x-.028,b=x+.028,lo=-.088,hi=.012;
    f.skin("frame.rafter-"+station,"rafter","metal",at(x,0,0),station%2?1:2,l=>8*ribCount[l]+4,(d,l)=>{
      const n=ribCount[l];
      for(let i=0;i<n;i++){
        const t=-1+2*i/n,u=-1+2*(i+1)/n;
        d.quad(at(a,t,lo),at(b,t,lo),at(b,u,lo),at(a,u,lo),[0,-1,0]);
        d.quad(at(a,t,hi),at(b,t,hi),at(b,u,hi),at(a,u,hi),[0,1,0]);
        d.quad(at(a,t,lo),at(a,t,hi),at(a,u,hi),at(a,u,lo),[-1,0,0]);
        d.quad(at(b,t,lo),at(b,t,hi),at(b,u,hi),at(b,u,lo),[1,0,0]);
      }
      for(const end of [-1,1] as const)d.quad(at(a,end,lo),at(b,end,lo),at(b,end,hi),at(a,end,hi),[0,0,end]);
    });
  }
  if (p.backSlats) for(let k=0;k<3;k++){
    // The ends overlap each actual portal post, not a proportion guessed
    // from total width. Small steel saddle plates cap and seat both ends.
    const a=columnX(p,k)+.032,b=columnX(p,k+1)-.032,z=-s.roof+.276;
    for(let i=0;i<4;i++){
      const y=1.06+i*.30,last=i%2?1:2,key="drift.rear-"+k+"-slat-"+i;
      f.box(key,"lath","timber",[(a+b)*.5,y,z],[b-a,.13,.065],{last,solid:false});
      for(const e of [-1,1] as const){
        const x=e<0?a+.012:b-.012;
        f.box(key+(e<0?"-left-saddle":"-right-saddle"),"frame","metal",[x,y,z-.016],[.098,.161,.122],{last,solid:false});
      }
    }
  }
  if (p.marquee) marquee(f,p,s);
  if (p.lamps) for(let k=0;k<10;k++){
    const x=(k/9-.5)*p.width*.83;
    f.box("practical.front-"+k,"inlay","light",[x,p.headroom-.17,s.roof-.095],[.055,.05,.041],{last:k%2?1:2,solid:false});
  }
}

/** Operator counter remains off the axis even at the smallest compatible
 * dimensions; its wrap and glazing have independently bound parts. */
function booth(f:ArenaFixture,s:Site) {
  const x=-s.halfX+1.18,z=s.lip-.82;
  f.box("operator.foot","footing","stone",[x,.035,z],[1.62,.07,.95],{solid:false});
  f.box("operator.shut-back","wall","timber",[x,1.12,z-.44],[1.53,2.12,.043],{solid:false});
  for(const sign of [-1,1] as const) {
    f.box("operator.side-"+(sign+1),"wall","metal",[x+sign*.74,1.12,z],[.055,2.12,.86],{solid:false});
  }
  f.box("operator.bottom","wall","paint",[x,.57,z+.43],[1.43,1.01,.068],{solid:false});
  f.box("operator.glazing","window","glass",[x,1.48,z+.423],[1.27,.69,.03],{solid:false});
  f.box("operator.counter","counter","timber",[x,1.115,z+.44],[1.55,.07,.26],{solid:false});
  f.box("operator.roof","roof","metal",[x,2.19,z],[1.63,.09,1.02],{solid:false});
  f.box("operator.monitor","frame","pad",[x+.30,1.29,z+.21],[.25,.23,.12],{last:0,solid:false});
  f.box("operator.occupant-seat","seat","pad",[x-.27,.71,z-.03],[.35,.078,.34],{last:1,solid:false});
}

/** Stable two-row staging; car envelopes fit even in the smallest footprint.
 * Swap an odd fleet count on the same grid rather than squeezing separations. */
export function parking(p:ArenaPlan,s:Site) {
  return Array.from({length:p.cars},(_,i)=>{
    const col=i%5,row=Math.floor(i/5);
    const stagger=(i*17 + p.seed*13)%19;
    // Rotate the same three editable swatches through the fleet. Seed
    // varies phase and order without allowing a 6-of-8 monochrome accident.
    const shade=(p.seed+i*(p.seed%2?2:1))%3;
    const x=(col-2)*.40*(s.rinkX-.5);
    const z=s.centreZ+(row===0?-.37:.35)*s.rinkZ;
    return {pose:[x,s.deck,z] as V, yaw:(row === 0 ? 0 : Math.PI)+((stagger/18)-.5)*.22, shade};
  });
}

/** Rubber lower envelope, visible chassis and a genuine open cockpit.
 * The upper rim runs from an outside ring to a smaller recessed opening. */
function car(f:ArenaFixture,p:ArenaPlan,s:Site,c:ReturnType<typeof parking>[number],i:number){
  const {pose:at,yaw}=c, width=.66*p.carScale,depth=.96*p.carScale;
  const slot="cars."+i,turn=(x:number,y:number,z:number)=>turnPoint(at,yaw,x,y,z);
  const ring=(x:number,z:number,r:number,y:number,d:number,l:0|1|2)=>contour(x,z,r,facets[l]).map(v=>turn(v.x,y,v.z+d));
  const stock = (["navy","oxblood","ivory"] as const)[c.shade] as Stock;
  f.skin(slot+".chassis","chassis","metal",at,2,l=>4*rimStations(l),(d,l)=>{
    const a=ring(width*.92,depth*.91,.32,.045,0,l), b=ring(width*.95,depth*.96,.34,.13,0,l);
    d.strip(a,b,at,"outer");d.cap(b,turn(0,.13,0));d.cap(a,turn(0,.045,0),false);
  });
  f.skin(slot+".rubber-bumper","bumper","pad",at,2,l=>6*rimStations(l),(d,l)=>{
    const low=ring(width,depth,.36,.09,0,l), mid=ring(width+.041,depth+.045,.38,.141,0,l);
    const upper=ring(width*.99,depth,.365,.207,0,l), inside=ring(width*.89,depth*.94,.33,.207,0,l);
    d.strip(low,mid,at,"outer");d.strip(mid,upper,at,"outer");d.strip(upper,inside,at,"up");
  });
  f.skin(slot+".paint-shell","body-shell",stock,at,2,l=>8*rimStations(l),(d,l)=>{
    const waist=ring(width*.97,depth*.97,.34,.192,0,l);
    const crest=ring(width*.92,depth*.89,.32,.39,.035,l);
    const inner=ring(width*.73,depth*.60,.22,.36,-.115,l);
    const innerLow=ring(width*.69,depth*.54,.19,.203,-.105,l);
    d.strip(waist,crest,at,"outer");d.strip(crest,inner,at,"up");
    d.strip(inner,innerLow,at,"inner");d.cap(innerLow,turn(0,.203,-.105));
  });
  // All four supports register to the deck and scale inward with the
  // actual chassis, instead of drifting towards its rounded corners.
  for(const sx of [-1,1] as const)for(const sz of [-1,1] as const)
    f.box(slot+".caster-"+sx+"-"+sz,"support","pad",turn(sx*width*.70,.055,sz*depth*.61),[.16*p.carScale,.11,.17*p.carScale],{yaw:-yaw,solid:false});
  f.box(slot+".seat","seat","pad",turn(0,.28,-.22),[1.43*width,.12,.55*depth],{yaw:-yaw,solid:false});
  f.box(slot+".back","back","pad",turn(0,.446,-.46),[1.43*width,.32,.10],{yaw:-yaw,solid:false});
  f.box(slot+".dash","frame","metal",turn(0,.40,.43),[1.24*width,.13,.13],{yaw:-yaw,solid:false});
  f.bar(slot+".steering","hoop","pad",turn(-.18,.57,.322),turn(-.18,.53,.356),.11,{bore:.73,last:1,solid:false});
  for(const q of [-1,1] as const) {
    f.box(slot+".lens-"+(q+1),"window","glass",turn(q*.37,.31,.79*depth),[.134,.072,.084],{yaw:-yaw,last:1,solid:false});
  }
  if(p.pickups){
    const x=.59*width;
    // The prop stem starts in its chassis socket even when a wider shell
    // moves the exposed cockpit opening. Its upper tip is not a live contact.
    f.box(slot+".pole-socket","frame","metal",turn(x,.23,-.69*depth),[.09,.22,.09],{yaw:-yaw,last:1,solid:false});
    f.bar(slot+".pole","cable","trim",turn(x,.22,-.69*depth),turn(x,p.headroom-.17,-.74*depth),.015,{last:1,solid:false});
    f.box(slot+".cap","cap","pad",turn(x,p.headroom-.18,-.74*depth),[.11,.042,.10],{yaw:-yaw,last:1,solid:false});
  }
}

/** Compose physics ports, building kit and renderer-independent Bumper arena. */
export function composeArena(f:ArenaFixture,p:ArenaPlan) {
  const s=layout(p);
  flooring(f,p,s);
  surround(f,p,s);
  roof(f,p,s);
  booth(f,s);
  parking(p,s).forEach((c,i)=>car(f,p,s,c,i));
}
