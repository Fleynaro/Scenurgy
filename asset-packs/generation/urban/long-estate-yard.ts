import type { Asset, Context, PageInput, Surface } from "../contracts";
import { boundsOf, dice, owner } from "../core/geometry";
import { touches } from "../core/spatial";
import type { Parcel } from "./frontage";
import { innerYardStockFits } from "./inner-yard";
import { estateLowPlanting, estateSoftVerge } from "./estate-soft-edge";
import { corners, offset, relative } from "./metric";
import type { Kind, Slot } from "./pockets";

const tag = ":long-residential-court:";
const rise = .23;
const reservedLand = ["industrial","service"] as const;
const epsilon=1e-5;
type Hand=-1|1;
type Box=Readonly<{x0:number;x1:number;z0:number;z1:number}>;

const overlaps=(a:Box,b:Box,clearance=0)=>
  a.x0<b.x1+clearance-epsilon&&a.x1>b.x0-clearance+epsilon&&
  a.z0<b.z1+clearance-epsilon&&a.z1>b.z0-clearance+epsilon;
const compatible=(c: Context) => c.region==="russia"&&(c.era===undefined||c.era==="modern")&&
  c.density!==0&&(c.urbanDetail??1)>=.74&&(c.industry??0)<.42&&
  (c.landUse===undefined||c.landUse==="mixed"||c.landUse==="residential");

/** @param lot - The full already surveyed residential property, including
 * any admitted rear half of a deep estate. @param input - Real use masks
 * and signed leases. @param surface - Actual ground datum, not a render
 * plane. @param original - Its complete motor/door/walking reservation.
 * @returns One independently walkable family yard, or no lease. Ask for
 * this before accepting the ten-space alternative; a playground is not an
 * optional prop to scatter on an already exhausted asphalt parcel. */
export function longEstateYard(
  lot:Parcel,input:PageInput,surface:Surface,original:readonly Slot[], blockGarden = false,
): readonly Slot[] | undefined {
  if(!compatible(lot.context)||input.signal?.aborted)return;
  const key=lot.id+tag;
  const at=(x:number,z:number)=>offset(lot.at,lot.yaw,x,z);
  const local=(slot:Slot)=>{
    const p=relative(lot.at,lot.yaw,slot.at);
    return {x0:p.x-slot.width/2,x1:p.x+slot.width/2,z0:p.z-slot.depth/2,z1:p.z+slot.depth/2};
  };
  const lookup=(t:string)=>original.find(s=>s.id===key+t);
  const motor=lookup("parking"), back=lookup("rear-walk");
  if(!motor?.gate||!back||motor.options[0]?.params?.layout!=="long-estate-parking")return;
  const asphalt=local(motor), rear=local(back), page=owner(lot.at), base=surface.groundAt(lot.at);
  if(!Number.isFinite(base)||asphalt.z0<rear.z1+.065||back.options[0]?.params?.rise!==rise)return;
  const pick=(k:string)=>dice(input.map.seed,key+"yard:"+k);
  // Try the more sheltered end first. A neighbour's lawn or the outer
  // public frontage is not a substitute if this slot is already occupied.
  const banks=([-1,1] as const).flatMap(hand=>{
    const walk=lookup("path"+String(hand)), house=lookup("bar"+String(hand));
    const entries=original.filter(s=>s.id.startsWith(key+"stair"+String(hand)+".")&&s.entrySpur);
    // A one-entry tower still has a genuine protected approach and may
    // leave more garden room than a long row of stairs.
    if(!walk||!house||entries.length<(blockGarden?1:2)||walk.options[0]?.params?.rise!==rise)return [];
    const foot=local(walk), shell=local(house);
    const from=hand<0?-foot.x0:foot.x1, road=hand<0?-asphalt.x0:asphalt.x1;
    const doorSpurs=entries.map(local);
    if(foot.x1-foot.x0<1.88||Math.abs(foot.z0-rear.z1)>.0001||
      road>from-1.99 || doorSpurs.some(r=>Math.abs((hand<0?-r.x1:r.x0)-from)>.0001 ||
        r.z0<foot.z0||r.z1>foot.z1||r.z1-r.z0<1.6))return [];
    const lo=foot.z0+.24, hi=shell.z0-.56 - .14*pick("setback"+String(hand));
    const edge=lot.width/2-.52;
    const planted = {hand,walk,from,lo,hi,edge,score:(hi-lo)*(edge-from)+.15*pick("corner"+String(hand))};
    if(!blockGarden)return [planted];
    // A shorter shared block still fits a home-facing garden between
    // the two entrance spurs. Its open side is the protected footway,
    // not the parking aisle. Leave both doors and the wall strip clear.
    const [a,b] = [...doorSpurs].sort((a,b)=>a.z0-b.z0);
    if(!a||!b)return [planted];
    const x = (hand<0?-shell.x1:shell.x0)-.47;
    const first = a.z1+.31, last=b.z0-.31;
    return [planted,{hand,walk,from,lo:first,hi:last,edge:Math.min(edge,x),
      score:(last-first)*(x-from)+.14*pick("doors"+String(hand))}];
  }).sort((a,b)=>b.score-a.score);
  const clearance=original.map(s=>({slot:s,box:local(s)}));

  function box(hand:Hand,u0:number,u1:number,z0:number,z1:number):Box {
    return {x0:hand<0?-u1:u0,x1:hand<0?-u0:u1,z0,z1};
  }
  function inLand(r:Box,ignore?:Slot) {
    if(r.x1-r.x0<.31||r.z1-r.z0<.38||
      Math.max(Math.abs(r.x0),Math.abs(r.x1))>lot.width/2-.27||
      Math.max(Math.abs(r.z0),Math.abs(r.z1))>lot.depth/2-.27||
      clearance.some(s=>s.slot!==ignore&&overlaps(r,s.box,.035)))return false;
    const center=at((r.x0+r.x1)/2,(r.z0+r.z1)/2);
    const quad=corners(center,lot.yaw,r.x1-r.x0,r.z1-r.z0);
    const bbox=boundsOf(quad);
    const bearing=surface.bearing?.(quad);
    if(input.protectedLand?.(quad)||input.landUseOverlap?.(quad,reservedLand)||
      input.reservations.some(x=>touches(x.bounds,bbox))||
      bearing&&(bearing.max-bearing.min>.027||Math.abs(bearing.min-base)>.024))return false;
    const nx=Math.ceil((r.x1-r.x0)/.68),nz=Math.ceil((r.z1-r.z0)/.68);
    for(let i=0;i<=nx;i++)for(let j=0;j<=nz;j++){
      const p=at(r.x0+(r.x1-r.x0)*i/nx,r.z0+(r.z1-r.z0)*j/nz);
      const q=owner(p);
      if(q.x!==page.x||q.z!==page.z||!compatible(input.contextAt(p))||
         surface.waterAt(p)!==undefined||surface.wetDistance(p)<2||
         Math.abs(surface.groundAt(p)-base)>.021||Math.abs(surface.urbanLiftAt?.(p)??0)>1e-4||
         Math.abs(surface.urbanReliefAt?.(p)??0)>1e-4)return false;
    }
    return true;
  }
  const slots=(name:string,r:Box,kind:Kind,step=0,turn=0):Slot=>({
    id:key+"yard-"+name,at:at((r.x0+r.x1)/2,(r.z0+r.z1)/2),
    width:r.x1-r.x0,depth:r.z1-r.z0,options:[kind],step,turn,tightCrop:true,
  });
  const paving=(name:string,r:Box)=>slots(name,r,{classId:"public-paving",
    providerId:"base.public-paving",params:{width:r.x1-r.x0,depth:r.z1-r.z0,rise,side:1,skew:0}});
  const winter=(lot.context.winter??0)>.55 || (lot.context.snow??0)>.45;
  for(const {hand,walk,from,lo,hi,edge} of banks){
    const available=hi-lo,span=edge-from;
    if(available<5.68||span<8.8)continue;
    const deeper=Math.min(available-.25,6.42+.45*pick("play-reach"));
    const width=Math.min(span-4.1,5.74+.44*pick("play-width"));
    const a=from+1.33+.14*pick("verge");
    const z=lo+.12+.15*pick("threshold");
    const contact=z+.16+.16*pick("gate");
    const entryDepth=1.94;
    const vestibule=contact+entryDepth+.18;
    const pad=box(hand,a,a+width,z,z+deeper);
    const entry=box(hand,from,a,contact,contact+entryDepth);
    const rest=box(hand,a+width,a+width+1.83,contact+.06,contact+entryDepth+.17);
    // Preserve a separate lawn, larger than the adult sitting pad. An
    // outboard meadow behind the bench uses original soil under the turf.
    const lawn=box(hand,a+width+.18,edge,z+entryDepth+.50,z+deeper-.28);
    // This small buffer puts the living edge between through foot traffic
    // and play without using even a centimetre of the signed walking lane.
    const plant=box(hand,from+.25,a-.12,vestibule+.33,
        Math.min(z+deeper-.40,vestibule+2.31));
    if((lawn.x1-lawn.x0)*(lawn.z1-lawn.z0)<6||
       !inLand(pad)||!inLand(entry,walk)||!inLand(rest)||!inLand(lawn)||!inLand(plant))continue;
    if(overlaps(entry,pad)||overlaps(rest,pad)||overlaps(lawn,pad)||overlaps(plant,entry,.22))continue;
    const ownerContext=input.contextAt(at(hand*(a+width/2),z+deeper*.62));
    // Family uses are not parking decoration: a quieter smaller yard has
    // a low climbing frame and a sand bed; wider active yards can keep
    // a short slide and its landing. Nothing enters the corner vestibule.
    const active=deeper>=5.96&&width*deeper>=32&&
      pick("active")<.22+.65*(ownerContext.cost??.4);
    const equipZ=(vestibule+z+deeper)/2;
    const high=z+deeper-.18;
    const equipment=active
      ? box(hand,a+.36,a+width-.36,vestibule+.17,high)
      : box(hand,a+.36,a+2.97,equipZ-1.31,equipZ+1.31);
    const sand=active?undefined:box(hand,a+width-2.37,a+width-.25,equipZ-1.07,equipZ+1.07);
    if(equipment.z0<vestibule||equipment.z1>high||sand&&(sand.z0<vestibule||sand.z1>high||
      overlaps(equipment,sand,.29)))continue;
    const fittings:Slot[]=[slots("activity",equipment,active?{classId:"play-slide",params:{
      width:.48,deck:.70,run:1.55,ladder:.37,rungs:3,rail:.46,paint:0x426e69,wear:.28,
    }}:{classId:"climbing-frame",params:{
      frame:"metal",radius:.96,height:1.30,sides:7,tiers:2,alternate:true,
      metal:0x52686c,trim:0x9b8357,wear:.32,
    }},rise,active?hand*Math.PI/2:0)];
    if(sand)fittings.push(slots("sand",sand,{classId:"sandpit",params:{
      width:1.64,depth:1.58,rim:.24,planks:2,paired:false,ledge:.16,fill:.62,wear:.36,
    }},rise));
    const bench=box(hand,a+width+.18,a+width+1.64,contact+.17,contact+entryDepth+.06);
    const dividing=slots("planted-edge",plant,{classId:"planter",providerId:"streetscape.planter",params:{
      width:.65,depth:Math.min(1.48,plant.z1-plant.z0-.17),height:.30,round:false,
      wall:(ownerContext.cost??.40)>.39?"wood":"stone",ribs:0,bands:1,density:.56,
      clumps:winter?4:8,spread:.08,growth:winter ? .18 : .30,flowering:winter?0:.18,drop:winter ? .72 : .17,
    }});
    const companion:Slot[]=[];
    if(motor.options[0]?.params?.crossBays===true){
      // A wide family compound can serve more than the rear slide area.
      // Find a complete second destination by the existing protected walk,
      // beyond the tall block's entrances and entirely inside the same lot.
      // The live rear belt and the primary garden are not spare paving.
      const foot=local(walk), house=lookup("bar"+String(hand));
      const uncut=[pad,entry,rest,lawn,plant];
      const fits=(r:Box)=>inLand(r,walk)&&!uncut.some(q=>overlaps(q,r,.075));
      if(house){
        const shell=local(house);
        const visitor=from+1.54, outside=visitor+4.62;
        const first=Math.max(shell.z1+.72,z+deeper+1.25,foot.z0+.58);
        const last=foot.z1-.79;
        // Try complete placements as a group. The soft shoulder to the
        // facade survives when the sheltered width is too narrow.
        if(outside+.25<edge)for(const start of [first,first+.65,last-4.78]){
          const tail=start+4.78;
          if(start<first-.01||tail>last+.001)continue;
          const visitorPad=box(hand,from,visitor,start+.13,start+2.07);
          const activePad=box(hand,visitor,outside,start,tail);
          const seatEdge=box(hand,outside,outside+1.26,start+.34,tail-.21);
          if(outside+1.26>edge||![visitorPad,activePad,seatEdge].every(fits))continue;
          // A single swing leaves room for an apron on both sides of its
          // movement. Put seats to the side, never in that landing lane.
          const chain=box(hand,visitor+.23,outside-.23,start+.28,tail-.31);
          const twins=[start+.53,tail-1.83].map(f=>box(hand,outside+.15,outside+1.06,f,f+1.39));
          if(!twins.every(fits)||twins.some(b=>overlaps(chain,b,.28)))continue;
          companion.push(paving("swing-access",visitorPad),paving("swing-play",activePad),paving("swing-rest",seatEdge),
            slots("swing",chain,{classId:"swing",providerId:"public-space.swing",params:{
              seats:1,width:.52,depth:.32,height:2.08,clearance:.47,spread:.80,back:.18,
              frame:"metal",seatStock:"pad",round:true,brace:true,planks:4,girth:.067,wire:.012,swing:0,wear:.42,
            }},rise,0),
            ...twins.map((box,index)=>slots("swing-seat-"+String(index+1),box,{classId:"bench",params:{
              shell:"wood",places:2,armEnds:true,gap:0,
            }},rise,hand*Math.PI/2)));
          break;
        }
      }
    }
    return [paving("access",entry),paving("play",pad),paving("rest",rest),
      slots("lawn",lawn,{classId:"public-paving",providerId:"base.public-paving",params:{
        width:lawn.x1-lawn.x0,depth:lawn.z1-lawn.z0,rise:.055,layout:"verge",
      }}),...fittings,slots("seat",bench,{classId:"bench",params:{
        shell:"wood",places:3,armEnds:true,gap:0,
      }},rise,hand*Math.PI/2),dividing,...companion];
  }
  return undefined;
}

/** @param slot The verified part of the family's signed plan.
 * @param asset Native matching stock. @param input Current owner and LOD.
 * @param ground Prepared land beneath the reserved garden.
 * @param yaw Parcel rotation in radians. @returns Real re-used stock, or
 * no asset for an atomic on-lease failure. Only approved leisure beds get
 * seasonal earth and planting; the two signed paths do not change. */
export function longEstateYardStock(
  slot:Slot,asset:Asset,input:PageInput,ground:Surface,yaw:number,
):Asset|undefined {
  if(!innerYardStockFits(slot,asset))return;
  if(slot.id.endsWith(tag+"yard-lawn"))return estateSoftVerge(slot,asset,input,ground,yaw);
  if(slot.id.endsWith(tag+"yard-planted-edge"))return estateLowPlanting(slot,asset,input,ground,yaw);
  if(!slot.id.endsWith(tag+"yard-play")&&!slot.id.endsWith(tag+"yard-swing-play"))return asset;
  return {...asset,meshes:asset.meshes.map(m=>({...m,material:"estate-play-rubber",stock:"rubber",
    color:[.39,.31,.26],roughness:.91}))};
}
