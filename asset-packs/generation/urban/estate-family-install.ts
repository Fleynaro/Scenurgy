import type { Asset, PageInput, Resolved, Surface } from "../contracts";
import { makeBeveledBox } from "@scenurgy/base-pack";
import { parseLocalId } from "@scenurgy/contracts";
import { assetResult } from "../resolver/assets";
import { boundsOf, owner } from "../core/geometry";
import { touches } from "../core/spatial";
import { planEstateFamilyKit, type FamilyBox } from "./estate-family-kit";
import type { Parcel } from "./frontage";
import { familyGroundCourse, familyPavingHeight } from "./estate-family-ground";
import { innerYardStockFits } from "./inner-yard";
import { corners, offset, relative } from "./metric";
import type { Kind, Slot } from "./pockets";
import { roomyBarStation, roomyEstateOptions } from "./roomy-estate-layout";

const prefix=":long-residential-court:";
const step=.23, walk=1.94, seal=1e-5;
const veto=["industrial","service"] as const;
const funding=[{triangles:10450,bytes:2_000_000},{triangles:5950,bytes:1_100_000},{triangles:2580,bytes:510_000}] as const;
type Fit=Readonly<{slots:Slot[]; stock:Map<string,Asset>}>;

/** @param a First box. @param b Second. @param margin Clear physical space.
 * @returns Whether they share occupied land rather than a bearing edge. */
function overlap(a:FamilyBox,b:FamilyBox,margin=0){
  return Math.min(a.x1,b.x1)-Math.max(a.x0,b.x0)>seal-margin&&
    Math.min(a.z1,b.z1)-Math.max(a.z0,b.z0)>seal-margin;
}

/** @param box Candidate level surfacing. @param kept Earlier independent
 * stock already bearing at the same top level. @returns Only uncovered
 * rectangles in deterministic order. Never render a second coplanar deck. */
function without(box:FamilyBox,kept:readonly FamilyBox[]){
  let pieces=[box];
  for(const old of kept)pieces=pieces.flatMap(r=>{
    if(!overlap(r,old))return [r];
    const x0=Math.max(r.x0,old.x0),x1=Math.min(r.x1,old.x1);
    const z0=Math.max(r.z0,old.z0),z1=Math.min(r.z1,old.z1);
    return [
      {x0:r.x0,x1:x0,z0:r.z0,z1:r.z1},{x0:x1,x1:r.x1,z0:r.z0,z1:r.z1},
      {x0,x1,z0:r.z0,z1:z0},{x0,x1,z0:z1,z1:r.z1},
    ].filter(b=>b.x1-b.x0>seal&&b.z1-b.z0>seal);
  });
  return pieces;
}

/** @param slot Positive clipped return which is shorter than the standard
 * uncut public-paving course. @param input Exact owner and representation.
 * @param offer The same 23 cm native return contract as adjacent slabs.
 * @returns One indexed, level bearing rather than a gap or overlapped decal.
 * This construction is reserved for fragments of already admitted paths. */
function shortCourse(slot:Slot,input:PageInput,offer:Kind):Resolved {
  const part=parseLocalId("estate-kit-short-course","/estate-kit");
  const block=makeBeveledBox({id:part,slot:part,size:[slot.width,step,slot.depth],
    radius:0,steps:1,materialScale:1,pose:{position:[0,step/2,0],rotation:[0,0,0,1]}});
  return assetResult({id:slot.id,classId:"public-paving",lod:input.lod,seed:input.map.seed,
    ...(input.signal&&{signal:input.signal})},"base.public-paving",offer.params??{},[{
      part,material:"paving",stock:"paving",color:[.59,.605,.606],roughness:.88,metallic:.01,
      positions:block.positions,normals:block.normals,indices:block.indices,
      surfaces:block.surfaces.map(s=>({...s,part})),
    }],0,{x:0,y:0,z:0});
}

/** @param lot Signed lot actually used by the certified roomy court.
 * @param input Canonical site/stock context and owner windows.
 * @param ground The same surface as the source parcel.
 * @param slots Every f7d slot already admitted.
 * @param original Native stock that has resolved for every existing part.
 * @param resolve Current caller's exact supplier request, including LOD.
 * @returns Atomic optional substitution of only the previous moving play
 * fittings. Keep the existing rubber court, veranda, walk to doors, seats,
 * lawn and planted edge at their previous coordinates. No new use is ever
 * attached to a compact court or the adjacent road owner by this helper. */
export async function offerRoomyFamilyKit(lot:Parcel,input:PageInput,ground:Surface,slots:readonly Slot[],
  original:Map<string,Asset>,resolve:(slot:Slot,offer:Kind)=>Promise<Resolved>):Promise<Fit|undefined>{
  const address=lot.id+prefix;
  const get=(role:string)=>slots.find(s=>s.id===address+role);
  const [left,right,housingLeft,housingRight,lawn,seat,plant,priorAccess,priorPlay,priorRest]=
    ["path-1","path1","bar-1","bar1","yard-lawn","yard-seat","yard-planted-edge","yard-access","yard-play","yard-rest"].map(get);
  if(!left||!right||!housingLeft||!housingRight||!lawn||!seat||!plant||!priorAccess||!priorPlay||!priorRest)return;
  const local=(slot:Slot)=>relative(lot.at,lot.yaw,slot.at);
  const edge=Math.abs(local(right).x)+right.width/2;
  const lotPage=owner(lot.at);
  const room=roomyEstateOptions(lot,input,ground,edge).find(o=>
    [housingLeft,housingRight].every((bar,i)=>{
      const h=i===0?-1:1,station=roomyBarStation(o,h,bar.depth,lot);
      return station!==undefined&&Math.abs(local(bar).z-station)<.0001;
    })&&Math.sign(local(lawn).x)===o.gardenHand);
  if(!room)return;
  const hand=room.gardenHand,bank=hand===1?right:left;
  if(bank.width<walk-seal||bank.options[0]?.params?.rise!==step)return;
  const survey=room.reserve,box:FamilyBox={x0:hand===1?survey.x0:-survey.x1,x1:hand===1?survey.x1:-survey.x0,z0:survey.z0,z1:survey.z1};
  const point=(x:number,z:number)=>offset(lot.at,lot.yaw,hand*x,z);
  const chart=(s:Slot):FamilyBox=>{
    const p=local(s),x=p.x*hand;
    return {x0:x-s.width/2,x1:x+s.width/2,z0:p.z-s.depth/2,z1:p.z+s.depth/2};
  };
  const walkBox=chart(bank),base=ground.groundAt(lot.at);
  if(!Number.isFinite(base)||Math.abs(walkBox.x1+.30-box.x0)>.001)return;
  const oldActivity=get("yard-activity"),oldSand=get("yard-sand");
  if(!oldActivity)return;
  const floors=[priorAccess,priorPlay,priorRest].map(chart);
  const obstacles=slots.filter(s=>s!==bank&&s!==oldActivity&&s!==oldSand&&s!==lawn&&
    s!==priorAccess&&s!==priorPlay&&s!==priorRest).map(chart);
  const green=chart(lawn), checked=new Map<string,boolean>();
  const ok=(b:FamilyBox)=>{
    const key=JSON.stringify(b);const previous=checked.get(key);if(previous!==undefined)return previous;
    const yes=surfaceFits(b);checked.set(key,yes);return yes;
  };
  function surfaceFits(b:FamilyBox){
    if(obstacles.some(o=>overlap(o,b,.035)))return false;
    const width=b.x1-b.x0,depth=b.z1-b.z0;
    const loop=corners(point((b.x0+b.x1)/2,(b.z0+b.z1)/2),lot.yaw,width,depth);
    const bounds=boundsOf(loop);const bearing=ground.bearing?.(loop);
    if(input.protectedLand?.(loop)||input.landUseOverlap?.(loop,veto)||
       input.reservations.some(r=>touches(r.bounds,bounds))||
       bearing&&(bearing.max-bearing.min>.027||Math.abs(bearing.min-base)>.024))return false;
    const nx=Math.ceil(width/.68),nz=Math.ceil(depth/.68);
    for(let i=0;i<=nx;i++)for(let j=0;j<=nz;j++){
      const p=point(b.x0+width*i/nx,b.z0+depth*j/nz),own=owner(p),c=input.contextAt(p);
      if(own.x!==lotPage.x||own.z!==lotPage.z||c.region!=="russia"||(c.urbanDetail??1)<.79||
        (c.era!==undefined&&c.era!=="modern")||c.density===0||(c.industry??0)>=.42||
        c.landUse==="industrial"||c.landUse==="service"||ground.waterAt(p)!==undefined||
        ground.wetDistance(p)<2||Math.abs(ground.groundAt(p)-base)>.021||
        Math.abs(ground.urbanLiftAt?.(p)??0)>1e-4||Math.abs(ground.urbanReliefAt?.(p)??0)>1e-4)return false;
    }
    return true;
  }
  const context=input.contextAt(point((box.x0+box.x1)/2,(box.z0+box.z1)/2));
  // The richer optional use follows an explicitly zoned residential/mixed
  // district. An inferred unlabeled settlement keeps its existing stock.
  if(context.landUse!=="residential"&&context.landUse!=="mixed")return;
  const doorMouths=[chart(priorAccess).z0,...[.50,.68,.77].map(f=>box.z0+(box.z1-box.z0-walk)*f)];
  for(const z0 of doorMouths){
    if(input.signal?.aborted||z0<walkBox.z0+seal||z0+walk>walkBox.z1-seal)continue;
    const kit=planEstateFamilyKit({context,room:box,mouth:{x:walkBox.x1,z0,z1:z0+walk},remaining:funding,
      allows:z=>ok(z.box)});
    if(!kit)continue;
    // Clearance defines what must be empty, not what must be paved. Only
    // the actual movement bed, ladder landing, and pedestrian connections
    // receive raised native stock; retain useful contiguous turf beside it.
    // Seat the sand bed in the inner half of its permitted reserve. The
    // short side entrance then stops at the fittings, rather than paving
    // through the intentional long verge behind them.
    const pieces=kit.pieces.map(p=>p.role==="sand"?{...p,x:p.x-.43}:p);
    const terminal=kit.kit==="swing-and-sand"?Math.max(...pieces.map(p=>p.x+.76)):undefined;
    const hard=kit.zones.flatMap(zone=>{
      const q=zone.box;
      if(zone.use==="connection"){
        return [terminal!==undefined&&q.x1-q.x0>4&&terminal>q.x0+walk?
          {...zone,box:{...q,x1:Math.min(q.x1,terminal)}}:zone];
      }
      if(zone.use==="quiet")return [zone];
      const role=zone.use==="swing-sweep"?"swing":zone.use==="slide-run"?"slide":"sand";
      const p=pieces.find(k=>k.role===role);
      if(!p)return [];
      if(role==="slide"){
        const support={x0:p.x-.58,x1:p.x+.58,z0:q.z0,z1:q.z1};
        const towardsHigh=p.z-q.z0<q.z1-p.z;
        const landing={x0:q.x0,x1:support.x0,
          z0:towardsHigh?q.z1-1.54:q.z0,z1:towardsHigh?q.z1:q.z0+1.54};
        return [{use:zone.use,box:support},{use:"connection" as const,box:landing}];
      }
      const halfWidth=role==="swing"?1.68:1.225,halfDepth=role==="swing"?1.23:.92;
      const support={x0:p.x-halfWidth,x1:p.x+halfWidth,z0:p.z-halfDepth,z1:p.z+halfDepth};
      // The adjacent shared course ends at the near edge of this play
      // envelope. Make a short clear level foot stub, not a second square.
      const towardsHigh=kit.zones.some(o=>o.use==="connection"&&
        Math.abs(o.box.z0-q.z1)<seal&&Math.min(o.box.x1,q.x1)>Math.max(o.box.x0,q.x0)+.10);
      const link={x0:p.x-.74,x1:p.x+.74,z0:towardsHigh?support.z1:q.z0,
        z1:towardsHigh?q.z1:support.z0};
      return [{use:zone.use,box:support},{use:"connection" as const,box:link}];
    });
    const turfCuts=hard.map(z=>z.box);
    const xStarts=[green.x0,green.x1-1.25,...turfCuts.map(p=>p.x1)];
    const zStarts=[green.z0,green.z1-4.20,...turfCuts.map(p=>p.z1)];
    // Look for a single genuinely usable strip, not a sum of chopped
    // fragments produced by subtracting clipped paving intersections.
    if(!xStarts.some(x=>x>=green.x0-seal&&x+1.25<=green.x1+seal&&zStarts.some(z=>
      z>=green.z0-seal&&z+4.20<=green.z1+seal&&!turfCuts.some(c=>overlap(c,{x0:x,x1:x+1.25,z0:z,z1:z+4.20}))
    )))continue;
    const proposal:Slot[]=[], union=[...floors];
    for(const zone of hard){
      for(const b of without(zone.box,union)){
        const width=b.x1-b.x0,depth=b.z1-b.z0;
        const id=address+"kit-floor-"+zone.use+"-"+String(proposal.length);
        proposal.push({id,at:point((b.x0+b.x1)/2,(b.z0+b.z1)/2),width,depth,tightCrop:true,
          options:[{providerId:"base.public-paving",classId:"public-paving",params:{width,depth,rise:step,skew:0,side:1}}]});
        union.push(b);
      }
    }
    if(proposal.length>20)continue;
    for(const p of pieces){
      const z=kit.zones.find(k=>k.use===p.use);
      if(!z)break;
      // Slot bounds are symmetric around the nominal stock anchor;
      // additionally validate its asymmetric authored reservation below.
      const id=address+"kit-"+p.role,width=2*Math.min(p.x-z.box.x0,z.box.x1-p.x),
        depth=2*Math.min(p.z-z.box.z0,z.box.z1-p.z);
      if(width<=0||depth<=0)break;
      proposal.push({id,at:point(p.x,p.z),width,depth,step,turn:hand*p.yaw,tightCrop:true,
        options:[{classId:p.classId,providerId:p.providerId,params:p.params}]});
    }
    if(proposal.filter(s=>!s.id.startsWith(address+"kit-floor-")).length!==pieces.length)continue;
    const native=new Map<string,Asset>();
    let triangles=0,bytes=32768;
    const cap=funding[input.lod];
    for(const s of proposal){
      const offer=s.options[0];if(!offer)break;
      const got=offer.classId==="public-paving"&&Math.min(s.width,s.depth)<1
        ?shortCourse(s,input,offer):await resolve(s,offer);
      if(got.issue||got.asset.providerId!==offer.providerId||!innerYardStockFits(s,got.asset))break;
      // Charge the actual installed stock before replacing either former
      // fixture. Estimates above keep selection consistent across views;
      // this last cap covers provider growth and the clipped native courses.
      for(const m of got.asset.meshes){
        triangles+=m.indices.length/3;
        bytes+=m.positions.byteLength+m.indices.byteLength+(m.normals?.byteLength??0)+
          (m.colors?.byteLength??0)+(m.surfaceMap?.rgba.byteLength??0)+(m.surfaceMap?.uv.byteLength??0);
      }
      if(triangles>cap.triangles||bytes>cap.bytes)break;
      const isActivity=s.id.includes("kit-floor-swing-sweep")||s.id.includes("kit-floor-slide-run")||s.id.includes("kit-floor-sand");
      native.set(s.id,isActivity?{...got.asset,meshes:got.asset.meshes.map(m=>({...m,
        material:"estate-play-rubber",stock:"rubber",color:[.39,.31,.26],roughness:.91}))}:got.asset);
    }
    if(native.size!==proposal.length)continue;
    // The source layout connects to a raised city walk, but its interior
    // need not inherit the same curb height. Treat old and new floors as
    // one network: otherwise an old rubber rectangle survives under the
    // independently fitted equipment even when its children are corrected.
    const patches=[priorAccess,priorPlay,priorRest,...proposal.filter(s=>s.id.startsWith(address+"kit-floor-"))];
    const boxes=patches.map(chart),bankBox=chart(bank),network=boxes.concat(bankBox);
    const stock=new Map(original);stock.delete(oldActivity.id);if(oldSand)stock.delete(oldSand.id);
    for(const [id,a] of native)stock.set(id,a);
    let complete=true;
    // Retain the entire true foot envelope of benches, sand boards and
    // frame legs. A nominal anchor can be well supported while the corner
    // of a wooden sandpit hangs beyond a rounded surface.
    const fixtures=[seat,...proposal.filter(s=>!s.id.startsWith(address+"kit-floor-"))];
    for(const s of fixtures){
      const a=stock.get(s.id);if(!a){complete=false;break;}
      const turn=(s.turn??0)-(a.frontYaw??0),center=local(s);
      const hold={x0:Infinity,x1:-Infinity,z0:Infinity,z1:-Infinity};
      for(const m of a.meshes)for(let k=0;k<m.positions.length;k+=3){
        if(m.positions[k+1]!>a.min.y+.004)continue;
        const foot=offset(center,turn,m.positions[k]!-(a.anchor?.x??0),m.positions[k+2]!-(a.anchor?.z??0));
        const x=hand*foot.x,z=foot.z;
        if(!boxes.some(b=>x>=b.x0-seal&&x<=b.x1+seal&&z>=b.z0-seal&&z<=b.z1+seal)||
          Math.abs(familyPavingHeight(x-bankBox.x1)-familyPavingHeight(hand*center.x-bankBox.x1))>.012){
          complete=false;break;
        }
        hold.x0=Math.min(hold.x0,x-.018);hold.x1=Math.max(hold.x1,x+.018);
        hold.z0=Math.min(hold.z0,z-.018);hold.z1=Math.max(hold.z1,z+.018);
      }
      if(!complete||!Number.isFinite(hold.x0)){complete=false;break;}
      network.push(hold);
    }
    if(!complete)continue;
    for(const [i,s] of patches.entries()){
      const a=stock.get(s.id);if(!a){complete=false;break;}
      const placed=familyGroundCourse(s,a,boxes[i]!,network,hand,bankBox.x1,input,base-ground.groundAt(s.at));
      if(!placed){complete=false;break;}
      stock.set(s.id,placed);
    }
    if(!complete)continue;
    const all=slots.filter(s=>s!==oldActivity&&s!==oldSand).concat(proposal);
    const moved=all.map(s=>s===seat||pieces.some(p=>s.id===address+"kit-"+p.role)?
      {...s,y:base+familyPavingHeight(local(s).x*hand-bankBox.x1)}:s);
    const charged=[...proposal.map(s=>stock.get(s.id)!),...patches.slice(0,3).map(s=>stock.get(s.id)!)];
    triangles=0;bytes=32768;
    for(const a of charged)for(const m of a.meshes){
      triangles+=m.indices.length/3;
      bytes+=m.positions.byteLength+m.indices.byteLength+(m.normals?.byteLength??0)+(m.colors?.byteLength??0)+
        (m.surfaceMap?.rgba.byteLength??0)+(m.surfaceMap?.uv.byteLength??0);
    }
    if(triangles>cap.triangles||bytes>cap.bytes)continue;
    return {slots:moved,stock};
  }
  return undefined;
}
