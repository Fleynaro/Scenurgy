import { LAND_USES, type Asset, type Context, type Instance, type Lod, type PageInput, type Surface, type Values, type XZ } from "../contracts";
import { boundsOf, dice, owner, pointInPolygon } from "../core";
import { touches } from "../core/spatial";
import type { Parcel } from "./frontage";
import type { HomeEnclosure } from "./home-enclosure";
import { corners, occupies, offset, relative, sweep } from "./metric";
import { halfDrive } from "./yard";

export const motorYardWork = ":motor-yard:";
export const walkYardWork = ":walk-yard:";
/** Avoid three stock surveys for small, quiet or simply empty yards. */
export const wantsWalkYard = (lot: Parcel, input: PageInput) =>
  !!input.softDistricts && !lot.source.startsWith("~auto:") && allowed(lot.context) && lot.context.landUse === undefined &&
  lot.width >= 18 && lot.depth >= 24 && lot.centerScore < .56 &&
  (lot.urbanity < .84 || lot.districtBias === "private" || lot.density < .58) &&
  dice(input.map.seed, lot.id+walkYardWork+"taken") < .58;
const walk = 1.36, half = walk / 2, slabRise = .05, visibleRise = .016;
type Box = Readonly<{ left:number; right:number; back:number; front:number }>;
type Offer = { name:string; box:Box; classId:string; providerId:string; params:Values; yaw?:number };
type Point = readonly [x:number,y:number,z:number];
type Triangle = readonly [Point,Point,Point];

const box=(x:number,z:number,w:number,d:number):Box=>({left:x-w/2,right:x+w/2,back:z-d/2,front:z+d/2});
const w=(b:Box)=>b.right-b.left,d=(b:Box)=>b.front-b.back;
const cx=(b:Box)=>(b.left+b.right)/2,cz=(b:Box)=>(b.back+b.front)/2;
const overlaps=(a:Box,b:Box,gap=0)=>a.left<b.right+gap&&a.right>b.left-gap&&a.back<b.front+gap&&a.front>b.back-gap;
const allowed=(c:Context)=>c.region==="russia"&&(c.era===undefined||c.era==="modern")&&
  (c.landUse===undefined||c.landUse==="mixed"||c.landUse==="residential")&&
  (c.urbanDetail??1)>=.64&&(c.urbanRelief??0)===0;

/** Use the actual provider's roof/porch envelope, not the frontage slot
 * containing the whole house. Vehicles must still reach their original apron. */
function footprint(lot:Parcel,item:Instance,asset:Asset):Box {
  const origin=relative(lot.at,lot.yaw,item.at), yaw=item.yaw-lot.yaw;
  const p=[asset.min.x,asset.max.x].flatMap(x=>[asset.min.z,asset.max.z].map(z=>offset(origin,yaw,x,z)));
  return {left:Math.min(...p.map(q=>q.x)),right:Math.max(...p.map(q=>q.x)),
    back:Math.min(...p.map(q=>q.z)),front:Math.max(...p.map(q=>q.z))};
}
/** The old orchard and flower reserve spans the potential set, not the
 * bushes actually installed. Inspect each visible part below head height
 * so a large old canopy does not block a walk under it. */
function obstacleBoxes(lot:Parcel,item:Instance):Box[]{
  const origin=relative(lot.at,lot.yaw,item.at),yaw=item.yaw-lot.yaw;
  return item.meshes.flatMap(m=>{
    let left=Infinity,right=-Infinity,back=Infinity,front=-Infinity;
    for(let k=0;k<m.positions.length;k+=3){
      if(m.positions[k+1]!>2.60)continue;
      const p=offset(origin,yaw,m.positions[k]!,m.positions[k+2]!);
      left=Math.min(left,p.x);right=Math.max(right,p.x);back=Math.min(back,p.z);front=Math.max(front,p.z);
    }
    return Number.isFinite(left+right+back+front)?[{left,right,back,front}]:[];
  });
}
function indexedTop(apron:Instance,lawnOnly:boolean,rise:number):Triangle[] {
  const tris:Triangle[]=[];
  for(const m of apron.meshes) {
    if(!m.part.startsWith("lawn")&&(lawnOnly||!m.part.startsWith("path")))continue;
    const p=m.positions;
    for(let k=0;k<m.indices.length;k+=3){
      const i=m.indices[k]!*3,j=m.indices[k+1]!*3,l=m.indices[k+2]!*3;
      if([i,j,l].some(a=>Math.abs(p[a+1]!-rise)>.009))continue;
      tris.push([[p[i]!,p[i+1]!,p[i+2]!],[p[j]!,p[j+1]!,p[j+2]!],[p[l]!,p[l+1]!,p[l+2]!]]);
    }
  }
  return tris;
}
const cross=(a:Point,b:Point,p:XZ)=>(b[0]-a[0])*(p.z-a[2])-(b[2]-a[2])*(p.x-a[0]);
function touchesTop(t:Triangle,p:XZ){
  const a=cross(t[0],t[1],p),b=cross(t[1],t[2],p),c=cross(t[2],t[0],p);
  return Math.abs(cross(t[0],t[1],{x:t[2][0],z:t[2][2]}))>1e-8&&
    (Math.min(a,b,c)>-.001||Math.max(a,b,c)<.001);
}
function stockFits(a:Asset,o:Offer){
  if(a.providerId!==o.providerId||!a.meshes.some(m=>m.indices.length>0)||a.contact||
     Math.abs(a.anchor?.x??0)>.005||Math.abs(a.anchor?.z??0)>.005||Math.abs(a.anchor?.y??0)>.005)return false;
  const yaw=(o.yaw??0)-(a.frontYaw??0);
  const cs=[a.min.x,a.max.x].flatMap(x=>[a.min.z,a.max.z].map(z=>offset({x:0,z:0},yaw,x,z)));
  if(cs.some(p=>Math.abs(p.x)>w(o.box)/2+.009||Math.abs(p.z)>d(o.box)/2+.009))return false;
  return o.classId==="public-paving"?Math.abs(a.max.y-slabRise)<.001:a.min.y>=-.06&&a.min.y<=.035;
}
function course(name:string,b:Box):Offer{
  return {name,box:b,classId:"public-paving",providerId:"base.public-paving",
    params:{width:w(b),depth:d(b),rise:slabRise}};
}
export type SurveyedNative = { item:Instance; asset:Asset };
export type NativeMeasure = (lod:Lod)=>Promise<SurveyedNative|undefined>;
export type YardMeasure = {home:SurveyedNative; apron:Instance; obstacles:readonly SurveyedNative[]; shed?:SurveyedNative};
const spans=[0,1,2] as const;
const union=(p:readonly Box[]):Box=>({left:Math.min(...p.map(b=>b.left)),right:Math.max(...p.map(b=>b.right)),
  back:Math.min(...p.map(b=>b.back)),front:Math.max(...p.map(b=>b.front))});
type Yard = { items:Instance[]; mask:(x:number,z:number,radius:number)=>boolean };

/** A signed, flat, still-private parcel may host ONE complete
 * rear programme. The walk branches from the existing front footpath
 * on the quieter side or opposite the garage; a real paved bend, not a teleport
 * through the house. Every lawn and every old programme still owns its own ground. */
export async function furnishResidentialRear(lot:Parcel,fence:HomeEnclosure,surveys:readonly YardMeasure[],
  surface:Surface,input:PageInput,verify:(lod:Lod)=>Promise<boolean>):Promise<Yard|undefined>{
  const ctx=lot.context, apron=surveys[input.lod]?.apron, rise=apron?.params?.rise;
  const motor=!!fence.drive, role=motor?motorYardWork:walkYardWork;
  if((!motor&&!wantsWalkYard(lot,input))||!apron||surveys.length!==spans.length||!allowed(ctx)||rise!==.23||input.signal?.aborted||
     surveys.some(s=>Boolean(fence.shed)!==Boolean(s.shed)||s.apron.params?.rise!==rise||
       Math.abs(s.apron.at.y-fence.ground)>.001||Math.hypot(s.apron.at.x-apron.at.x,s.apron.at.z-apron.at.z)>.001||
       Math.abs(Math.sin((s.apron.yaw-lot.yaw)/2))>1e-7))return;
  const feet=fence.courses.flatMap(c=>c.feet);
  const envelope={left:Math.min(...feet.map(p=>p[0]))+.42,right:Math.max(...feet.map(p=>p[0]))-.42,
    back:Math.min(...feet.map(p=>p[2]))+.46,front:fence.front-.38};
  // Take one canonical envelope from all emitted tiers. A cottage roof,
  // a Far shrub proxy, and the detailed arbor must not make a path move
  // or an entire programme appear/disappear while a camera approaches.
  const house=union(surveys.map(n=>footprint(lot,n.home.item,n.home.asset)));
  if(house.back-envelope.back<5.05 || envelope.right-envelope.left<18)return;
  const old=[house,...surveys.flatMap(s=>s.shed?[footprint(lot,s.shed.item,s.shed.asset)]:[]),
    ...surveys.flatMap(s=>s.obstacles.flatMap(n=>obstacleBoxes(lot,n.item)))];
  const pad=relative(lot.at,lot.yaw,apron.at);
  const allTop=surveys.map(s=>indexedTop(s.apron,false,rise)),lawn=surveys.map(s=>indexedTop(s.apron,true,rise));
  if([...allTop,...lawn].some(t=>!t.length))return;
  const map=(x:number,z:number)=>offset(lot.at,lot.yaw,x,z);
  const own=owner(lot.at);
  const pick=(name:string)=>dice(input.map.seed,lot.id+role+name);
  const choice=pick("walk bank")<.5?-1:1;
  const sides=motor?[fence.drive>0?-1:1]:[choice,-choice];
  const lane=motor?box(pad.x+fence.drive,cz(envelope),2*halfDrive+.54,d(envelope)):undefined;
  const denied=motor?["industrial","service"] as const:LAND_USES;
  const badFeatures=input.map.features.filter(f=>f.kind==="area"&&f.context&&!allowed({...ctx,...f.context}));
  function accepts(b:Box,allowFootway=false) {
    if(b.left<envelope.left||b.right>envelope.right||b.back<envelope.back||b.front>envelope.front||
       (lane&&overlaps(b,lane,.06))||old.some(o=>overlaps(b,o,.10)))return false;
    const at=map(cx(b),cz(b)), ring=corners(at,lot.yaw,w(b),d(b)), bb=boundsOf(ring);
    if(ring.some(q=>{const n=owner(q);return n.x!==own.x||n.z!==own.z;})||
       input.reservations.some(v=>touches(bb,v.bounds))||input.protectedLand?.(ring)||
       input.landUseOverlap?.(ring,denied))return false;
    for(const f of badFeatures){
      if(f.kind!=="area"||!touches(bb,boundsOf(f.points)))continue;
      if(ring.some(p=>pointInPolygon(p,f.points))||f.points.some(p=>pointInPolygon(p,ring)))return false;
      let prev=f.points.at(-1);
      for(const p of f.points){if(prev&&occupies(ring,sweep(prev,p,0))) return false;prev=p;}
    }
    const bearing=surface.bearing?.(ring);
    if(!bearing||Math.max(Math.abs(bearing.min-fence.ground),Math.abs(bearing.max-fence.ground))>.002||
      [at,...ring].some(q=>!allowed(input.contextAt(q))||surface.waterAt(q)!==undefined||surface.wetDistance(q)<1.5))return false;
    // Read only genuine highest indexed apron faces. Test both edges
    // and interior stations at sub-step distance on every run and floor.
    const face=allowFootway?allTop:lawn;
    const dx=Math.max(1,Math.ceil(w(b)/.43)), dz=Math.max(1,Math.ceil(d(b)/.43));
    for(let j=0;j<=dz;j++)for(let i=0;i<=dx;i++){
      const p={x:b.left+i*w(b)/dx-pad.x,z:b.back+j*d(b)/dz-pad.z};
      if(face.some(tier=>!tier.some(t=>touchesTop(t,p))))return false;
    }
    return true;
  }
  const wide=envelope.right-envelope.left;
  const winter=(ctx.winter??0)>.48||(ctx.snow??0)>.43;
  const productive=!winter&&(ctx.cultivation??.56)>.33&&(ctx.warmth??.48)>.32;
  const wish=productive&&pick("district use")<.64?["crop","trellis","rest"]
    :productive?["rest","trellis","crop"]:["rest"];
  // A deep backing plot can contain a lockable tool store. It is not
  // a new parking lease: the door faces the private footpath. Narrower
  // plots retain the growing beds, glasshouse or open turf.
  if (!motor && productive && wide >= 23 && house.back-envelope.back >= 6.9) {
    const n=wish.indexOf("crop");
    if(n>=0)wish.splice(n,0,"crop-rows");
  }
  if (!motor && wide >= 19 && house.back-envelope.back >= 6.4 && pick("tool shed") < (productive ? .35 : .71))
    wish.unshift("tool");
  for (const side of sides) {
  const edge=side<0?house.left:house.right;
  for(const spread of [.94,1.41,2.10,2.93]){
    const sx=edge+side*spread;
    const entryX=pad.x+(motor?side*.84:0);
    if(Math.abs(sx-entryX)<walk*1.4)continue;
    for(const setback of [.83,1.57,2.76,4.05,5.45]){
      const entryZ=house.front+half+setback;
      const front=box((sx+entryX)/2+side*half/2,entryZ,Math.abs(sx-entryX)+half,walk);
      if(!accepts(front,true))continue;
      for(const headroom of [.89,1.55,2.15,2.83,3.46]){
        const z=house.back-half-headroom;
        const stem=box(sx,(entryZ-half+z+half)/2,walk,entryZ-z-walk);
        if(d(stem)<1||!accepts(stem))continue;
        for(const inward of [2.04,3.12,4.61,5.89,-2.18,-3.25]){
          const roomX=sx-side*inward;
          const bend=box((sx+roomX)/2+side*Math.sign(inward)*half/2,z,Math.abs(sx-roomX)+half,walk);
          if(!accepts(bend))continue;
          for(const use of wish){
            // Three separate spatial programmes: a greenhouse + open
            // beds; a trellis bank; or a shallower orthogonal rest terrace.
            // Scale choices fit physical ground, not a per-seed exception.
            const crop=use==="crop", rows=use==="crop-rows", trellis=use==="trellis", tool=use==="tool";
            const deep=tool?4.18:rows?4.75:crop?3.65:trellis?3.12:3.18;
            const frontage=z-half;
            const centre=frontage-deep/2;
            const span=tool?4.94:rows?7.2:crop?(wide>25?5.35:4.78):trellis?3.59:3.92;
            const room=box(roomX,centre,span,deep);
            if(!accepts(room))continue;
            const breezeway=box(roomX,frontage-1.33/2,span,1.33);
            const inner=room.back; 
            const dressing:Offer[]=rows?[
              {name:"greenhouse",box:box(roomX+side*1.50,inner+1.66,2.88,3.15),classId:"greenhouse",
                providerId:"rural-stock.greenhouse",params:{width:2.39,bays:3,pitch:.76,opening:.82,crest:0,eaves:1.9,rise:.43}},
              ...Array.from({length:3},(_,n):Offer=>({name:"raised-row-"+n,
                box:box(roomX-side*(1.72+.10*(n%2)),inner+.48+n*.98,2.05,.77),classId:"planter",
                providerId:"streetscape.planter",params:{width:1.80-.13*n,depth:.58,height:.22+.02*n}})),
            ]:crop?[
              {name:"greenhouse",box:box(roomX+side*.87,inner+1.15,2.54,2.27),classId:"greenhouse",
                providerId:"rural-stock.greenhouse",params:{width:2.15,bays:2,pitch:.69,opening:.78,crest:0,eaves:1.91,rise:.42}},
              {name:"cultivation-bed-a",box:box(roomX-side*(span/2-.59),inner+.50,.97,.84),classId:"planter",
                providerId:"streetscape.planter",params:{width:.79,depth:.66,height:.24}},
              {name:"cultivation-bed-b",box:box(roomX-side*(span/2-.59),inner+1.49,.97,.84),classId:"planter",
                providerId:"streetscape.planter",params:{width:.79,depth:.66,height:.26}},
            ]:trellis?[
              {name:"trellis",box:box(roomX,inner+.43,2.47,.79),classId:"trellis",providerId:"rural-stock.trellis",
                params:{width:2.07,height:1.65,depth:.47}},
              {name:"cultivation-bed-a",box:box(roomX-side*.84,inner+1.29,1.48,.69),classId:"planter",
                providerId:"streetscape.planter",params:{width:1.23,depth:.51,height:.25}},
              {name:"cultivation-bed-b",box:box(roomX+side*.84,inner+1.29,1.48,.69),classId:"planter",
                providerId:"streetscape.planter",params:{width:1.23,depth:.51,height:.26}},
            ]:tool?[
              {name:"tool-store",box:box(roomX + side*.85,inner+1.23,2.77,2.40),classId:"garden-tool-store",
                providerId:"urban.garden-tool-store",params:{width:2.42,depth:2.10,height:2.11}},
              {name:"tool-barrow",box:box(roomX-side*1.52,inner+1.22,1.27,1.83),classId:"wheelbarrow",
                providerId:"rural-stock.wheelbarrow",yaw:side*Math.PI/2,
                params:{width:.59,length:.83,reach:.48,frame:"wood",metal:0x606052}},
            ]:[
              {name:"bench",box:box(roomX+side*.26,inner+.55,2.67,.94),classId:"bench",
                providerId:"streetscape.waiting-seats",params:{places:3,shell:"wood",gap:0,armEnds:true}},
              {name:"flower-box",box:box(roomX-side*(span/2-.44),inner+.70,.74,1.26),classId:"planter",
                providerId:"streetscape.planter",params:{width:.56,depth:1.06,height:winter?.34:.42}},
              {name:"side-box",box:box(roomX+side*(span/2-.4),inner+1.43,.73,.67),classId:"planter",
                providerId:"streetscape.planter",params:{width:.55,depth:.50,height:.23}},
            ];
            if(dressing.some((o,i)=>overlaps(o.box,breezeway)||dressing.slice(0,i).some(v=>overlaps(o.box,v.box,.025))||
               o.box.left<room.left||o.box.right>room.right||o.box.back<room.back||o.box.front>room.front))continue;
            const offers=[course("front-branch",front),course("side-walk",stem),course("rear-bend",bend),course("landing",room),...dressing];
            const items:Instance[]=[];
            for(const o of offers){
              const at=map(cx(o.box),cz(o.box)), context=input.contextAt(at), id=lot.id+role+use+":"+o.name;
              const variants=await Promise.all(spans.map(lod=>input.resolve({id,classId:o.classId,
                providerId:o.providerId,params:o.params,context,seed:input.map.seed,lod,
                ...(input.signal&&{signal:input.signal})})));
              const answer=variants[input.lod]!;
              if(answer.issue||variants.some(a=>a.issue||!stockFits(a.asset,o)))break;
              const a=answer.asset,y=apron.at.y+rise+visibleRise-(o.classId==="public-paving"?slabRise:0);
              items.push({id,at:{...at,y},classId:o.classId,providerId:a.providerId,source:lot.source,
                context,params:a.params,yaw:lot.yaw+(o.yaw??0)-(a.frontYaw??0),meshes:a.meshes});
            }
            if(items.length!==offers.length)continue;
            // Accept the whole route only behind a certified old perimeter
            // in every LOD, without publishing any comparison-course meshes.
            for(const lod of spans)if(lod!==input.lod&&!await verify(lod))return;
            const cropRect=input.crop;
            const hard=[front,stem,bend,room];
            return {
              items:cropRect?items.filter((a,i)=>touches(cropRect,boundsOf(corners(a.at,lot.yaw,w(offers[i]!.box),d(offers[i]!.box))))):items,
              mask:(x,z,radius)=>hard.some(b=>x+pad.x+radius>b.left&&x+pad.x-radius<b.right&&
                z+pad.z+radius>b.back&&z+pad.z-radius<b.front),
            };
          }
        }
      }
    }
  }
  }
  return;
}
