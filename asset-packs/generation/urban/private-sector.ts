
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { LAND_USES, type Context, type PageInput, type XZ } from "../contracts";
import { boundsOf, dice, owner, pointInPolygon } from "../core";
import { touches } from "../core/spatial";
import { servicedBy } from "./court-access";
import type { Parcel } from "./frontage";
import type { FuelSurvey } from "./fuel-access";
import { villageWall } from "./garden-wall";
import { homestead } from "./homestead";
import { corners, distance, interpolate, occupies, offset, relative, sweep } from "./metric";
import { type Kind, type Slot } from "./pockets";
import { straightBoundaryCourses, withoutPosts } from "./private-boundary";
import { allocate } from "./projection";
import { planUtilities } from "./utilities";
import { halfPath } from "./yard";

const minPlot = 14.2;
const postMargin = 0.39;
const entry = halfPath + 0.24;

/** Only an actual detached neighbourhood qualifies, not an industrial or
 * civic lot or a tall mixed-use ribbon. Explicit local policy takes priority
 * over the estate's inherited stock; an intentional zero keeps the land idle. */
function allowed(c: Context) {
  return c.region === "russia" && (c.era === undefined || c.era === "modern") &&
    (c.urbanDetail ?? 1) > 0 && (c.industry ?? 0) < .35 && (c.centrality ?? 0) < .7 &&
    (c.density ?? .63) >= .24 && (c.urbanRelief ?? 0) === 0;
}

/** @param lot - Complete admitted parent plot, never an adjacent vacancy.
 * @param input - Signed immutable context, identical for native and horizon.
 * @param step - Common height of both legal footpaths and the receiving walk.
 * @param local - Keep a regional supplier if the detached stock chose one.
 * @param survey - Existing physical network, not preview objects.
 * @returns Two distinct private homesteads on a real public bank. One
 * undersized yard, missing front connection or mismatched context leaves
 * the original home entirely untouched. No new vehicular claim or street. */
export function privateSector(
  lot: Parcel, input: PageInput, step: number, local: Kind | undefined, survey: FuelSurvey,
): Slot[] | undefined {
  const { id, at, yaw, width, depth } = lot;
  if (lot.village || lot.court || lot.exposed || lot.ribbon || lot.bench || lot.green ||
      lot.courtLink || lot.returns.length || lot.recreation || !lot.kerbReach || lot.isolatedWalk ||
      lot.gardenEnd || depth < 27 || width < 30 || lot.roadWidth > 11 ||
      !allowed(lot.context) || (lot.urbanity >= .86 && lot.density > .66 && lot.centerScore > .24))
    return;
  const seed = input.map.seed;
  const draw = (tag: string) => dice(seed, id + ":private-sector:" + tag);
  if (draw("land") > (.62 - .26 * (lot.context.cost ?? .4))) return;
  const edge = depth / 2;
  const reach = lot.verge + lot.kerbReach;
  const road = servicedBy(survey.plan.pieces, survey.plan.heritage,
    offset(at, yaw, 0, edge + reach + lot.roadWidth * .5), yaw, lot.roadWidth);
  const section = road?.route.links[0], a = road?.route.nodes[0], b = road?.route.nodes[1];
  if (!road || !section || !a || !b) return;
  const bank = Math.sin(road.yaw - yaw) < 0 ? -1 : 1;
  const streets = input.streetContextAt ?? input.contextAt;
  // Two walk-only yards cannot reserve a cut at a missing curb. Both use
  // the retained bank of the SAME measured straight segment.
  const cross = allocate(section, streets(road.at));
  if (((bank < 0 ? cross.walkLeft : cross.walkRight) ?? 0) < 1.4) return;

  // Shift a narrow service strip off the middle. Preserve both homes'
  // space for eaves and fruit trees instead of dividing width by two.
  const gap = .9 + .55 * draw("service");
  const usable = width - gap;
  if (usable < 2 * minPlot) return;
  const bias = (draw("hand") < .5 ? -1 : 1) *
    Math.min(usable / 2 - minPlot, 1 + (usable - 2 * minPlot) * (.18 + .19 * draw("share")));
  const left = usable / 2 + bias;
  const siblings: Slot[] = [];
  const parent = owner(at);
  const stockSide = draw("stock") < .5 ? 0 : 1;
  const longSide = draw("rear") < .5 ? 0 : 1;
  for (const k of [0, 1] as const) {
    const w = k === 0 ? left : usable - left;
    const inset = k === longSide ? .45 + .9 * draw("long-garden") : 3.2 + 2.45 * draw("short-garden");
    const d = depth - Math.min(inset, depth - 23);
    const x = k === 0 ? (w - width) / 2 : (width - w) / 2;
    const pos = offset(at, yaw, x, edge - d / 2);
    const mouth = offset(at, yaw, x, edge + reach);
    const sectionPosition = relative(road.at, road.yaw, mouth);
    if (Math.abs(sectionPosition.x - bank * lot.roadWidth / 2) > 1e-4 ||
        Math.min(sectionPosition.z - a.z, b.z - sectionPosition.z) < 4.3) return;
    if (!allowed(streets(mouth))) return;

    const border = corners(offset(pos, yaw, 0, reach / 2), yaw, w, d + reach);
    const limits = boundsOf(border);
    // Revalidate the whole lease after assigning front and rear bounds:
    // inside one land claim must not mean across a changed editor district.
    const bearing = survey.surface.bearing?.(border);
    if (!bearing || Math.max(Math.abs(bearing.min - 5), Math.abs(bearing.max - 5)) > .001 ||
        input.protectedLand?.(border) || input.reservations.some(r => touches(r.bounds, limits))) return;
    // A narrow painted district can pass between all four corners. Test
    // its actual clipped edges too, not the broad AABB of a diagonal plot.
    for (const f of input.map.features) {
      if (f.kind !== "area" || !f.context || allowed({ ...lot.context, ...f.context }) ||
          !touches(limits, boundsOf(f.points))) continue;
      if (border.some(p => pointInPolygon(p,f.points))) return;
      let previous = f.points.at(-1);
      for (const p of f.points) {
        if (previous && occupies(border,sweep(previous,p,0))) return;
        previous=p;
      }
    }
    for (const p of [pos, ...border, mouth]) {
      if (!allowed(input.contextAt(p)) || survey.surface.waterAt(p) !== undefined) return;
    }
    const plot: Parcel = {
      ...lot, at:pos, width:w, depth:d, pavingWidth:w, context:input.contextAt(pos), bounds:limits,
      id: id + ":private-sector:" + String(k), isolatedWalk: true,
    };
    const homes = homestead(plot, seed, step, k === stockSide ? local : undefined, input.contextAt, true);
    const main = homes?.[0];
    if (!homes || !main || main.id !== plot.id || !homes.some(s => s.id.endsWith(":paving"))) return;
    const fence = perimeter(plot, step, draw("timber-" + String(k)) < .61, draw("coat-" + String(k)));
    if (!fence) return;
    const equivalent = [{ ...main, horizonMass:true as const }, ...homes.slice(1), ...fence];
    if (equivalent.some(s => {
      const p = owner(s.at);
      return p.x !== parent.x || p.z !== parent.z;
    })) return;
    siblings.push(...equivalent);
  }
  return siblings;
}

/** Fit the short private bank where the outer estate meets detached homes.
 * Preserve the original address and route graph. This is a walk-only yard:
 * no new parking promise or crossing lacking swept geometry. Existing native
 * homesteads and signed vehicular courts still have the first refusal. */
export function privateEstateEdge(
  lot: Parcel, input: PageInput, step: number, local: Kind | undefined, survey: FuelSurvey,
): Slot[] | undefined {
  const { id, at, yaw, width, depth } = lot;
  // The caller already chose a dwelling and rejected stronger stock.
  // Its garden need not win the separate lottery that first picked a home.
  if (!input.softDistricts || lot.districtBias !== "private" || lot.roadWidth > 10.6 ||
      !allowed(lot.context) || lot.context.landUse !== undefined ||
      lot.village || lot.court || lot.exposed || lot.ribbon || lot.bench || lot.green ||
      lot.courtAccess || lot.courtLink || lot.returns.length || lot.recreation || !lot.kerbReach ||
      lot.isolatedWalk || lot.gardenEnd || depth < 21 || width < 15 ||
      lot.urbanity < .74 || lot.density < .60 || lot.centerScore < .23 ||
      Math.abs(lot.pavingWidth - width) > .02) return;

  // A candidate already belongs to one coherent detached patch; this
  // second survey admits only its interface with an actual housing bank.
  // Distances use the signed road lattice rather than world-page axes.
  if (!survey.lots?.some(p => p.source === lot.source && !p.exposed &&
      (p.districtBias === "panel" || p.districtBias === "core") &&
      distance(at, p.at) < 112)) return;

  const reach = lot.verge + lot.kerbReach;
  const edge = depth / 2 + reach;
  const road = servicedBy(survey.plan.pieces, survey.plan.heritage,
    offset(at, yaw, 0, edge + lot.roadWidth / 2), yaw, lot.roadWidth);
  const section = road?.route.links[0], a = road?.route.nodes[0], b = road?.route.nodes[1];
  if (!road || !section || !a || !b) return;
  const mouth = offset(at, yaw, 0, edge), q = relative(road.at, road.yaw, mouth);
  const bank = q.x < 0 ? -1 : 1;
  const streets = input.streetContextAt ?? input.contextAt;
  const sidewalk = allocate(section, streets(road.at));
  if (Math.abs(Math.abs(q.x) - section.width / 2) > 1e-4 ||
      Math.min(q.z - a.z, b.z - q.z) < 4.3 ||
      ((bank < 0 ? sidewalk.walkLeft : sidewalk.walkRight) ?? 0) < 1.4 ||
      planUtilities(road, input.map.seed, streets)?.posts.some(p =>
        p.x * bank > 0 && Math.abs(p.z - q.z) < halfPath + .55)) return;

  const border = corners(offset(at, yaw, 0, reach / 2), yaw, width, depth + reach);
  const box = boundsOf(border), bearing = survey.surface.bearing?.(border);
  if (!bearing || Math.max(Math.abs(bearing.min - 5), Math.abs(bearing.max - 5)) > .001 ||
      input.protectedLand?.(border) || input.landUseOverlap?.(border, LAND_USES) ||
      input.reservations.some(r => touches(box, r.bounds))) return;
  // Catch a thin painted regional veto crossing the verge without
  // containing a single corner of the property.
  for (const f of input.map.features) {
    if (f.kind !== "area" || !f.context || allowed({ ...lot.context, ...f.context }) ||
        !touches(box, boundsOf(f.points))) continue;
    if (border.some(p => pointInPolygon(p, f.points))) return;
    let last = f.points.at(-1);
    for (const p of f.points) {
      if (last && occupies(border, sweep(last, p, 0))) return;
      last = p;
    }
  }
  if (![...border, at, mouth].every(p => allowed(input.contextAt(p)) &&
      input.contextAt(p).landUse === undefined && survey.surface.waterAt(p) === undefined)) return;
  const plot: Parcel = { ...lot, isolatedWalk: true };
  const stock = homestead(plot, input.map.seed, step, local, input.contextAt, true);
  if (!stock?.length) return;
  const h = dice(input.map.seed, id + ":edge-finish");
  const fence = perimeter({ ...plot, id: id + ":estate-edge" }, step, h < .57, h);
  if (!fence) return;
  const page = owner(at);
  if ([...stock, ...fence].some(s => {
    const p = owner(s.at);
    return p.x !== page.x || p.z !== page.z;
  })) return;
  return [{ ...stock[0]!, horizonMass: true }, ...stock.slice(1), ...fence];
}

/** @param lot - A certified private child plot, +Z to its original road.
 * @param step - Contact plane of the garden soil above the native terrain.
 * @param timber - Fence trade, independent from house colour/material.
 * @param finish - Stable local tint in the existing fence supplier.
 * @returns One enclosing chain broken into legal native builds. Only the
 * walk opening is missing; the same path physically joins the road bank. */
function perimeter(lot: Parcel, step: number, timber: boolean, finish: number): Slot[] | undefined {
  const { width, depth, at, yaw, id } = lot;
  const half = width / 2 - postMargin, front = depth / 2 - .37, back = -depth / 2 + .47;
  const first: XZ = {x:-entry,z:front};
  const points: XZ[] = [
    {x:-half,z:front},{x:-half,z:back},{x:half,z:back},{x:half,z:front},{x:entry,z:front},
  ];
  const feet = [first];
  let a = first;
  for (const b of points) {
    const length=distance(a,b), n=Math.ceil(length/3.2);
    if (!n || length/n < 1) return;
    for (let k=1;k<=n;k++) feet.push(interpolate(a,b,k/n));
    a=b;
  }
  const slots: Slot[] = [];
  // Each rectangle in the movement layer covers just one straight wall,
  // not the open garden inside an L. Stock and support stations still
  // come from the same closed private footprint.
  const courses = straightBoundaryCourses(feet.map(p=>[p.x,0,p.z]));
  for (const [i, chain] of courses.entries()) {
    const {min,max}=boundsOf(chain.map(p=>({x:p[0],z:p[2]}))), x=(min.x+max.x)/2, z=(min.z+max.z)/2;
    const offer=villageWall(3.2,timber,finish);
    // Bounds cover both ends of native rails and square piers. Deliberately
    // use low-contrast consistent runs; the 90° turns are actual post axes.
    slots.push({
      id:id + ":fence:" + String(i),
      at:offset(at,yaw,x,z), width:max.x-min.x+.44, depth:max.z-min.z+.44,
      step, tightCrop:true, options:[{...offer,params:{
        ...offer.params,survey:JSON.stringify(chain.map(p=>[p[0]-x,p[1],p[2]-z])),
      }}],
    });
  }
  return slots;
}

/** @param id - Stable ownership of one fence course. @param meshes - Native
 * ranges. @returns The preceding course owns the common post, with no second
 * collider or surface pretending that a physical gap has been filled. */
export function privateSectorFenceMeshes(id: string, meshes: readonly GalleryMesh[]) {
  return /:(?:private-sector:[01]|estate-edge):fence:[1-9]\d*$/.test(id)
    ? meshes.map(m => withoutPosts(m,[0])).filter(m => m !== undefined)
    : meshes;
}
