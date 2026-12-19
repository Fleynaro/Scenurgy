import type { Asset, Bounds, ResolveRequest, Values } from "../../contracts";
import { boundsOf, dice, pointInPolygon } from "../../core/geometry";
import { courtTrees } from "../garden";
import { bumperThreshold } from "./dock";
import type { ParkGroundLandscape, ParkGroundPocket } from "./ground-pockets";
import { crownStations, parkLand } from "./park-landscape";
import { parkGreens, type Want } from "./greens";
import { footprint, measure, type Part, type Stock } from "./landscape";

/** One millimetre is the editor's longitudinal resolution. Finer 0.1 mm
 * checks accept Float32 vertices without hiding a bad connection. */
const epsilon = .0001;
const datum = .05;
const setback = 1.6; // Minimum planted verge between a core lease and new paving.
const separation = .28; // Children stay inside the raised activity surfaces.
const openThroat = 2.4; // Clear cross-route between furniture/players.
const paving = "base.public-paving";
type Shape = Readonly<{ x0: number; x1: number; z0: number; z1: number }>;
type Role = "play" | "food" | "quiet";
type Wing = Readonly<{ side: number; inside: number; outside: number; role: "play" | "food" }>;

/** @param box - Native horizontal bounds, all LODs.
 * @returns The same court-local extent with named coordinate intervals. */
function shape(box: Bounds): Shape {
  return { x0: box.min.x, x1: box.max.x, z0: box.min.z, z1: box.max.z };
}

/** @returns An axis-aligned parcel between two signed X faces. */
function strip(x: number, far: number, z0: number, z1: number): Shape {
  return { x0: Math.min(x, far), x1: Math.max(x, far), z0, z1 };
}

/** @param a - First plot or member's measured footprint. @param b - Other
 * reservation. A shared course end is not an overlap; interiors must not cross. */
function cross(a: Shape, b: Shape, gap = -epsilon): boolean {
  return a.x0 < b.x1 + gap && a.x1 > b.x0 - gap && a.z0 < b.z1 + gap && a.z1 > b.z0 - gap;
}

/** @param pieces - Native children with stable metric pivots.
 * @returns Their measurements, not the orientation-specific round numbers used as proposals. */
function outer(pieces: readonly Part[]): Shape {
  return shape(boundsOf(pieces.flatMap(p => {
    const b = footprint(p);
    return [b.min,b.max];
  })));
}

const supports: Readonly<Record<Role, readonly string[]>> = {
  play: ["swing","play-slide","sandpit","climbing-frame"],
  food: ["park-table"],
  quiet: ["bench","pergola","fountain","planter"],
};

/** @param fitting - Child physically bearing on one *named* terrace.
 * @param pad - The intended wear surface, never a walk/street or another park.
 * @returns A narrow permission for support, only when the entire all-tier footprint
 * is inside the right terrace and the lowest construction face is exactly on it. */
export function districtFitting(fitting: Part, pad: Part): boolean {
  const role = pad.key === "park-play-pad" ? "play" : pad.key === "park-food-pad" ? "food" :
    pad.key === "park-quiet-pad" ? "quiet" : undefined;
  if (!role || fitting.on !== pad.key || pad.asset.providerId !== paving ||
      !supports[role].includes(fitting.asset.classId) ||
      Math.abs(fitting.at.y + fitting.asset.min.y - pad.at.y - pad.asset.max.y) > epsilon) return false;
  const b = shape(footprint(fitting)), s = shape(footprint(pad));
  return b.x0 >= s.x0 + separation - epsilon && b.x1 <= s.x1 - separation + epsilon &&
    b.z0 >= s.z0 + separation - epsilon && b.z1 <= s.z1 - separation + epsilon;
}

/** Preserve each native semantic range and its own material. Only the
 * bounded children's terrace receives a resilient wear layer instead
 * of dressed stone; the route network retains the real pedestrian stock. */
function rubber(asset: Asset, pier: boolean): Asset {
  return { ...asset, meshes: asset.meshes.map(m => ({
    ...m, material: "district-family-resilient-floor", stock: "rubber",
    color: pier ? [.34,.29,.23] : [.29,.34,.27], metallic: 0, roughness: .91,
  })) };
}

/** @param request - Same signed court, locale and quality as the stored rides.
 * @param pier - A passing midway exposes its wider lateral arm and two
 * terminal terraces; a garden uses a loop leaving a green interior.
 * @param main - Exact dock-to-circulation centreline. @param fixed - Existing
 * native rides, stairs and benches that may not move. @param stock - Native
 * provider resolver. @returns One complete larger public ensemble or nothing.
 *
 * Coordinates are native metres about the original wheel axle. Local +Z
 * faces the street, not a compass direction. The additions never cross
 * existing venue stock, make a second road connection, or create water.
 * Grow useful room widths around measured geometry; freeze the same metre
 * layout at every LOD. Large fit, grade, parcel use and native road entry
 * still belong to the outer world reservation. */
export async function districtGrounds(
  request: ResolveRequest, pier: boolean, main: Part, fixed: readonly Part[], stock: Stock,
): Promise<Readonly<{
  parts:readonly Part[];
  groundPockets:readonly ParkGroundPocket[];
  groundLandscape?:ParkGroundLandscape;
}> | undefined> {
  const pick = (role: string) => dice(request.seed, "court:district:" + role);
  // Compatibility with the vector road writer: longitudinal joints and
  // the perimeter lip all finish on integer millimetres.
  const mm = (metres: number) => Math.round(metres * 1000) / 1000;
  const benchSide = pick("green-side") < .52 ? 1 : -1;
  const playSide: -1|1 = pier ? benchSide : benchSide===1?-1:1;
  const c = request.context ?? {};
  const winter = Math.max(c.winter ?? 0,c.snow ?? 0) > .55;
  const b = shape(footprint(main));
  // Fit against all tiers, even when only one mesh is emitted. A
  // simplified lamp cap or tree crown must not move the outer circulation.
  const stable:Part[]=[];
  for(const p of fixed) {
    if(p.asset.classId==="public-paving" || p.asset.classId==="tree") { stable.push(p); continue; }
    const { lod:_lod, ...controls }=p.asset.params;
    const union=await measure(stock,request.lod,p.key,p.asset.classId,p.asset.providerId,controls);
    if (!union) return;
    stable.push({...p,asset:union});
  }
  const inner = outer(stable);
  const entry = Math.min((b.x1-b.x0)/2, pier ? 3.7 + .25*pick("door") : 2.65 + .45*pick("door"));
  const greenPlan = request.params?.siteGreens === true;
  // Give an intentionally planted arrival a little more room beyond
  // the cross concourse, rather than squeezing a grove into sightlines.
  const foreGreen = greenPlan ? 1.8+.75*pick("forecourt room") : 0;
  const outerZ = mm(b.z1 + (pier ? 13.7 : 16.2) + 2.2 * pick("entry length") + foreGreen);
  const heads = b.z1 + (pier ? 1.55 : 2.8);
  const concourse = pier ? 4.2 : 3.4;
  const rear = inner.z0 - (pier ? .35 : 8.1 + .9 * pick("grove depth"));
  const arrange = (side: number): Wing => {
    const width = side === playSide ? 3.05 : pier ? 3.85 : 3.35;
    const inside = side > 0 ? inner.x1 + setback : inner.x0 - setback;
    return { side, inside, outside: inside + side * width, role: side === playSide ? "play" : "food" };
  };
  const wings = [arrange(-1),arrange(1)] as const;
  const build = (key: string, kind: string, provider: string, values: Values) =>
    measure(stock,request.lod,key,kind,provider,values);
  const playZ = inner.z0 + (pier ? 10.4 : 11.8) + pick("family stop");
  const playSideDepth = pier ? 10.9 : 11.7;
  const playWing=wings.find(w=>w.role==="play")!;
  let arena:ReturnType<typeof bumperThreshold>, arenaZ:number|undefined;
  if (request.params?.bumperCars===true) {
    // The active side receives one more destination beyond the playground,
    // not another carousel on its plaza. Its position follows the REAL
    // full canopy width, with a planted separation to the closest use.
    const ride=await build("park-arena","bumper-cars","public-space.bumper-cars",{
      width:pier?16.4:15.4,depth:pier?11.8:11.4,entryWidth:2.65,
      cars:(pier?7:6)+Math.floor(3*pick("arena fleet")),cyrillic:c.region==="russia",
      backSlats:!pier||winter,pickups:!pier,corner:pier?2.05:1.74,
    });
    arena=ride && bumperThreshold(ride,request.signal);
    if (!arena || arena.width>playWing.outside*playWing.side-playWing.inside*playWing.side) return;
    const boundary=pier?inner.z0+.72:playZ-playSideDepth/2;
    // A quarter turn projects the pavilion's local +/- X eaves onto
    // local park Z. Use the forward half span of the actual canopy.
    const positiveSpan=playWing.side>0?arena.asset.max.x:-arena.asset.min.x;
    arenaZ=boundary-positiveSpan-.65;
  }
  const holding: Part[] = [];
  const reserved: Shape[] = stable.map(p => shape(footprint(p)));
  /** @param id - Native construction role. @param rect - Proposed exact
   * edges, no overlap or landscaping paint. @param play - Rubber wear stock.
   * @returns Same-height physical course, with support at the complete
   * seams. The zero-skew native road return stock has square ends in all LODs. */
  async function pad(id: string, rect: Shape, play = false): Promise<Part | undefined> {
    const w = rect.x1 - rect.x0, d = rect.z1 - rect.z0;
    if (reserved.some(q=>cross(rect,q)) || w < 1 || d < 1 || w > 60 || d > 45) return;
    const x = (rect.x0+rect.x1)/2, z = (rect.z0+rect.z1)/2;
    const r = await stock(id,"public-paving",paving,{width:w,depth:d,rise:datum,side:1,skew:0});
    const a = r.asset;
    if (!a || a.providerId !== paving || Math.abs(a.max.y-datum)>epsilon ||
        Math.abs(a.min.x+w/2)>epsilon || Math.abs(a.max.x-w/2)>epsilon ||
        Math.abs(a.min.z+d/2)>epsilon || Math.abs(a.max.z-d/2)>epsilon) return;
    const part:Part = { key:id, asset:play ? rubber(a,pier) : a, at:{x,y:main.at.y,z}, yaw:0 };
    reserved.push(rect);
    holding.push(part);
    return part;
  }

  /** Long neighbourhood spans exceed a native path asset's safe dimension.
   * Partition in equal courses so adjoining end caps share the same station
   * instead of creating a long single mesh or fake hole at a rounded split. */
  async function route(id: string, rect: Shape): Promise<boolean> {
    const alongX = rect.x1-rect.x0 > rect.z1-rect.z0;
    const span = alongX ? rect.x1-rect.x0 : rect.z1-rect.z0;
    const courses = Math.ceil(span / (alongX ? 52 : 36));
    for (let i=0;i<courses;i++) {
      const t=span*i/courses, u=span*(i+1)/courses;
      const course = alongX ? { ...rect, x0:rect.x0+t, x1:rect.x0+u }
        : { ...rect, z0:rect.z0+t, z1:rect.z0+u };
      if (!await pad(courses === 1 ? id : id+"-"+i,course)) return false;
    }
    return true;
  }

  const arrival = await pad("park-arrival",strip(-entry,entry,b.z1,outerZ));
  if (!arrival) return;
  for (const w of wings) {
    // The cross concourse joins the side of the open arrival aisle. Its
    // corner station is also the terminus of the associated side lane.
    const originalTail = pier ? rear + (w.role === "play" ? 1.25 : 4.3) : rear;
    const tail=w.role==="play" && arena && arenaZ!==undefined ?
      Math.min(originalTail,arenaZ-arena.width/2-.48):originalTail;
    if (!await route("park-concourse-"+w.role,
      strip(w.side*entry,w.outside,heads,heads+concourse)) ||
      !await route("park-lane-"+w.role,strip(w.inside,w.outside,tail,heads))) return;
  }
  if (!pier &&
    !await route("park-terrace-return",strip(wings[0].inside,wings[1].inside,rear,rear+3.1))) return;

  /** @param at - Reference pivot, not the geometric centre of an asymmetric
   * stock. @param base - Exposed receiving plane. @param seat - Deliberately
   * assigned independent pad. @param aisle - Pedestrian corridor to preserve. */
  function place(key: string, asset: Asset, x: number, z: number, yaw: number,
    base = main.at.y, seat?: Part, aisle?: Shape): boolean {
    // Trees and the cafe have buried models below their surveyed grade.
    // Use their true attachment datum instead of lifting the roots or footing.
    const support = seat ? asset.min.y : asset.anchor?.y ?? asset.min.y;
    const p:Part = { key, asset, at:{x,z,y:base-support}, yaw,
      ...(seat && {on:seat.key}) };
    const lease = shape(footprint(p));
    if ((seat && !districtFitting(p,seat)) || (aisle && cross(lease,aisle)) ||
        reserved.some(other => {
          // The measured arena mouth may butt against the side lane.
          // Its entire interior still participates in normal overlap checks.
          if (!seat) return cross(lease,other,key==="park-arena"?-epsilon:.025);
          const s = shape(footprint(seat));
          return !([s.x0,s.x1,s.z0,s.z1].every((v,i)=>Math.abs(v-[other.x0,other.x1,other.z0,other.z1][i]!)<=epsilon))
            && cross(lease,other,.025);
        })) return false;
    reserved.push(lease); holding.push(p);
    return true;
  }

  const food = wings.find(w=>w.role==="food")!, play = wings.find(w=>w.role==="play")!;
  // Play is reached before boarding either ride. An equipment group on
  // either side never blocks the centre aisle from the protected walk.
  if (arena && arenaZ!==undefined) {
    const x=play.outside+play.side*arena.reach;
    if (!place("park-arena",arena.asset,x,arenaZ,-play.side*Math.PI/2)) return;
  }
  const playWidth = pier ? 10.1 : 9.6;
  const playBounds = strip(play.outside,play.outside+play.side*playWidth,
    playZ-playSideDepth/2,playZ+playSideDepth/2);
  const playPad = await pad("park-play-pad",playBounds,true);
  if (!playPad) return;
  const timber = pier ? 0x957759 : 0x896b53;
  const activity = pier ? "climbing-frame" : "play-slide";
  const fit = await build("park-family-active",activity,"public-space."+activity,pier ?
    {radius:1.4,height:1.55,sides:8,tiers:3,frame:"metal",metal:0x46655f,trim:0xb89064} :
    {width:.65,deck:1.25,run:2.40,ladder:.50,rungs:5,timberDeck:true,paint:0x587564,timber});
  const swing = await build("park-family-swing","swing","public-space.swing",
    {seats:pier ? 2 : 2+Math.floor(pick("swing bay")*2),height:pier?2.62:2.42,
      spread:1.1,frame:pier?"metal":"timber",seatStock:"pad",pad:0x986b4c,timber});
  const sand = await build("park-family-sand","sandpit","public-space.sandpit",
    {width:pier?2.3:2.7,depth:1.75,ledge:.25,planks:2,paired:!pier,timber,sand:0xc0a888});
  if (!fit || !swing || !sand) return;
  const through = {...playBounds,z0:playZ-openThroat/2,z1:playZ+openThroat/2};
  const playFloor=playPad.at.y+datum;
  if (!place("park-family-active",fit,playPad.at.x+.9*play.side,playZ-3.65,0,playFloor,playPad,through) ||
      !place("park-family-swing",swing,playPad.at.x+.47*play.side,playZ+3.66,0,playFloor,playPad,through) ||
      !place("park-family-sand",sand,playPad.at.x-(pier?3.38:3.05)*play.side,playZ-3.2,0,playFloor,playPad,through)) return;

  // A low cafe, not a box copied from a city mall. The independent 22 m
  // facade occupies the terrace's far side and faces the leafy midway.
  // Groups eat off the through route. The display remains static stock:
  // the layout makes no claim of active service or traversable interiors.
  const foodZ = inner.z0 + (pier ? 13.5 : 13.9) + 1.25*pick("cafe stop");
  const foodWidth = pier ? 5.8 : 6.45;
  const foodBounds = strip(food.outside,food.outside+food.side*foodWidth,foodZ-7.25,foodZ+7.25);
  const foodPad = await pad("park-food-pad",foodBounds);
  if (!foodPad) return;
  const cafe = await build("park-cafe","commercial","buildings.commercial",{
    purpose:"shop", groundUse:"hospitality", tenant:pier ? "diner" : "cafe", signScript:c.region==="russia"?"cyrillic":"latin",
    width:pier ? 24 : 22, depth:18, floors:1, towers:1, podiumFloors:0, bridges:0,
    storeyHeight:pier?3.5:3.65, interior:false, signage:.85, awnings:pier?.77:.48,
    storefront:.83, curtainWall:0, roof:pier?"flat":"pavilion", roofTiers:1,
    roofGlazing:0, plant:0, rooftopTerrace:0, lantern:0, overhang:.17, pitch:pier?.18:.26,
    cladding:pier?"wood":"brick", taper:0, driftX:0, twist:0, terraces:0, cantilever:0,
  });
  const cafeYaw=-food.side*Math.PI/2;
  if (!cafe) return;
  const cafeWidth = Math.max(cafe.max.z,-cafe.min.z);
  const cafeX = food.outside+food.side*(foodWidth+cafeWidth+.045);
  if (!place("park-cafe",cafe,cafeX,foodZ,cafeYaw)) return;
  const dining = {...foodBounds,z0:foodZ-openThroat/2,z1:foodZ+openThroat/2};
  for (const hand of [-1,1]) {
    // Different party sizes at one venue are independent of the deck.
    const key = "park-cafe-table-"+hand;
    const table = await build(key,"park-table","streetscape.park-table",{
      seats:3+Math.floor(3*pick(key)),radius:pier?.53:.58,seatGap:.37,
      shade:!winter && (hand>0||!pier),spread:1.40,paint:pier?0xa56a4e:0x6d7662,
    });
    if (!table || !place(key,table,foodPad.at.x,foodZ+hand*4.55,0,foodPad.at.y+datum,foodPad,dining)) return;
  }

  // Only the garden closes the whole green return. The midway terminates
  // on its family-side small square instead of inventing a back street.
  const quiet = pier ? strip(play.outside,play.outside+play.side*8.4,
    inner.z0+.72,inner.z0+4.62) :
    strip(benchSide*8.2-4.70,benchSide*8.2+4.70,rear+3.1,rear+7.62);
  const quietPad = await pad("park-quiet-pad",quiet);
  if (!quietPad) return;
  const extraRole = pier ? "fountain" : "pergola";
  const focus = await build("park-quiet-focus",extraRole,"public-space."+extraRole,pier ? {
    radius:1.58,height:.43,tiers:1,jets:winter?0:6,fill:winter?0:.77,rise:.92,rings:8,
  } : {span:3.6,depth:2.78,height:2.42,post:.16,bays:2,eaves:.35,arch:.28,
      rafters:9,laths:14,shade:.69,screen:0,supports:"timber",roofing:"timber",timber});
  const quietFloor=quietPad.at.y+datum;
  const bench = await build("park-quiet-seat","bench","streetscape.waiting-seats",{
    places:3,gap:0,back:.38,slats:4,armStep:0,armEnds:true,shell:"wood",wood:timber,
  });
  if (!focus || !bench ||
      !place("park-quiet-focus",focus,quietPad.at.x+(pier ? 1.55*play.side : 1.65),quietPad.at.z,0,quietFloor,quietPad) ||
      !place("park-quiet-seat",bench,quietPad.at.x+(pier ? -2.35*play.side : -2.5),quietPad.at.z,
        pier ? Math.PI : -Math.PI/2,quietFloor,quietPad)) return;

  // Street separation with an actually open entrance, not a fake lone
  // gateway on the greensward. Native wing fences and planting remain
  // outside the whole clear entry aisle and out of the 2.2 m access ramp.
  for (const side of [-1,1]) {
    const fenceKey="park-entry-wing-"+side;
    const fence=await build(fenceKey,"fence","streetscape.fence",{
      survey:"[]",bays:2,pitch:pier?2.75:2.55,corner:0,rise:0,height:pier?1.05:1.25,
      post:pier?.12:.20,postStock:pier?"metal":"stone",rails:2,railStock:"metal",picketStock:"metal",
      plinth:pier?.08:.24,pickets:pier?10:14,medallions:0,pointed:pier?0:.03,
      gate:false,variation:.02,stone:0x928976,metal:0x424746,
    });
    if (!fence) return;
    const mid=(fence.min.x+fence.max.x)/2, reach=(fence.max.x-fence.min.x)/2;
    if (!place(fenceKey,fence,side*(entry+.24+reach)-mid,outerZ-1.55,0)) return;
    const deckWidth=side===playSide?3.35:3.9;
    const bedKey="park-entry-bed-"+side;
    const bed=await build(bedKey,"planter","streetscape.planter",{
      width:deckWidth,depth:.84,height:.39,wall:pier?"metal":"stone",round:!pier,
      bands:pier?0:1,clumps:9,spread:.08,growth:winter?.22:.48,flowering:winter?0:.40,
    });
    if (!bed || !place(bedKey,bed,side*(entry+2.75),outerZ-3.18,0)) return;
  }

  // A few purposeful clusters at the mouth and on the quiet side give
  // the large geometry a planted edge, not a random decoration quota.
  // All-tree footprints, including pruned forms, are proved before use.
  for (const [n,side] of [-1,1,-1,1].entries()) {
    const treeKey="park-grove-"+n;
    const recipe=courtTrees(n%2===0,2.25,true)[n>=2?1:0]?.params;
    if (!recipe) return;
    const tree=await build(treeKey,"tree","nature.branching-tree",recipe);
    if (!tree) return;
    const v=wings[side>0?1:0];
    const fenceLine=outerZ-1.55;
    const points=n<2
      ? [[side*(entry+9.2),fenceLine-1.15],[side*(entry+12.3),fenceLine-1.35]]
      : [[v.inside-side*5.65,inner.z0-3.48],[v.inside-side*4.4,heads-3.3],
         [v.inside-side*5.8,inner.z1+1.56]];
    for (const [x,z] of points)
      if (x!==undefined && z!==undefined && place(treeKey,tree,x,z,0)) break;
  }

  // Do not let the optional routine eat a whole city block through an
  // overhang changing between tiers. Pockets are leases on useful land,
  // not grounds for painting the remainder of the drawn district.
  const extent=outer([...fixed,...holding]);
  if (extent.x1-extent.x0>112 || extent.z1-extent.z0>68) return;
  if (!greenPlan) return {parts:holding,groundPockets:[]};
  const sideRoom=Math.min(7.6,(112-(extent.x1-extent.x0))*.49);
  const backRoom=Math.min(8.1,(68-(extent.z1-extent.z0))*.97);
  const available={x0:extent.x0-sideRoom,x1:extent.x1+sideRoom,z0:extent.z0-backRoom,z1:outerZ-.5};
  // A named band receives its own kind of green: entry sightlines remain
  // open, parents get shade between the active pad and path, and a quiet
  // walk gets a larger informal soil-and-canopy pocket. These windows
  // nominate candidate territory and never override actual hard stock.
  const briefs:Want[]=[];
  for(const w of wings) briefs.push({
    id:"arrival-"+w.role,use:"arrival",near:{x:w.side*(entry+9.0),z:outerZ-4.0},
    within:strip(w.side*(entry+.9),w.outside+w.side*1.3,heads+concourse+.2,outerZ-.55),
  });
  const farEdge=(hand:number)=>hand>0?available.x1:available.x0;
  briefs.push({
    id:"family-shade",use:"family",near:{x:playPad.at.x,z:playBounds.z1+6},
    within:strip(play.outside+.38*play.side,farEdge(play.side),playBounds.z1+.2,outerZ-.65),
  },{
    id:"quiet-grove",use:"quiet",near:{x:quietPad.at.x,z:quietPad.at.z-6.4},
    within:strip(extent.x0-1.4,extent.x1+1.4,available.z0+.4,Math.min(inner.z0+7.5,quiet.z1+4.1)),
  },{
    id:"cafe-side",use:"cafe",near:{x:cafeX,z:foodBounds.z1+6.5},
    within:strip(food.outside+.4*food.side,farEdge(food.side),foodBounds.z1+.2,outerZ-.6),
  },{
    id:"cafe-quiet",use:"cafe",near:{x:foodPad.at.x,z:foodBounds.z0-6.3},
    within:strip(food.outside+.35*food.side,farEdge(food.side),available.z0+.55,foodBounds.z0-.35),
  });
  const rooted=new Set(["tree","grass","shrub","bench","street-light","litter-bin","planter","fence"]);
  const hard=[...stable,...holding].filter(p=>!rooted.has(p.asset.classId)).map(footprint);
  // Protect useful shaded family space first. A small green immediately
  // by the play fan is more valuable than a second ornamental entry bed.
  const priority:Readonly<Record<ParkGroundPocket["use"],number>>={family:0,quiet:1,cafe:2,arrival:3};
  const pockets=parkGreens(request.seed,available,hard,
    briefs.sort((a,b)=>priority[a.use]-priority[b.use]));
  if (pockets.length<2) return;
  for (const intent of ["family","quiet","cafe"] as const) {
    // These are small intentional shade groups, not a scatter filling
    // every tile. Test the canopy rectangle against the convex bed so
    // no route or site edge is gained or obscured by a broader LOD.
    const pocket=pockets.find(p=>p.use===intent);
    if(!pocket)continue;
    const group=intent==="quiet"&&!pier?2:1;
    const b=boundsOf(pocket.points);
    for(let i=0;i<group;i++){
      const key="park-shade-"+intent+"-"+i;
      const spread=intent!=="cafe";
      const settings=courtTrees(spread,2.50,true)[i%2]?.params;
      if(!settings)continue;
      const tree=await build(key,"tree","nature.branching-tree",settings);
      if(!tree)continue;
      const balance=pick(key)>.5?1:-1;
      for(const t of i===0?[.46,.6,.35]:[.72,.28,.54]){
        const x=b.min.x+(b.max.x-b.min.x)*t,z=(b.min.z+b.max.z)/2+balance*.65;
        if([tree.min.x,tree.max.x].every(a=>[tree.min.z,tree.max.z].every(d=>
          pointInPolygon({x:x+a,z:z+d},pocket.points))) && place(key,tree,x,z,0))break;
      }
    }
  }
  // Grow usable grounds inside the park body already justified by its
  // structures, entry and smaller service pockets. No silent claim to the
  // larger author reserve, change to hard uses, or warp to fit the seed.
  const known=shape(boundsOf([...pockets.flatMap(p=>p.points),
    {x:extent.x0,z:extent.z0},{x:extent.x1,z:extent.z1}]));
  const park=parkLand(request.seed,{body:known,pier,playSide,play:playBounds,food:foodBounds,
    quiet,court:b,entry:shape(footprint(arrival))},hard);
  if(!park)return {parts:holding,groundPockets:pockets};
  for(const wanted of crownStations(request.seed,park,quiet)){
    const recipe=courtTrees(wanted.habit,wanted.radius,true)[pick(wanted.id)<.72?0:1]?.params;
    const tree=recipe && await build(wanted.id,"tree","nature.branching-tree",recipe);
    const band=park.lobes.find(lobe=>lobe.use===wanted.use);
    if(!tree||!band)continue;
    for(const at of wanted.at){
      // A local crown footprint stays within its proven soft band at
      // every tier, clear of real walls, children and all paved toes.
      if([tree.min.x,tree.max.x].every(x=>[tree.min.z,tree.max.z].every(z=>
        pointInPolygon({x:at.x+x,z:at.z+z},band.points))) &&
        place(wanted.id,tree,at.x,at.z,0))break;
    }
  }
  return {parts:holding,groundPockets:pockets,groundLandscape:park};
}
