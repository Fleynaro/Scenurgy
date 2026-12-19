import type { Context, Values } from "../contracts";

/** Signed metres in a local flank chart: X is away from motor paving,
 * positive Z is toward the street. The caller mirrors X on the other flank. */
export type FamilyBox = Readonly<{x0:number;x1:number;z0:number;z1:number}>;
type Use = "connection" | "swing-sweep" | "sand" | "quiet" | "slide-run";
type Role = "swing" | "sand" | "bench" | "slide" | "pergola";
type Kit = "swing-and-sand" | "slide-and-shade";
type Amount = Readonly<{ triangles:number; bytes:number }>;
type Tiers = readonly [Amount, Amount, Amount];
type Zone = Readonly<{ use:Use; box:FamilyBox }>;
type Piece = Readonly<{
  role:Role; use:Use;
  /** Anchor in the outward chart, before mirroring X. */
  x:number; z:number; yaw:number;
  classId:string; providerId:string; params:Values;
}>;
interface FamilyPlan {
  readonly kit:Kit;
  readonly zones:readonly Zone[];
  readonly pieces:readonly Piece[];
  /** 1.5 m square in the quiet floor, clear of seats and roof columns. */
  readonly quietTurn:FamilyBox;
  /** Near, Mid, Far. Estimate for admission, never an actual wire receipt. */
  readonly estimated:Tiers;
}
interface FamilySite {
  readonly context:Context;
  readonly room:FamilyBox;
  /** Existing certified gateway. Points on its already grounded cross edge
   * are not inferred from plausible nearby asphalt. */
  readonly mouth:Readonly<{x:number; z0:number; z1:number}>;
  /** Remaining budget at all three tiers; changing viewer LOD cannot change a use. */
  readonly remaining:Tiers;
  /** Check the full candidate shape against signed land, grade/water, cuts,
   * demolition, pathways and swept exclusions. False is never overridden. */
  readonly allows:(zone:Zone)=>boolean;
}
const walk=1.94, edging=.27, epsilon=1e-6;
const tiers=[0,1,2] as const;
const stock={
  swing:{classId:"swing",providerId:"public-space.swing",params:{
    seats:1,width:.52,depth:.32,height:2.08,clearance:.47,spread:.80,back:.18,
    frame:"metal",seatStock:"pad",round:true,brace:true,planks:4,girth:.067,wire:.012,swing:0,wear:.42,
  }},
  sand:{classId:"sandpit",providerId:"public-space.sandpit",params:{
    width:2.32,depth:1.55,rim:.25,paired:true,planks:3,ledge:.22,fill:.61,wear:.40,
  }},
  bench:{classId:"bench",providerId:"streetscape.waiting-seats",params:{
    places:3,width:.54,shell:"wood",armEnds:true,gap:0,wear:.17,
  }},
  slide:{classId:"play-slide",providerId:"public-space.play-slide",params:{
    width:.62,deck:1.08,run:2.29,ladder:.56,rungs:5,rail:.53,timberDeck:true,wear:.20,
  }},
  pergola:{classId:"pergola",providerId:"public-space.pergola",params:{
    span:2.85,depth:2.55,bays:1,height:2.34,post:.14,eaves:.23,rafters:9,laths:11,arch:0,
    supports:"timber",roofing:"timber",screen:0,turned:false,brace:.34,wear:.18,
  }},
} as const;

/** @param nearCount Measured Near stock triangles. @param midCount Mid.
 * @param farCount Far. @returns Estimate with spare geometry for all newly
 * surfaced strips. Reserve 192 bytes/triangle plus 32 KiB for non-mesh
 * overhead; callers must still charge the actual native packet on resolution. */
function charge(nearCount:number,midCount:number,farCount:number):Tiers {
  const amount=(t:number):Amount=>({triangles:t+192,bytes:(t+192)*192+32768});
  return [amount(nearCount),amount(midCount),amount(farCount)];
}
const estimates:Readonly<Record<Kit,Tiers>>={
  "swing-and-sand":charge(4208,2408,1192),
  "slide-and-shade":charge(7248,4472,1912),
};

/** @param r Candidate interval. @returns Whether it represents a nonempty
 * finite metric envelope, not an infinite budget or neighbour's window. */
function valid(r:FamilyBox) {
  return [r.x0,r.x1,r.z0,r.z1].every(Number.isFinite)&&r.x1-r.x0>epsilon&&r.z1-r.z0>epsilon;
}

/** @param a First occupied box. @param b Second. @returns True only if
 * their interiors intersect; shared course edges must remain legal. */
function overlaps(a:FamilyBox,b:FamilyBox) {
  return Math.min(a.x1,b.x1)-Math.max(a.x0,b.x0)>epsilon&&
    Math.min(a.z1,b.z1)-Math.max(a.z0,b.z0)>epsilon;
}

/** @param role Native asset selection. @param use Ground reservation.
 * @param x Chart anchor offset across the court. @param z Longitudinal
 * anchor. @param yaw Facing before applying the caller's X-hand mapping. */
function piece(role:Role,use:Use,x:number,z:number,yaw:number):Piece {
  return {role,use,x,z,yaw,...stock[role]};
}

/** @param site Already measured child-use flank and independently certified
 * access opening, not a speculative blank lot. @returns One indivisible
 * set of stock, activity reservations and connected footway, or nothing.
 * Affluence ranks independently feasible offers after hard fit conditions;
 * neither seed nor camera/LOD selects a layout. No geometry is produced
 * or written by this helper. */
export function planEstateFamilyKit(site:FamilySite):FamilyPlan|undefined {
  const {room,mouth,context,remaining,allows}=site;
  const affordability=context.cost??.4;
  if(context.region!=="russia"||(context.era!==undefined&&context.era!=="modern")||
    (context.landUse!==undefined&&context.landUse!=="mixed"&&context.landUse!=="residential")||
    context.density===0||(context.urbanDetail??1)<.74||(context.industry??0)>=.42||
    !Number.isFinite(affordability)||affordability<0||affordability>1||
    !valid(room)||![mouth.x,mouth.z0,mouth.z1].every(Number.isFinite)||mouth.x>room.x0+epsilon||
    room.x0-mouth.x>.50||mouth.z1-mouth.z0<walk-epsilon||remaining.length!==3||remaining.some(q=>
      !Number.isFinite(q.triangles)||!Number.isFinite(q.bytes)||q.triangles<0||q.bytes<0))return;
  const depth=room.z1-room.z0,width=room.x1-room.x0;
  if(width>24||depth>24||width<8||depth<7)return;
  // Trim the approved opening to a useful, wholly contained 1.94 m. A gate
  // outside the flank requires another owner, not a longer inferred path.
  const gate0=Math.max(room.z0,mouth.z0),gate1=Math.min(room.z1,mouth.z1);
  if(gate1-gate0<walk-epsilon)return;
  const gate=(gate0+gate1-walk)/2;
  const prefer:readonly Kit[]=affordability<.37
    ? ["swing-and-sand","slide-and-shade"]:["slide-and-shade","swing-and-sand"];
  for(const kit of prefer){
    const estimated=estimates[kit];
    if(tiers.some(i=>estimated[i].triangles>remaining[i].triangles||estimated[i].bytes>remaining[i].bytes))continue;
    const plans:{plan:FamilyPlan;distance:number}[]=[];
    for(const direction of [1,-1] as const){
      /** @param v Signed distance from the chosen local end. @returns Chart Z. */
      const zAt=(v:number)=>direction===1?room.z0+v:room.z1-v;
      const gateLocal=direction===1?gate-room.z0:room.z1-gate-walk;
      // Try the valid station nearest the real gate before bounded offsets;
      // keep an independently rechecked alternate when corners are clipped.
      const first=kit==="swing-and-sand"?2.80+edging:4.86+edging;
      const last=depth-edging-walk-(kit==="swing-and-sand"?3.20:0);
      if(last<first-epsilon)continue;
      const nearest=Math.max(first,Math.min(last,gateLocal));
      const stations=[...new Set([nearest,first,(first+last)/2,last])];
      for(const line of stations){
        const zones:Zone[]=[], pieces:Piece[]=[];
        /** @param use Semantic reservation. @param a Inner X offset.
         * @param b Outer X offset. @param s First longitudinal station.
         * @param t Last station. @returns Exact rectangle after end mirroring. */
        const put=(use:Use,a:number,b:number,s:number,t:number):Zone=>{
          const x=room.x0,z=zAt(s),other=zAt(t);
          const zone={use,box:{x0:x+a,x1:x+b,z0:Math.min(z,other),z1:Math.max(z,other)}};
          zones.push(zone);return zone;
        };
        /** @param role Provider alias. @param use Parent zone. @param a
         * Lateral chart offset. @param s Longitudinal station. @param yaw
         * Fixed native directional axis, reversed with the whole kit. */
        const add=(role:Role,use:Use,a:number,s:number,yaw=0)=>
          pieces.push(piece(role,use,room.x0+a,zAt(s),yaw+(direction===1?0:Math.PI)));
        const edge=width-edging,quietEdge=walk+edging;
        let reach:number,turnX:number;
        if(kit==="swing-and-sand"){
          // Swing axle is perpendicular to the long path. Its moving lane
          // runs across the garden, never along the feeder foot course.
          const sandLeft=edge-3.40,restRight=quietEdge+2.32,swingLeft=edge-5.20;
          if(restRight+.22>sandLeft||swingLeft<quietEdge)continue;
          put("swing-sweep",swingLeft,edge,line+walk,line+walk+3.20);
          put("sand",sandLeft,edge,line-2.80,line);
          put("quiet",quietEdge,restRight,line-2.24,line);
          add("swing","swing-sweep",(swingLeft+edge)/2,line+walk+1.60,Math.PI/2);
          add("sand","sand",(sandLeft+edge)/2,line-1.42);
          turnX=(quietEdge+restRight)/2;
          add("bench","quiet",turnX,line-1.82);
          reach=edge;
        }else{
          // The chute exits away from the single protected approach. Its
          // physical ladder ends ~0.17 m short of the adjoining link band.
          const slideLeft=edge-3.20,terraceRight=quietEdge+3.90;
          if(terraceRight+.22>slideLeft)continue;
          const start=line-4.86;
          put("slide-run",slideLeft,edge,start,line+walk);
          put("quiet",quietEdge,terraceRight,line-3.57,line);
          add("slide","slide-run",(slideLeft+edge)/2,start+3.02);
          add("pergola","quiet",(quietEdge+terraceRight)/2,line-1.79);
          turnX=(quietEdge+terraceRight)/2;
          add("bench","quiet",turnX,line-2.91);
          reach=slideLeft;
        }
        // Tile the existing gate return, short longitudinal strip and side
        // connection without physical overlays. Only the return may lie
        // outside the enclosed room, and even it must pass the site callback.
        if(room.x0-mouth.x>epsilon)put("connection",mouth.x-room.x0,0,gateLocal,gateLocal+walk);
        put("connection",0,walk,Math.min(gateLocal,line),Math.max(gateLocal+walk,line+walk));
        put("connection",walk,reach,line,line+walk);
        if(zones.some(({box})=>!valid(box)||box.x0<mouth.x-epsilon||box.x1>room.x1+epsilon||
            box.z0<room.z0-epsilon||box.z1>room.z1+epsilon)||
          zones.some((a,i)=>zones.slice(i+1).some(b=>overlaps(a.box,b.box)))||
          !zones.every(allows))continue;
        const turnEnd=zAt(line),turnStart=zAt(line-1.50);
        const quietTurn={x0:room.x0+turnX-.75,x1:room.x0+turnX+.75,
          z0:Math.min(turnStart,turnEnd),z1:Math.max(turnStart,turnEnd)};
        if(!allows({use:"quiet",box:quietTurn}))continue;
        plans.push({plan:{kit,zones,pieces,quietTurn,estimated},distance:Math.abs(line-gateLocal)});
      }
    }
    const best=plans.sort((a,b)=>a.distance-b.distance)[0];
    if(best)return best.plan;
  }
  return undefined;
}
