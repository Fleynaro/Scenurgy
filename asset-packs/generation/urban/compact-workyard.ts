import type { Asset, Values, XZ } from "../contracts";
import type { Parcel } from "./frontage";
import { staffWalkHalf } from "./industrial-staff";
import { workyardPerimeter } from "./industrial-production";
import { offset, relative } from "./metric";
import type { Slot } from "./pockets";

const tag = ":compact-workyard:outfit:";
const enclosure = tag + "perimeter:";

/** @param id - Stable world instance ID. @returns Whether this is optional operating stock. */
export const compactOutfitId = (id: string) => id.includes(tag);
/** @param id - Stable world instance ID. @returns Whether this is a measured boundary course. */
export const compactPerimeterId = (id: string) => id.includes(enclosure);
/** @param id - Stable world instance ID. @returns Whether this is a native machine or staging piece. */
export const compactEquipment = (id: string) => compactOutfitId(id) && !compactPerimeterId(id);

/** @param lot - Admitted compact Russian industry parcel with a signed vehicle gate.
 * @param nose - Local front of the heavy paving, metres from the parcel pivot.
 * @param width - Full heavy paving width, metres between local margins.
 * @param rise - Actual deck elevation above terrain, metres.
 * @param store - Warehouse takes raw-stock racks; a workshop takes machinery.
 * @param older - Frozen local history prior, not a city or seed selector.
 * @param pick - Stable per-purpose variation key independent of LOD and page.
 * @param owns - Tests whether a requested actor can be certified by the lot's signed page.
 * @param staff - Signed transverse centre of an exclusive pedestrian walk, if fitted.
 * @returns Operational stock, plus a complete native fence only when it all fits.
 * The centre lane and the hall landing stay clear. Do not scatter props on
 * arbitrary free pixels or borrow a public footway as an equipment surface. */
export function compactWorkyard(lot: Parcel, nose: number, width: number, rise: number,
  store: boolean, older: boolean, pick: (key:string)=>number, owns: (p:XZ)=>boolean, staff?:number): Slot[] {
  const edge = width / 2;
  const lane = 6.1;
  if (edge < lane + 2.35) return [];
  const preferred = staff === undefined ? (pick("outfit-hand") < .5 ? -1 : 1) : -Math.sign(staff);
  /** @param sign - One side of the untouched central freight lane.
   * @returns A matched pair on that physical flank, or a smaller rejected offer. */
  const stockFor = (sign:number) => {
    const flank = sign * Math.min(edge - 1.53, Math.max(lane + 1.49,width * .365));
    const yard: Slot[]=[];
    /** @param key - Physical role within the outfitted courtyard.
     * @param kind - Existing representative machinery or prepared stock.
     * @param x - Signed metres from the drive centreline. @param z - Local forward metres.
     * @param w - Slot width. @param d - Slot depth. @param params - Native physical controls. */
    const install = (key:string,kind:"pipe-section"|"condenser"|"service-cabinet",
      x:number,z:number,w:number,d:number,params:Values) => {
      if (Math.abs(x) - w / 2 < lane || Math.abs(x) + w / 2 > edge - .2 ||
        z + d / 2 > nose - .3 || z - d / 2 < nose - 5.85) return;
      yard.push({id:lot.id+tag+key,at:offset(lot.at,lot.yaw,x,z),width:w,depth:d,
        tightCrop:true,step:rise,options:[{classId:kind,providerId:"utilities."+kind,params}]});
    };
    if (store) {
      // Two bearing-supported loads along the apron instead of machines
      // parked in a goods lane. Different end treatments reflect the stock,
      // while centre clearance and longitudinal orientation stay functional.
      for(const n of [0,1]){
        const length = Math.floor((3.45+.7*pick("stock-length:"+String(n)))*20)/20;
        install("bearing-stock:"+String(n),"pipe-section",flank+sign*(n-.5)*1.13,nose-3.26,.98,length+.34,
          {length,radius:.28,front:"flange",rear:n===0?"bell":"plain",frontBolts:8,rearBolts:8,
            keeper:true,pads:.48,bands:2,body:older?0x756d62:0x637370,trim:0x62726a,rise:.13});
      }
    } else {
      install("extractor","condenser",flank,nose-2.06,2.42,1.28,
        {diameter:.5,rows:1,columns:2,depth:.74,border:.12,side:.38,feet:.14,
          rails:true,rings:4,struts:5,fins:11,body:0xaeb6b1});
      install("switchboard","service-cabinet",flank,nose-4.72,2.43,1.31,
        {width:1.75,depth:.88,height:1.73,plinth:.18,bays:3,hood:.14,vents:1,slots:6,
          indicators:0,emission:0,body:older?0x63736c:0x667179,trim:0x8d978f,
          stripe:false,grab:true,hinge:2});
    }
    return yard;
  };
  const supported = (yard:readonly Slot[]) => yard.length===2 && yard.every(s=>owns(s.at));
  const chosen=stockFor(preferred);
  const yard=supported(chosen)?chosen:staff===undefined?stockFor(-preferred):[];
  if (!supported(yard)) return [];
  const coat = pick("compact-fence-stock");
  const perimeter=workyardPerimeter(lot,coat,staff,older&&store,enclosure);
  // Ownership at the end of one narrow course is not ownership of the
  // circuit. Keep the two useful paired fixtures, never half a fence.
  return perimeter.every(s=>owns(s.at)) ? [...perimeter,...yard] : yard;
}

type Box={left:number;right:number;rear:number;front:number};

/** @param slot - Infill pose, including independent local yaw.
 * @param asset - Actual projected mesh envelope, not the desired recipe.
 * @param origin - Existing apron frame origin. @param yaw - Local forward axis.
 * @returns Measured horizontal envelope in that frame. */
function measured(slot:Slot,asset:Asset,origin:XZ,yaw:number):Box {
  const angle=yaw+(slot.turn??0)-(asset.frontYaw??0);
  const at=offset(slot.at,angle,-(asset.anchor?.x??0),-(asset.anchor?.z??0));
  const corners=[asset.min.x,asset.max.x].flatMap(x=>
    [asset.min.z,asset.max.z].map(z=>relative(origin,yaw,offset(at,angle,x,z))));
  return {left:Math.min(...corners.map(p=>p.x)),right:Math.max(...corners.map(p=>p.x)),
    rear:Math.min(...corners.map(p=>p.z)),front:Math.max(...corners.map(p=>p.z))};
}

/** @param pad - Previously certified local driveway and bearing slab.
 * @param original - Its original hall and access pair.
 * @param extra - Fence courses and proposed operating equipment.
 * @param stock - The real provider assets. @param yaw - The common lot heading.
 * @returns True only when the complete group keeps a real clear central lane,
 * idempotent native foundations and separate equipment pads. Refuse the new
 * group atomically, never remove the previous legal factory or its drive. */
export function fitCompactOutfit(pad:Slot,original:readonly Slot[],extra:readonly Slot[],
  stock:ReadonlyMap<string,Asset>,yaw:number):boolean {
  const raw=pad.options[0]?.params;
  if(!raw)return false;
  const reach=Number(raw.apron),depth=Number(raw.depth)-reach,padWidth=Number(raw.padWidth);
  const outer=depth/2-reach/2, half=(padWidth+1.12)/2;
  const apronFront=Number(raw.bankFront)-reach/2;
  const slabBack=apronFront-Number(raw.padDepth);
  const staff=typeof raw.staffX==="number"?raw.staffX:undefined;
  const staffStart=typeof raw.staffStart==="number"?raw.staffStart:Infinity;
  const crossesStaff=(b:Box)=>staff!==undefined&&b.left<staff+staffWalkHalf&&
    b.right>staff-staffWalkHalf&&b.front>staffStart-.006;
  const occupied:Box[]=[];
  for(const slot of original){
    const asset=stock.get(slot.id);
    if(slot!==pad&&asset)occupied.push(measured(slot,asset,pad.at,yaw));
  }
  for(const slot of extra){
    const asset=stock.get(slot.id);
    if(!asset||Math.abs(asset.min.y)>.001)return false;
    const b=measured(slot,asset,pad.at,yaw);
    if(b.left< -half+.035||b.right>half-.035||b.rear<outer-depth+.025||b.front>outer-.025)return false;
    if(compactPerimeterId(slot.id)){
      if(b.front>outer-1&&(b.left<3.52&&b.right> -3.52||crossesStaff(b)))return false;
      continue;
    }
    if(crossesStaff(b)||!(b.right< -6||b.left>6)||b.rear<slabBack+.03||b.front>apronFront-.03||
      b.left< -padWidth/2+.03||b.right>padWidth/2-.03)return false;
    if(occupied.some(o=>b.left<o.right+.06&&b.right>o.left-.06&&
      b.rear<o.front+.06&&b.front>o.rear-.06))return false;
    occupied.push(b);
  }
  return true;
}
