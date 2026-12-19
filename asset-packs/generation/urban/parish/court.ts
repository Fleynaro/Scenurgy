import type { Instance, PageInput, Surface, Values, XZ } from "../../contracts";
import { dice, inBounds } from "../../core";
import type { Parcel } from "../frontage";
import { gardenWall } from "../garden-wall";
import { corners, distance, offset, relative } from "../metric";
import type { RoadPiece } from "../types";
import { extent, joins, slab } from "./joins";
import { parishPlanting } from "./planting";
import { completeParish } from "./grounds";

/** The certified church and its ordinary signed lot, never a nominal class offer. */
export type ParishLease = Readonly<{ church: Instance; lot: Parcel }>;
type StreetSupply = (street: RoadPiece) => Promise<Instance | undefined>;
const pathWidth = 2.8;
const mouth = pathWidth / 2;
const bearing = 0.012;

/** @param lease - Built parish in its original lot. @param pad - Original untouched slab.
 * @returns A carefully bounded automatic upgrade; compact, curved, historic,
 * opted-out, unusually perched and directed compounds retain their prior plan. */
function eligible({ church, lot }: ParishLease, pad: Instance | undefined) {
  return church.providerId === "russia.church" && church.classId === "church" &&
    pad?.providerId === "base.public-paving" && pad.params?.layout === undefined &&
    lot.context.region === "russia" && (!lot.context.era || lot.context.era === "modern") &&
    (lot.context.urbanDetail ?? 1) > 0.27 && !!lot.kerbReach &&
    !lot.ribbon && !lot.court && !lot.bench && !lot.bank && !lot.exposed &&
    lot.width >= 22 && lot.depth >= 24 && distance(lot.at,church.at) < 0.002 &&
    Math.abs(lot.yaw-church.yaw) < 0.0001;
}

/** @param church - Real door chart. @param reach - Expected outer edge from the admitted lot.
 * @param input - The native request, not a terrain page accessed recursively.
 * @param plan - Exact trimmed road pieces. @returns One unstacked, same-owner
 * frontage eligible for a native walk check. No guessed curb on a curved ramp. */
function frontage(church: Instance, reach: number, input: PageInput, plan: readonly RoadPiece[]) {
  const matches = plan.filter(p => {
    const link=p.route.links[0];
    if (p.classId!=="road" || !inBounds(input.bounds,p.at) || p.route.links.length!==1 ||
      p.route.turnHeads?.length || p.route.tram?.length || !link || link.deck || link.bend || link.use) return false;
    const a=p.route.nodes[link.from], b=p.route.nodes[link.to];
    if (!a||!b||Math.abs(a.y-b.y)>0.002) return false;
    const u=relative(church.at,church.yaw,offset(p.at,p.yaw,a.x,a.z));
    const v=relative(church.at,church.yaw,offset(p.at,p.yaw,b.x,b.z));
    return Math.abs(u.z-v.z)<0.025 && Math.abs((u.z+v.z-link.width)/2-reach)<0.42 &&
      Math.min(u.x,v.x)<-mouth-0.3 && Math.max(u.x,v.x)>mouth+0.3;
  });
  return matches.length===1 ? matches[0] : undefined;
}

/** @param input - Current native plot owner and resolver. @param surface - Signed support
 * sampled by this owner. @param plan - Already admitted transport geometry.
 * @param lease - Accepted church geometry and full lot. @param pad - Its ordinary backing.
 * @param native - Access to only the actual installed same-owner street stock.
 * @returns An atomic compound replacing the old pad; on refusal the caller keeps it.
 * No second driveway, gate into the roadway, mandatory furniture or land-use reclassification. */
export async function parishCourt(input: PageInput, surface: Surface, plan: readonly RoadPiece[],
    lease: ParishLease, pad: Instance | undefined, native: StreetSupply): Promise<readonly Instance[] | undefined> {
  if (!pad || !eligible(lease,pad)) return;
  const {church,lot}=lease;
  const reach=lot.depth*0.5+lot.verge+lot.kerbReach;
  const hosted=frontage(church,reach,input,plan);
  if (!hosted) return;
  const street=await native(hosted);
  if (!street || street.providerId!=="routes:network" || street.classId!=="road") return;
  const join=joins(church,street,pathWidth,reach), shell=extent(church);
  if (!join||!shell) return;
  const half=lot.width/2, front=lot.depth/2, depth=lot.depth/2;
  const bedHalf=shell.x+0.42, bedRear=shell.low-0.42;
  const toe=join.low;
  if (bedHalf>half-0.5 || bedRear < -depth+0.5 || toe>front-3.4 ||
      shell.high>toe+0.22 || join.high<front+1.2 || join.high>reach+0.34) return;
  const roadGrade=church.at.y;
  const earth=roadGrade-0.23;
  const at=(x:number,z:number)=>offset(church.at,church.yaw,x,z);
  // Retain all extension assets within the owner and inside its admitted
  // level ground. Include actual street tangent in the grade/shore veto.
  const full=[at(-half+0.3,bedRear),at(half-0.3,bedRear),at(half-0.3,front),
    at(mouth,join.high),at(-mouth,join.high),at(-half+0.3,front)];
  if (full.some(p=>!inBounds(input.bounds,p) || surface.waterAt(p)!==undefined ||
    input.contextAt(p).region!=="russia") || input.protectedLand?.(full)) return;
  const supporting=surface.bearing?.(full);
  if (!supporting || supporting.max-supporting.min>0.026 || Math.abs(supporting.max-earth)>0.023) return;

  const use=church.context??lot.context;
  const stockSeed=(key:string)=>Math.floor(dice(input.map.seed,church.id+":parish:"+key)*0x7fffffff);
  const placement=async(key:string,classId:string,x:number,z:number,w:number,d:number,y:number,
      params:Values,turn=0):Promise<Instance | undefined>=>{
    if (!corners(at(x,z),church.yaw,w,d).every(p=>inBounds(input.bounds,p)))return;
    const id=church.id+":parish:"+key;
    const result=await input.resolve({id,classId,lod:input.lod,context:use,seed:stockSeed(key),
      streetside:"square",params,...(input.signal&&{signal:input.signal})});
    const asset=result.asset;
    if (!asset || asset.anchor?.x || asset.anchor?.z || asset.frontYaw || asset.min.y < -0.045) return;
    const projected=[asset.min.x,asset.max.x].flatMap(a => [asset.min.z,asset.max.z].map(b=>{
      const turnOffset=offset({x,z},turn,a,b);
      return {x:turnOffset.x-x,z:turnOffset.z-z};
    }));
    if (projected.some(p=>Math.abs(p.x)>w/2+0.001 || Math.abs(p.z)>d/2+0.001))return;
    return {id,...(church.source&&{source:church.source}),providerId:asset.providerId,classId,at:{...at(x,z),y},
      yaw:church.yaw+turn,params:asset.params,context:use,meshes:asset.meshes,
      ...(asset.contact&&{contact:asset.contact})};
  };

  // Resolve both edges before committing the new lot. Offset the first pier
  // 20 cm from the paved mouth and never place a transparent closed panel.
  const setBack=0.9+(stockSeed("gate offset")%3)*0.2;
  const fenceZ=front-setBack, inner=mouth+0.21, outer=half-0.45;
  const span=outer-inner;
  const trimSeed=dice(input.map.seed,church.id+":cast");
  const rails=gardenWall(span,false,false);
  const fence={...rails.params,arch:0.11,pointed:0.13,medallions:1+(trimSeed>0.67?1:0),
    trimRings:true,fill:0.18,plinth:0.16,post:0.22,capRise:0.12,
    metal:trimSeed<0.33?0x343d3f:trimSeed<0.67?0x4c554c:0x3f454e,stone:0xa4a096};
  const barrier=await Promise.all(([-1,1] as const).map(side=>
    placement(side<0?"west-fence-left":"west-fence-right","fence",side*(outer+inner)*0.5,fenceZ,
      span,0.65,earth,fence)));
  const [westWing, eastWing] = barrier;
  if (!westWing || !eastWing) return;

  const final=join.rows.map(({x,edge,y})=>[x,y-roadGrade,edge] as const);
  const start=join.rows.map(({x})=>[x,0,toe] as const);
  const floorY=supporting.min-roadGrade-bearing;
  const square = (name:string, x0:number,x1:number,z0:number,z1:number) =>
    slab(name,[[x0,0,z1],[x1,0,z1]],[[x0,0,z0],[x1,0,z0]],floorY);
  const deck=square("parish-foundation",-bedHalf,bedHalf,bedRear,toe);
  const path=slab("parish-entrance",final,start,floorY);
  const result=barrier.filter((r):r is Instance=>!!r);

  // One side pocket if a bench plus its own landing fits without taking the
  // central path. Higher-level maps can request no planting or turf color.
  const restSide=dice(input.map.seed,church.id+":rest side")<0.5?-1:1;
  const restZ=toe+2.68, restWidth=2.55, restX=restSide*(mouth+restWidth/2);
  const tenant=front-toe>=6.2 ? await placement("seat","bench",restX+restSide*0.34,restZ,
    1.2,2.65,roadGrade,{shell:"wood",places:3,armEnds:false,gap:0,armStep:0},restSide*Math.PI/2) : undefined;
  const flare=[deck,path];
  if (tenant) {
    const a=restX-restWidth/2,b=restX+restWidth/2;
    flare.push(square("parish-seat-landing",a,b,restZ-1.45,restZ+1.45)); result.push(tenant);
  }
  const garden=await parishPlanting(input,surface,use,{church,lot,bodyHalf:bedHalf,rear:bedRear,
    toe,fence:fenceZ,seatSide:restSide,hasSeat:!!tenant},placement);
  if (garden) result.push(...garden);
  else if (input.lod<2 && (use.plantCover??1)>0 && (use.snow??0)<0.72 && (use.winter??0)<0.9) {
    // A few irregular low drifts in natural ground, not a hard rectangular
    // lawn. Neither footprint may intersect gate, foundation or seat bay.
    for (const side of [-1,1]) {
      for(let k=0;k<3;k++) {
        const mark="plant:"+side+":"+k;
        const pick=dice(input.map.seed,church.id+mark);
        const x=side*(mouth+3.1+1.8*k+0.73*pick);
        const z=toe+2.4+(fenceZ-toe-3.7)*(k*0.21+pick*0.18);
        if (Math.abs(x)+1.35>=half-0.43 || z+1.35>=fenceZ-0.28 || z-1.35<=toe+0.04) continue;
        if (tenant && side===restSide && Math.abs(x-restX)<restWidth/2+1.45 && Math.abs(z-restZ)<2.8) continue;
        // Sparse nursery controls are exact World pins. The gallery uses a
        // 1 cm / 0.01 lattice; never pass raw Dice floats and expect fallback.
        // A tighter local canopy also bounds the normal buried root collar.
        const item=await placement(mark,"shrub",x,z,2.7,2.7,surface.groundAt(at(x,z)),{
          radius:(62+Math.floor(29*pick))/100,height:(60+Math.floor(26*pick))/100,
          flowers:(12+Math.floor(23*pick))/100,density:(76-Math.floor(34*(use.winter??0)))/100,
          canes:5+Math.floor(3*pick),forks:2,leaves:7,spread:0.1,bladeLength:92,
        });
        if(item)result.push(item);
      }
    }
  }
  const grounds = await completeParish(input, surface, lease, {
    earth, front: fenceZ, toe, bodyHalf: bedHalf, oldSeatSide: restSide, frontFence: [westWing, eastWing],
  }, result);
  if (grounds) { result.push(...grounds.pieces); flare.push(...grounds.paving); }
  result.unshift({...pad,at:{...church.at},providerId:"generation:parish-court",yaw:church.yaw,
    params:{layout:"parish-court",width:pathWidth,depth:join.high-toe,rise:0.23},
    meshes:flare});
  return result;
}
