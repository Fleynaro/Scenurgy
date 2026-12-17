import type { Asset, Context, Instance, PageInput, Surface, XZ } from "../contracts";
import { boundsOf, dice, owner, pointInPolygon } from "../core";
import { touches } from "../core/spatial";
import { servicedBy } from "./court-access";
import type { Parcel } from "./frontage";
import { villageWall } from "./garden-wall";
import { corners, distance, interpolate, occupies, offset, relative, sweep } from "./metric";
import type { streets } from "./network";
import type { Slot } from "./pockets";
import { withoutPosts } from "./private-boundary";
import { privateFenceRectangular } from "./private-fence-stock";
import { allocate } from "./projection";
import { halfPath } from "./yard";

type Foot = readonly [x: number, y: number, z: number];
type Course = Readonly<{ feet: readonly Foot[]; continuation: boolean }>;
export type HomeEnclosure = Readonly<{ id: string; ground: number; courses: readonly Course[] }>;
const inset = 0.54, guard = 0.22, opening = halfPath + 0.24;
const stock = "streetscape.fence";

/** @param context - Effective local context. @returns Whether decorative
 * boundary stock can be inferred here without overriding the owner's use. */
function permitted(context: Context) {
  return context.region === "russia" && (context.era === undefined || context.era === "modern") &&
    (context.urbanDetail ?? 1) >= 0.45 && (context.density ?? 0.63) > 0 &&
    (context.urbanRelief ?? 0) === 0 && (context.industry ?? 0) < 0.55 &&
    context.landUse !== "industrial" && context.landUse !== "service";
}

/** @param lot - Original surveyed detached address; its public apron is not private land.
 * @param slots - Unchanged home program. @param plan - Native retained road network.
 * @param surface - Preexisting terrain and authored water. @param input - Active owner
 * and uncropped use/era. @returns Optional walk-only boundary for the unchanged single
 * homestead; subdivisions, garage lanes, village thresholds and graded stock keep their own rules.
 */
export function homeEnclosurePlan(lot: Parcel, slots: readonly Slot[], plan: ReturnType<typeof streets>,
  surface: Surface, input: PageInput): HomeEnclosure | undefined {
  const {id, at, yaw, width, depth} = lot;
  const home = slots[0], pad = slots.find(s => s.id === id + ":paving");
  const recipe = pad?.options[0]?.params;
  const address = owner(at);
  if (address.x !== input.page.x || address.z !== input.page.z ||
      lot.village || lot.gateRise || lot.bench || lot.court || lot.exposed || lot.isolatedWalk || lot.recreation ||
      lot.returns.length || lot.courtLink || !lot.kerbReach || width < 18 || depth < 24 || width > 46 || depth > 43 ||
      (input.crop && !touches(boundsOf(corners(at,yaw,width,depth)),input.crop)) ||
      home?.id !== id || home.options[0]?.classId !== "house" || recipe?.layout !== "garden-home" ||
      recipe.drive !== 0 || slots.some(s => s.id === id + ":garage") || !permitted(lot.context)) return;
  const front = depth / 2 - inset, rear = -depth / 2 + inset, x = width / 2 - inset;
  const reach = lot.verge + lot.kerbReach;
  const bankAt = offset(at, yaw, 0, depth / 2 + reach);
  const road = servicedBy(plan.pieces, plan.heritage, offset(bankAt, yaw, 0, lot.roadWidth / 2), yaw, lot.roadWidth);
  const section = road?.route.links[0];
  if (!road || !section) return;
  const reported = allocate(section, (input.streetContextAt ?? input.contextAt)(road.at));
  if (((Math.sin(road.yaw - yaw) < 0 ? reported.walkLeft : reported.walkRight) ?? 0) < 1.4) return;

  const ground = surface.groundAt(at);
  const traces: readonly XZ[] = [
    {x:-opening,z:front}, {x:-x,z:front}, {x:-x,z:rear},
    {x,z:rear}, {x,z:front}, {x:opening,z:front},
  ];
  const courses: Course[] = [];
  // All five legs use the true plot coordinates; the wide sidewalk pad
  // is never a deed on the neighbouring verge. Split at every right-angle
  // corner as well as every five bays. An L-shaped draw would give Drive
  // an invisible bounding-box wall across the usable interior of the lot.
  for (let i = 1; i < traces.length; i++) {
    const a = traces[i-1], b = traces[i];
    if (!a || !b) return;
    const length = distance(a,b), midpoint = interpolate(a,b,.5), across = a.z === b.z;
    const loop = corners(offset(at,yaw,midpoint.x,midpoint.z),yaw,
      across ? length + 2*guard : 2*guard, across ? 2*guard : length + 2*guard);
    const box = boundsOf(loop);
    if (input.protectedLand?.(loop) || input.landUseOverlap?.(loop,["industrial","service"]) ||
        input.reservations.some(r => touches(r.bounds,box)) ||
        plan.paved.some(r => touches(r.run.bounds,box) && occupies(loop,r.run))) return;
    // The flat-land version cannot infer support across a steep bank.
    const bearing=surface.bearing?.(loop);
    if(!bearing||Math.max(Math.abs(bearing.min-ground),Math.abs(bearing.max-ground))>.001 ||
       loop.some(p=>!permitted(input.contextAt(p))||surface.waterAt(p)!==undefined))return;
    // An authored adverse stripe can cross the railing between the four feet.
    for(const feature of input.map.features){
      if(feature.kind!=="area"||!feature.context||permitted({...lot.context,...feature.context})||
         !touches(box,boundsOf(feature.points)))continue;
      if(loop.some(p=>pointInPolygon(p,feature.points)))return;
      let previous=feature.points.at(-1);
      for(const p of feature.points){
        if(previous&&occupies(loop,sweep(previous,p,0)))return;
        previous=p;
      }
    }
    const count=Math.ceil(length/3.75);
    if(!count||length/count<1)return;
    const feet:Foot[]=[];
    for(let step=0;step<=count;step++){
      const p=interpolate(a,b,step/count);
      feet.push([p.x,0,p.z]);
    }
    for(let first=0;first+1<feet.length;first+=5)
      courses.push({feet:feet.slice(first,first+6),continuation:courses.length>0});
  }
  if(courses.length>13)return;
  return {id,ground,courses};
}

/** @param house - Native house envelope. @param item - Its actual XZ origin.
 * @param lot - Signed original orientation. @param course - One straight,
 * drawn fence slab. @returns True if the actual fitted house clears the proposed barrier. */
function clears(house: Asset, item: Instance, lot: Parcel, course: Course) {
  const end=course.feet.at(-1), start=course.feet[0];
  if(!end||!start)return false;
  const mid={x:(end[0]+start[0])/2,z:(end[2]+start[2])/2};
  const loop=boundsOf(corners(mid,0,Math.abs(end[0]-start[0])+2*guard,Math.abs(end[2]-start[2])+2*guard));
  const where=relative(lot.at,lot.yaw,item.at);
  const turn=item.yaw-lot.yaw;
  return !touches(loop,boundsOf([house.min.x,house.max.x].flatMap(x=>[house.min.z,house.max.z].map(z=>offset(where,turn,x,z)))));
}

/** @param fitted - Whole optional lease from this plot's own page.
 * @param lot - Original owned XZ frame. @param home - Native installed house.
 * @param silhouette - Native full asset envelope; no assumed eave.
 * @param apron - Existing untouched native walking path. @param input - The
 * shipping resolver and current LOD. @returns Every course with unique boundary
 * posts, or no changes. All courses keep a single home-page origin, even when
 * their real vertices extend across the already declared frontage seam.
 */
export async function buildHomeEnclosure(fitted:HomeEnclosure,lot:Parcel,home:Instance,
  silhouette:Asset,apron:Instance,input:PageInput):Promise<Instance[]>{
  if(home.id!==fitted.id||home.classId!=="house"||apron.id!==home.id+":paving"||
     apron.providerId!=="base.public-paving"||apron.params?.layout!=="garden-home"||apron.params.drive!==0||apron.params.rise!==.23||
     !apron.meshes.some(m=>m.material==="paving"&&m.indices.length>0) ||
     fitted.courses.some(c=>!clears(silhouette,home,lot,c)))return [];
  const seed=input.map.seed, wood=dice(seed,lot.id+":yard-fence-stock")<.58;
  const recipe=villageWall(3.2,wood,dice(seed,lot.corridor+":yard-fence-colour"));
  const result:Instance[]=[];
  for(const [k,course] of fitted.courses.entries()){
    input.signal?.throwIfAborted();
    const id=home.id+":yard-enclosure:"+String(k);
    const r=await input.resolve({
      id,seed,classId:"fence",providerId:stock,lod:input.lod,context:lot.context,
      ...(input.signal&&{signal:input.signal}),
      params:{...recipe.params,survey:JSON.stringify(course.feet),variation:0,pickets:wood?5:2},
    });
    if(r.issue)return [];
    const body=r.asset;
    if(body.providerId!==stock||(body.frontYaw??0)!==0||body.contact||
       (body.anchor&&(body.anchor.x||body.anchor.y||body.anchor.z))||
       !body.meshes.length||body.meshes.some(m=>!m.surfaces?.length||m.indices instanceof Uint32Array||m.skin||m.flow))return [];
    const unique=course.continuation?body.meshes.map(m=>withoutPosts(m,[0])).filter(m=>m!==undefined):body.meshes;
    if(!unique.length)return [];
    const meshes=input.lod===2?unique:unique.map(m=>privateFenceRectangular(m,input.lod===0));
    const region=boundsOf(course.feet.map(p=>offset(lot.at,lot.yaw,p[0],p[2])));
    const crop=input.crop;
    if(crop&&!touches({min:{x:region.min.x-guard,z:region.min.z-guard},
      max:{x:region.max.x+guard,z:region.max.z+guard}},crop))continue;
    result.push({id,source:lot.source,classId:"fence",providerId:stock,at:{...lot.at,y:fitted.ground+.23},
      yaw:lot.yaw,meshes,params:body.params,context:lot.context});
  }
  return result;
}
