import type { Vec3 } from "@scenurgy/contracts";
import { Structure, wallLift, type Paint, type Plane } from "./modules";
import { hangarWallRib, hangarRibCenter } from "./embedded-hangar-rib";

/** Real stepped stock on the reference wall. Local tuples are along the
 * wall, up from the deck and into the usable room, all in metres. Only the
 * last coordinate varies through shallow recesses and lens sockets. */
type Point = readonly [u:number,y:number,d:number];
type YawDetail=0|1;
type PanelSide=readonly [lo:number,hi:number];
const paint={
  face:"refit-panel",shade:"refit-panel-muted",edge:"refit-shoulder",
  pocket:"refit-gasket",light:"refit-diffuser",guide:"refit-blue",
} as const;

const dimensions={
  firstPanel:2.48, serviceLo:.46, serviceHi:2.35,
  mainLip:.19, mainBack:.134, pitch:1.55,
  servicePitch:.90, guidePitch:.298,
} as const;

const sort=(q:Plane)=>q.axis===0?q.sign>0:q.sign<0;

/** Emit a separate narrow perimeter and genuinely recessed face with no
 * overlapping planks below it. A seating depth is measured from the
 * exposed lip, not encoded as a highlight or dark line in a texture. */
class Wall {
  constructor(private readonly w:Structure,private readonly q:Plane) {}
  quad(id:string,mat:Paint,P:readonly [Point,Point,Point,Point]) {
    const lift=wallLift(this.q),Q=P.map(([u,y,d])=>lift(u,y,-d)) as [Vec3,Vec3,Vec3,Vec3];
    if(sort(this.q))this.w.panel(id,mat,Q[0],Q[3],Q[2],Q[1]);else this.w.panel(id,mat,...Q);
  }
  polygon(id:string,mat:Paint,P:readonly Point[]) {
    const point=wallLift(this.q);
    const Q=P.map(([u,y,d])=>point(u,y,-d)),rev=sort(this.q);
    for(let i=1;i<Q.length-1;i++)
      if(rev)this.w.facet(id,mat,Q[0]!,Q[i+1]!,Q[i]!);
      else this.w.facet(id,mat,Q[0]!,Q[i]!,Q[i+1]!);
  }
  plane(id:string,mat:Paint,a:number,b:number,l:number,h:number,inset:(y:number)=>number) {
    if(b>a+.01&&h>l+.01)this.quad(id,mat,[[a,l,inset(l)],[b,l,inset(l)],[b,h,inset(h)],[a,h,inset(h)]]);
  }
  /** The inside quadrilateral shares exact adjoining edges with the four
   * slanted cheeks. Nothing sits coplanar behind the face. */
  pocket(id:string,mat:Paint,[a,b]:PanelSide,[lo,hi]:PanelSide,inset:(y:number)=>number,w:number,h:number,drop:number,parting?:number) {
    if(b-a<2*w+.018||hi-lo<2*h+.02)return;
    const A:Point=[a,lo,inset(lo)],B:Point=[b,lo,inset(lo)],C:Point=[b,hi,inset(hi)],D:Point=[a,hi,inset(hi)];
    const I:Point=[a+w,lo+h,inset(lo+h)-drop],J:Point=[b-w,lo+h,inset(lo+h)-drop];
    const K:Point=[b-w,hi-h,inset(hi-h)-drop],L:Point=[a+w,hi-h,inset(hi-h)-drop];
    this.quad(id+".rim",paint.edge,[A,B,J,I]); this.quad(id+".rim",paint.edge,[B,C,K,J]);
    this.quad(id+".rim",paint.edge,[C,D,L,K]); this.quad(id+".rim",paint.edge,[D,A,I,L]);
    if(parting && parting>lo+h+.03 && parting<hi-h-.03){
      // A real open seam in the recessed sheet; the four outer lips
      // belong to one stamped part and need no duplicate center return.
      this.plane(id+".insert.lower",mat,a+w,b-w,lo+h,parting-.012,y=>inset(y)-drop);
      this.plane(id+".insert.upper",mat,a+w,b-w,parting+.012,hi-h,y=>inset(y)-drop);
    }else this.quad(id+".insert",mat,[I,J,K,L]);
  }
  /** Rounded capsule in the local vertical panel, or falling with the
   * slant of the foot/light socket. Circular tips use 4 arcs at Near and
   * 2 chords at Mid; the length and fit are identical at both tiers. */
  capsule(id:string,mat:Paint,u:number,lo:number,hi:number,r:number,inset:(y:number)=>number,lod:YawDetail) {
    if(lod===1){this.plane(id,mat,u-r,u+r,lo,hi,inset);return;}
    const count=4;
    const radius=Math.min(r,(hi-lo)*.49);
    const outline:Point[]= [];
    for(const [cy,theta] of [[lo+radius,Math.PI],[hi-radius,0]] as const)
      for(let i=0;i<=count;i++) {
        const a=theta+i*Math.PI/count,y=cy+radius*Math.sin(a);
        outline.push([u+radius*Math.cos(a),y,inset(y)]);
      }
    this.polygon(id,mat,outline);
  }
}

/** Angular guide apertures at the toe. The tapered dim housing and
 * jewel are separate polygons on the same shallow downstand. */
function sillGuide(W:Wall,id:string,l:number,r:number,lod:YawDetail) {
  const C=(y:number)=>.244-(y-.13)*.32;

  const y0=.155,y1=.429,d=(y:number)=>C(y)+.012,a=l+(r-l)*.24,b=r-(r-l)*.24;
  if(b-a<.025)return;
  if(lod===1){W.plane(id,paint.guide,a,b,y0,y1,d);return;}
  const tip=.045,u=(a+b)/2;
  W.polygon(id,paint.guide,[[u,y0,d(y0)],[b,y0+tip,d(y0+tip)],[b,y1-tip,d(y1-tip)],
    [u,y1,d(y1)],[a,y1-tip,d(y1-tip)],[a,y0+tip,d(y0+tip)]]);
}

/** The populated service band from the reference. Each pocket has a real
 * bevel in negative depth and distinct hatch/exposed hardware owners.
 * Some covers have a longitudinal rib and others a short latch. */
function services(W:Wall,id:string,l:number,r:number,lod:YawDetail,seed:number){
  if(r-l<.23)return;
  const count=Math.max(1,Math.round((r-l)/(lod===0?dimensions.servicePitch:1.53)));
  const pitch=(r-l)/count;
  const low=dimensions.serviceLo,high=dimensions.serviceHi, face=(y:number)=>.226-.038*(y-low);
  for(let i=0;i<count;i++) {
    const a=l+i*pitch+.021,b=l+(i+1)*pitch-.021,m=(a+b)/2, key=id+".cell"+i;
    if(lod===0) W.pocket(key,paint.shade,[a,b],[low,high],face,.050,.072,.036);
    else W.plane(key+".insert",paint.shade,a,b,low,high,y=>face(y)-.028);
    const inset=(y:number)=>face(y)-.019;
    W.plane(key+".crossbar",paint.face,a+.028,b-.028,1.42,1.52,y=>inset(y)+.011);
    if(lod===0) {
      // Small repeated channels divide the lower service face, not the
      // tall armor sheet. A false handle never obscures the blue floor edge.
      W.plane(key+".sill",paint.face,a+.033,b-.033,.64,.738,y=>inset(y)+.018);
      const side=(seed+i)%3!==0,m0=m+(side?-.12:.12);
      W.plane(key+".rib",paint.face,m0-.045,m0+.045,.75,1.42,y=>inset(y)+.018);
      if((seed+i)%3!==1)W.plane(key+".locking-flange",paint.edge,m-.104,m+.104,1.63,1.93,inset);
      // The tiny blind socket has four triangular facets at this scale;
      // keep the expensive round moulding for the visible light capsules.
      const d=(y:number)=>inset(y)+.009,hole=.046;
      W.polygon(key+".latch",paint.pocket,[[m,1.972,d(1.972)],[m+hole,2.017,d(2.017)],[m+hole,2.146,d(2.146)],
        [m,2.192,d(2.192)],[m-hole,2.146,d(2.146)],[m-hole,2.017,d(2.017)]]);
    }
  }
  // All service cells stop at y=.46. The separate lower guide assembly has
  // real gaps between blue lamps, without untextured areas at full LOD.
  W.plane(id+".guide-bed",paint.pocket,l,r,.128,.462,y=>.244-(y-.13)*.32);
  const studs=Math.max(1,Math.round((r-l)/(lod===0?dimensions.guidePitch:.41)));
  for(let i=0;i<studs;i++){
    const step=(r-l)/studs;
    sillGuide(W,id+".guide"+i,l+i*step+.013,l+(i+1)*step-.013,lod);
  }
}

/** High narrow armor panels: open shadow seam, stepped frame and a
 * neutral inner face. Larger repeat widths are broken into smaller
 * stock panels so upper walls do not read as flat gray rectangles. */
function skins(W:Wall,id:string,[l,r]:PanelSide,top:number,lod:YawDetail,seed:number) {
  if(r-l<.20)return;
  const n=Math.max(1,Math.round((r-l)/(lod===0?dimensions.pitch:2.30))),step=(r-l)/n;
  for(let i=0;i<n;i++) {
    const a=l+i*step+.017,b=l+(i+1)*step-.017,key=id+".skin"+i;
    const mat=(i+seed)%3===1?paint.shade:paint.face;
    if(lod===1) {
      W.plane(key+".insert",mat,a,b,dimensions.firstPanel,top,()=>dimensions.mainBack);
      continue;
    }
    // The true thin horizontal split sits indoors of the continuous
    // perimeter on some panels; it does not duplicate four metal bands.
    const split=(i+seed)%4!==2?5.56+((i+seed)%3)*.51:undefined;
    W.pocket(key,mat,[a,b],[dimensions.firstPanel,top],()=>dimensions.mainLip,.058,.078,dimensions.mainLip-dimensions.mainBack,split);
  }
}

/** Refined technical wall bay, for the photographed geometry near the
 * pilot. The host can reuse it along any of the original vertical room
 * coordinates. The concise Far facade remains separately authored.
 * All overlays are static trim; no aperture/walk contact has been moved. */
export function hangarWallDetail(w:Structure,q:Plane,id:string,a:number,b:number,top:number,lod:YawDetail,bay:number,optics:Structure=w){
  const W=new Wall(w,q),width=b-a;
  const u=hangarRibCenter(a,b);
  if(width<1.57) {
    skins(W,id,[a+.035,b-.04],top,lod,bay);
    services(W,id+".service0",a+.04,b-.04,lod,bay);
    return;
  }
  skins(W,id+".left",[a+.035,u-.276],top,lod,bay);
  skins(W,id+".right",[u+.276,b-.035],top,lod,bay+1);
  // Lower cap/waist is a sloped metal runner with few actual joins, not
  // one thick black horizontal stripe through the whole wall.
  W.quad(id+".waist",paint.edge,[[a+.018,2.346,.142],[b-.018,2.346,.142],
    [b-.018,2.456,.192],[a+.018,2.456,.192]]);
  hangarWallRib(w,q,id,u,Math.min(top,15.10),lod,optics);
  services(W,id+".service0",a+.037,u-.736,lod,bay);
  services(W,id+".service1",u+.402,b-.04,lod,bay+1);
}
