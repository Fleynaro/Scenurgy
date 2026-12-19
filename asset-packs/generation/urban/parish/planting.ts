import type { Context, Instance, PageInput, Surface, Values, XZ } from "../../contracts";
import { boundsOf, dice, inBounds } from "../../core";
import { touches } from "../../core/spatial";
import type { Parcel } from "../frontage";
import { corners, offset } from "../metric";

type Bank = "flank" | "forecourt";
type Drift = Readonly<{
  kind: Bank;
  alongZ: boolean;
  x: number;
  z: number;
  length: number;
  spread: number;
  phase: number;
}>;
type GroundedStock = (tag:string, kind:string, x:number, z:number, width:number, depth:number,
  y:number, params:Values, turn?:number)=>Promise<Instance|undefined>;
type Garden = Readonly<{ church:Instance; lot:Parcel; bodyHalf:number; rear:number;
  toe:number; fence:number; seatSide:-1|1; hasSeat:boolean }>;

/** @param value - A finite stock value already within range.
 * @returns The canonical hundredth used by all nursery ratio/metre dials. */
const hundredth=(value:number)=>Math.round(value*100)/100;

/** @param d - Certified drift in church-local metres.
 * @param u - Station along the planted axis. @param v - Lateral offset from
 * its curved spine. @returns Local crown/root address, not a street path. */
function point(d:Drift,u:number,v:number):XZ {
  const bow=0.21*Math.sin(d.phase+2.8*u/d.length) + 0.085*Math.cos(d.phase+5*u/d.length);
  return { x:d.x+(d.alongZ?v+bow:u), z:d.z+(d.alongZ?u:v+bow) };
}

/** @param garden - Existing route and as-built frame, including the church
 * drip apron, not a guessed hull.
 * @param picks - Seeded choices shared by all views.
 * @returns Two bounded oriented nursery proposals, never a service lane.
 * The flank is next to the seat side but stops short of its landing; the
 * shorter forecourt layer always uses the other bank. */
function layout(garden:Garden,picks:(key:string)=>number):Drift[] {
  const {lot,bodyHalf,rear,toe,fence,seatSide}=garden;
  const half=lot.width/2,inner=bodyHalf+1.05, outer=half-0.82;
  const band=outer-inner, back=Math.max(rear+0.25,-lot.depth/2+1.0), nose=toe-0.55;
  const out:Drift[]=[];
  // Require usable soil on both sides of the spine, not just room for a
  // centre point; the blocked half never steals a metre from the existing slate approach.
  if(band>=4.15 && nose-back>=9.4) {
    const length=Math.min(nose-back-0.06,8.8+2.35*picks("flank length"));
    out.push({kind:"flank",alongZ:true,x:seatSide*(inner+band*0.5),z:nose-length*0.5,
      length,spread:Math.min(3.9,band-0.15),phase:picks("flank shape")*2*Math.PI});
  }
  const frontInner=3.9, frontOuter=half-0.94, run=frontOuter-frontInner;
  const foreDepth=fence-toe-1.4;
  if(run>=5.1 && foreDepth>=3.2) {
    const length=Math.min(run-0.06,6.0+1.6*picks("front length"));
    out.push({kind:"forecourt",alongZ:false,x:-seatSide*(frontInner+run*0.51),z:(toe+fence)*0.5,
      length,spread:Math.min(3.74,foreDepth-0.13),phase:picks("front shape")*2*Math.PI});
  }
  return out;
}

/** @param input - Same signed owner and context as the retained church lot.
 * @param surface - Actual affine ground; not a second generator or yard zoning rule.
 * @param use - Real parish defaults, interpreted separately from leaf-off/snow.
 * @param garden - Native dimensions/route with no fictional side entrance.
 * @param place - Existing native nursery envelope resolver, shared with bench/fence.
 * @returns A group of true nursery crowns rooted on continuous terrain. No
 * polygon, decal or second surface replaces existing native grass. A narrow
 * parcel keeps the simpler existing forecourt policy rather than overflowing. */
export async function parishPlanting(input:PageInput,surface:Surface,use:Context,garden:Garden,place:GroundedStock) {
  if(input.lod===2 || (use.plantCover??1)<=0 || (use.snow??0)>=0.73)return;
  const {church,lot,toe,fence,bodyHalf,hasSeat,seatSide}=garden;
  const key=(name:string)=>dice(input.map.seed,church.id+":parish greens:"+name);
  const detail=(use.urbanDetail??1)*(use.plantCover??1);
  if(detail<0.44)return;
  const dormant=Math.max(use.winter??0,0.7*(use.snow??0));
  const inside=(p:XZ)=>offset(church.at,church.yaw,p.x,p.z);
  const radius=Math.hypot(lot.width,lot.depth)*0.5;
  // A shoreline/water body cannot be hidden by a pocket's smaller world AABB.
  if(surface.wetDistance(church.at)<radius+1.5)return;
  const drifts=layout(garden,key);
  const results:Instance[]=[];
  for(const d of drifts) {
    const w=(d.alongZ?d.spread+0.58:d.length),l=(d.alongZ?d.length:d.spread+0.58);
    const frame=corners({x:d.x,z:d.z},0,w,l);
    const exact=frame.map(inside);
    // These native planting envelopes use no new lease, cannot claim a neighbour during crop
    // visibility, and do not alter the already-certified public access.
    const legal=frame.every(p=>Math.abs(p.x)<lot.width/2-0.25&&
      p.z>=-lot.depth/2+0.4&&p.z<=fence-0.29&&
      (d.alongZ?Math.abs(p.x)>bodyHalf+0.51&&p.z<toe-0.32:p.z>toe+0.42&&
        Math.abs(p.x)>3.15&&(!hasSeat||Math.sign(p.x)!==seatSide)));
    if(!legal||exact.some(p=>!inBounds(input.bounds,p)||
      input.contextAt(p).region!=="russia"||surface.waterAt(p)!==undefined)||
      input.protectedLand?.(exact)||input.reservations.some(r=>r.id!==lot.id&&touches(boundsOf(exact),r.bounds)))continue;
    const patch=surface.bearing?.(exact);
    if(!patch||patch.max-patch.min>0.031||Math.abs((patch.min+patch.max)/2+0.23-church.at.y)>0.041)continue;

    const grown:Instance[]=[];
    const axes=d.alongZ?(detail>=0.58?[-1.24,1.06]:[-1.10,1.18]):[0];
    const crownWidth=2.70; // Reserve real 3D stock bounds, including sway and foliage.
    for(let j=0;j<axes.length;j++) {
      const tag=d.kind+":crown:"+j, variation=key(tag);
      const u=axes[j]!+(variation-.5)*.22+(d.alongZ ? .37:0);
      const v=(j%2?.22:-.24)+(key(tag+":offset")-.5)*.16;
      const p=point(d,u,v);
      if(Math.abs(u)+crownWidth/2>d.length/2-.08||
         Math.abs(v)+crownWidth/2+.20>d.spread/2)continue;
      const anchor=d.alongZ&&j===1;
      const radius=anchor ? .96:d.alongZ ? .83:.78;
      const rise=anchor?1.05:d.alongZ ? .85:.76;
      // The generic resolver seeds various wild nursery presets. Pin growth
      // axes significant to visibility so dormant/leaning stock isn't
      // inherited in summer; keep exact geometry and leaf-off across seasons.
      const plant=await place("drift:"+tag,"shrub",p.x,p.z,crownWidth,crownWidth,
        surface.groundAt(inside(p)),{
          radius:hundredth(radius+.05*variation),height:hundredth(rise+.09*variation),
          depth:anchor ? .82:.97,spread:.06,dome:.26,lean:hundredth((variation-.5)*.10),
          arch:.30,crooked:.19,variation:.21,taper:.19,woodRadius:11,
          canes:anchor?14:12,forks:4,occupied:1,start:.14,forkLength:anchor ? .52:.48,forkLift:.37,
          leaves:anchor?12:11,density:hundredth(.98*(1-dormant)),clear:.07,
          bladeLength:anchor?247:219,width:anchor ? .78:.85,point:.27,
          fold:.24,curl:.15,lift:.39,twist:.30,divergence:137,broken:0,disease:0,
          flowers:hundredth((anchor?0.02:0.08)*(1-dormant)),berries:0,
          fall:hundredth(dormant*.60),age:.34,
          leaf:anchor?0x35552d:d.alongZ?0x486234:0x537342,
          fresh:anchor?0x729249:0x8a9d54,
        });
      if(plant)grown.push(plant);
    }
    // The flank only becomes a cluster if both independently fitted crowns
    // exist. The opposite side is just one quieter accent, never a mirror.
    if(grown.length!==(d.alongZ?2:1))continue;
    if(!results.length&&!d.alongZ)return;
    const n=d.alongZ?(input.lod===0?3:2):1;
    for(let j=0;j<n;j++) {
      const tag=d.kind+":sedge:"+j,k=key(tag);
      const u=(j===0?-1:1)*(d.alongZ?2.75+.55*k:1.48+.29*k);
      const v=(j%2?-1:1)*Math.min(d.spread*.26,1.03);
      const p=point(d,u,v);
      if(Math.abs(u)+.57>=d.length/2-.08||Math.abs(v)+.57+.2>=d.spread/2)continue;
      const tuft=await place("drift:"+tag,"grass",p.x,p.z,1.12,1.12,surface.groundAt(inside(p)),{
        height:hundredth(.2+.21*k),radius:hundredth(.18+.06*k),fan:.41,
        blades:29+Math.floor(12*k),culms:k>.7?2:1,grains:5,
        dry:hundredth(.19+.58*dormant),green:k>.45?0x6b7e43:0x596e39,
        young:0x819550,straw:0x99865a,
      });
      if(tuft)grown.push(tuft);
    }
    results.push(...grown);
  }
  return results.length?results:undefined;
}
