import type { Asset, Context, PageInput } from "../contracts";
import { boundsOf, dice, owner, pointInPolygon } from "../core";
import { touches } from "../core/spatial";
import { civicForecourt } from "./civic-forecourt";
import { civicFrontage } from "./civic";
import { servicedBy } from "./court-access";
import type { Parcel } from "./frontage";
import type { FuelSurvey } from "./fuel-access";
import { courtTrees, openUse } from "./garden";
import { corners, occupies, offset, relative, sweep } from "./metric";
import type { Slot } from "./pockets";
import { allocate } from "./projection";
import { attributedSite, localProgramme } from "./regional";
import { regionalOffer } from "../resolver/regional";

/** A zero density/detail pin stays a veto rather than a cheap substitute
 * for an eligible civic site. Relieved and industrial land have independent
 * survey and use rules, not artificially level ceremonial grounds. */
function admitted(c: Context, lot: Parcel) {
  return c.region === "russia" && (c.era === undefined || c.era === "modern") &&
    (c.density ?? lot.density) >= .56 && (c.centrality ?? lot.centerScore) >= .57 &&
    (c.urbanDetail ?? 1) > 0 && (c.industry ?? 0) < .35 && !(c.urbanRelief ?? 0);
}

/** @param lot - Previously cleared, signed occupied parcel.
 * @returns An ordinary straight urban address, never a competing river
 * terrace, destination court, authored park, raised bank or gate lease. */
function frontage(lot: Parcel) {
  return !lot.village && !lot.court && !lot.exposed && !lot.ribbon && !lot.bench &&
    !lot.green && !lot.parkWalk && !lot.promenade && !lot.quayAccess && !lot.terraceCourt &&
    !lot.recreation && !lot.courtLink && !lot.returns.length && !!lot.kerbReach &&
    lot.urbanity >= .77 && lot.roadWidth >= 8.8 && lot.roadWidth <= 20;
}

/** @param lot - Lot frame, +Z towards its street. @param x - Lateral
 * station within the existing bank. @returns The exact signed kerb point,
 * before reaching asphalt or pretending a service road is a pedestrian link. */
function mouthAt(lot: Parcel, x=0) {
  return offset(lot.at,lot.yaw,x,lot.depth/2+lot.verge+lot.kerbReach);
}

/** @param input - Same revision used by streets and the native worker.
 * @param lot - The uncut eligible apartment address, not a vacant neighbour.
 * @param step - Sidewalk level above the signed terrain.
 * @param survey - Surveyed parcels and road arms.
 * @returns A public forecourt and ceremonial hall on one address. A second
 * existing house of trade gives this place a real destination on the same
 * street. It keeps its full lease and there is no gap-crossing shortcut. */
export function civicSquare(input: PageInput, lot: Parcel, step: number, survey: FuelSurvey): Slot[] | undefined {
  const { id, at, yaw, width, depth } = lot;
  if (!frontage(lot) || !admitted(lot.context,lot) || width<29 || depth<29 ||
      lot.station+1!==lot.count || !survey.lots || step!==.23) return;
  // Keep existing regional landmarks and genuine malls distinct. An
  // ordinary anonymous apartment may yield; a local church never does.
  if (localProgramme(lot,input.map.seed)?.providerId==="russia.church") return;
  const page=owner(at);
  const neighbour=survey.lots.find(other=>{
    const otherPage=owner(other.at);
    return other.corridor===lot.corridor&&other.block===lot.block&&other.station===lot.station-1&&
      otherPage.x===page.x&&otherPage.z===page.z&&Math.abs(lot.yaw-other.yaw)<1e-5;
  });
  if (!neighbour) return;
  const shop=attributedSite(neighbour,input);
  if(!frontage(shop)||!admitted(shop.context,shop)||openUse(shop,input.map.seed)) return;
  const retail=civicFrontage(shop,input.map.seed,input.map.features,input.landUseOverlap);
  if(!retail || retail.classId!=="commercial" || !["shop","market"].includes(String(retail.params?.purpose))) return;
  const gap=Math.abs(relative(at,yaw,shop.at).x)-(width+shop.width)/2;
  if(gap<.1||gap>4.5) return;
  const roadFor=(p:Parcel)=>servicedBy(survey.plan.pieces,survey.plan.heritage,
    offset(mouthAt(p),p.yaw,0,p.roadWidth/2),p.yaw,p.roadWidth,20);
  const road=roadFor(lot), shopRoad=roadFor(shop), link=road?.route.links[0];
  if(!road||road.id!==shopRoad?.id||!link) return;
  const left=Math.sin(road.yaw-yaw)<0;
  const streetContext=input.streetContextAt??input.contextAt;
  const section=allocate(link,streetContext(road.at));
  const foot=left?section.walkLeft:section.walkRight;
  if((foot??0)<1.4||!admitted(streetContext(mouthAt(lot)),lot))return;
  const a=road.route.nodes[0],b=road.route.nodes[1], mouth=relative(road.at,road.yaw,mouthAt(lot));
  if(!a||!b||Math.abs(Math.abs(mouth.x)-lot.roadWidth/2)>1e-4||
    Math.min(mouth.z-a.z,b.z-mouth.z)<5.2)return;

  const draw=(tag:string)=>dice(input.map.seed,id+":civic-square:"+tag);
  const bay=width>35?7:5;
  const hallWidth=Math.min(4.4,Math.floor(((width-8.2)/bay)*20)/20);
  const hallDepth=Math.min(12,Math.floor((depth-18-2.5-.85*draw("setback"))*10)/10);
  if(hallWidth<3.1||hallDepth<8.4)return;
  const shellZ=-depth/2+2.55+hallDepth/2;
  const wall=shellZ+hallDepth/2;
  const front=depth/2+.8;
  const reach=depth/2+lot.verge+lot.kerbReach;
  const plazaWidth=Math.floor((width-6.4-.8*draw("court"))*2)/2;
  const throat=Math.min(3.25,2.15+.3*(foot??1.4)+.55*draw("walk"));
  const frontageReach=reach-depth/2;
  const close=offset(at,yaw,0,frontageReach*.5);
  const boundary=corners(close,yaw,width,depth+frontageReach);
  // Zones cut real land, not the hall's pivot. Refuse the hall and its
  // public path together when any part of the reserved court enters a
  // working district; nested editor overrides use the same owner query.
  if(input.landUseOverlap?.(boundary,["industrial","service"]))return;
  const bounds=boundsOf(boundary);
  const ground=survey.surface.bearing?.(boundary);
  if(!ground||Math.max(Math.abs(ground.min-5),Math.abs(ground.max-5))>.001||
    input.protectedLand?.(boundary)||input.reservations.some(r=>touches(bounds,r.bounds)))return;
  const checks=[at,...boundary,mouthAt(lot),mouthAt(lot,-throat/2),mouthAt(lot,throat/2)];
  if(checks.some(p=>!admitted(input.contextAt(p),lot)||survey.surface.waterAt(p)!==undefined))return;
  // A hard painted exclusion may cross the court between checked corners.
  // Use its real edges, not the bounding box of a diagonal district.
  for(const f of input.map.features){
    if(f.kind!=="area"||!f.context||admitted({...lot.context,...f.context},lot)||
      !touches(bounds,boundsOf(f.points)))continue;
    if(boundary.some(p=>pointInPolygon(p,f.points)))return;
    let a=f.points.at(-1);
    for(const b of f.points){if(a&&occupies(boundary,sweep(a,b,0)))return;a=b;}
  }

  const prefix=id+":civic-square:";
  const hall:Slot={
    id:prefix+"hall",at:offset(at,yaw,0,shellZ), width:bay*hallWidth+2.14,depth:hallDepth+4.9,
    step:0,horizonMass:true,
    options:[{...regionalOffer("historic-row"),params:{
      streetUse:"civic",upperUse:"civic",bays:bay,bayWidth:hallWidth,depth:hallDepth,endBays:3,eastBays:0,westBays:0,
      floors:draw("storeys")<.31+.35*(lot.context.centrality??lot.centerScore)?3:2,
      roof:draw("ridge")<.46?"gable":"hip",pedimentRise:Math.round((.72+.65*draw("pediment"))*100)/100,
      returnOrder:1,portico:0,orderSpacing:2,projection:.22,balconyFloor:0,entranceOffset:0,entrancePeriod:0,
      plinth:.42,step:.16,landing:1.3,tread:.32,doorWidth:1.92,
    }}],
  };
  /** The large rectangular court stays open. A narrower walk crosses its
   * unpaved street verge, so the entire frontage isn't a concrete ribbon. */
  const pave=(key:string, w:number, start:number, end:number):Slot=>({
    id:prefix+key,at:offset(at,yaw,0,(start+end)/2),width:w,depth:end-start,tightCrop:true,
    options:[{classId:"public-paving",params:{width:w,depth:end-start,rise:step}}],
  });
  const court=pave("court",plazaWidth,wall,front);
  const result:Slot[]=[hall,court,pave("approach",throat,front,reach)];
  const shopSide=Math.sign(relative(at,yaw,shop.at).x);
  for(const side of [-1,1]){
    const strip=(width-plazaWidth)/2;
    const radius=Math.min(1.48,strip*.43), x=side*(plazaWidth+strip)*.5;
    const pos=offset(at,yaw,x,front-3.8-2.6*draw("lime-"+String(side)));
    result.push({id:prefix+"shade:"+String(side),at:pos,width:strip-.17,depth:3.4,
      options:courtTrees(side===1,radius,true),step:0});
    // Edge seating faces the square, leaving the full door axis clear.
    // These feet are on the paved plane, unlike trees on retained soil.
    if((lot.context.urbanDetail??1)<.5)continue;
    const seat:Slot={
      id:prefix+"seat:"+String(side),
      at:offset(at,yaw,side*(plazaWidth/2-1.37),front-(front-wall)*(.39+.16*draw("seat-"+String(side)))),
      width:1.42, depth:3.24, turn:-side*Math.PI/2, step, tightCrop:true,
      options:[{classId:"bench",params:{shell:"wood",places:3,armEnds:true,gap:0}}],
    };
    result.push(seat);
    if(side===shopSide)result.push(...civicForecourt(court,seat,yaw,input.contextAt,draw));
  }
  return result.every(s=>{
    const p=owner(s.at);return p.x===page.x&&p.z===page.z;
  })?result:undefined;
}

/** @param slot - One of the three required surveyed reservations.
 * @param stock - The actual resolved model, never a descriptor width alone.
 * @returns Whether the full native XY footprint and presentation yaw fit;
 * the hall must also supply the native stair landing at its real portal. */
export function civicStockFits(slot: Slot, stock: Asset) {
  const hall=slot.id.endsWith(":hall");
  if(stock.providerId!==(hall?"russia.historic":"base.public-paving")||
    !stock.meshes.some(m=>m.indices.length>0)||
    (hall&&!stock.meshes.some(m=>m.surfaces?.some(s=>s.part.includes(".portal.stoop")))))return false;
  const yaw=(slot.turn??0)-(stock.frontYaw??0);
  const at=offset({x:0,z:0},yaw,-(stock.anchor?.x??0),-(stock.anchor?.z??0));
  for(const x of [stock.min.x,stock.max.x])for(const z of [stock.min.z,stock.max.z]){
    const p=offset(at,yaw,x,z);
    if(Math.abs(p.x)>slot.width/2+.0001||Math.abs(p.z)>slot.depth/2+.0001)return false;
  }
  return true;
}
