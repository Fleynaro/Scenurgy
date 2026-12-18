import type { Asset, Context, PageInput, ResolveRequest, Surface, XZ } from "../contracts";
import { boundsOf, dice, owner } from "../core";
import { touches } from "../core/spatial";
import type { Parcel } from "./frontage";
import { corners, offset, relative } from "./metric";
import type { Kind, Slot } from "./pockets";
import { withoutPosts } from "./private-boundary";

export const constructionRoom = ":active-site:";
const floor = .23, gate = 4.1, vehicleHalf = 2.2, crewHalf = .91;
type Box = { left:number; right:number; back:number; front:number };
type Piece = { slot:Slot; bounds:Box; course?:true; omit?:readonly number[] };
type Request = (slot:Slot,kind:Kind,context:Context)=>ResolveRequest;
type Native = Readonly<{slots:readonly Slot[]; stock:Map<string,Asset>}>;
const box=(x:number,z:number,w:number,d:number):Box=>({left:x-w/2,right:x+w/2,back:z-d/2,front:z+d/2});
const w=(b:Box)=>b.right-b.left,d=(b:Box)=>b.front-b.back;
const cx=(b:Box)=>(b.left+b.right)/2,cz=(b:Box)=>(b.back+b.front)/2;
const hits=(a:Box,b:Box,slack=.06)=>a.left<b.right+slack&&a.right>b.left-slack&&
  a.back<b.front+slack&&a.front>b.back-slack;
const enclosed=(a:Box,b:Box,e=.008)=>a.left>b.left-e&&a.right<b.right+e&&a.back>b.back-e&&a.front<b.front+e;
const friendly=(c:Context)=>c.region==="russia"&&(c.era===undefined||c.era==="modern")&&
  (c.urbanDetail??1)>=.6&&(c.urbanRelief??0)===0&&c.density!==0&&
  c.landUse!=="service"&&c.landUse!=="industrial";

function measured(lot:Parcel,s:Slot,a:Asset,below=Infinity):Box|undefined {
  const p=relative(lot.at,lot.yaw,s.at), turn=(s.turn??0)-(a.frontYaw??0);
  let left=Infinity,right=-Infinity,back=Infinity,front=-Infinity;
  for(const m of a.meshes)for(let k=0;k<m.positions.length;k+=3){
    if(m.positions[k+1]!>below)continue;
    const v=offset(p,turn,m.positions[k]!-(a.anchor?.x??0),m.positions[k+2]!-(a.anchor?.z??0));
    left=Math.min(left,v.x);right=Math.max(right,v.x);back=Math.min(back,v.z);front=Math.max(front,v.z);
  }
  return Number.isFinite(left+right+back+front)?{left,right,back,front}:undefined;
}
const hull=(samples:readonly Box[]):Box=>({left:Math.min(...samples.map(b=>b.left)),
  right:Math.max(...samples.map(b=>b.right)),back:Math.min(...samples.map(b=>b.back)),
  front:Math.max(...samples.map(b=>b.front))});
const vertex=(x:number,z:number)=>[x,0,z] as const;

/** Refit a genuinely active residential construction lease, never found
 * on a spare patch of roadside grass. The shell, tower plant, existing
 * safety sign and paved grade are not replaced. New rooms, hoarding and
 * access are accepted together, or the old site stays byte-for-byte. */
export async function completeConstruction(lot:Parcel,slots:readonly Slot[],surface:Surface,input:PageInput,
  resolve:Request):Promise<Native|undefined>{
  const {id,width,depth,yaw,at,context}=lot;
  const shell=slots.find(s=>s.id===id), crane=slots.find(s=>s.id===id+":crane"),
    pad=slots.find(s=>s.id===id+":paving"), sign=slots.find(s=>s.id===id+":restriction");
  const unfinished=shell?.options[0]?.params?.unfinished;
  if(!shell||!crane||!pad||!sign||typeof unfinished!=="number"||unfinished<.15||
    shell.step!==floor||crane.step!==floor||pad.options[0]?.params?.rise!==floor||
    !friendly(context)||lot.returns.length||width<24.5||depth<30||input.signal?.aborted)return;
  const y=surface.groundAt(at), ownerPage=owner(at);
  const here=(x:number,z:number)=>offset(at,yaw,x,z);
  const withinPage=(q:XZ)=>{const p=owner(q);return p.x===ownerPage.x&&p.z===ownerPage.z;};
  const core=[shell,crane,pad,sign];
  const profiles=await Promise.all(([0,1,2] as const).map(async lod=>{
    const items=await Promise.all(core.map(s=>input.resolve({...resolve(s,s.options[0]!,input.contextAt(s.at)),lod})));
    if(items.some(p=>p.issue))return;
    const [house,mast,slab,warning]=items.map(p=>p.asset);
    if(!house||!mast||!slab||!warning||!mast.meshes.length||!slab.meshes.length||
      slab.providerId!=="base.public-paving"||Math.abs(slab.max.y-floor)>.001)return;
    const wall=measured(lot,shell,house), craneFoot=measured(lot,crane,mast,2.35),
      restriction=measured(lot,sign,warning);
    if(!wall||!craneFoot||!restriction)return;
    return {wall,craneFoot,restriction,items:[house,mast,slab,warning]};
  }));
  if(!profiles.every((q):q is NonNullable<typeof q>=>q!==undefined))return;
  if (slots.some(s => !core.includes(s) && !s.id.startsWith(id + ":hoarding:"))) return;
  const profile=profiles[input.lod]!;
  const old=core.map((s,n)=>[s.id,profile.items[n]!] as const);
  const walls=hull(profiles.map(q=>q.wall)), foot=hull(profiles.map(q=>q.craneFoot)),
    keepSign=hull(profiles.map(q=>q.restriction));
  const left=-width/2+.40,right=width/2-.40, back=-depth/2+.27,front=depth/2-.39;
  const floorLease={left:left+.24,right:right-.24,back:back+.24,front:front-.24};
  const apron=relative(at,yaw,pad.at);
  const terrain=box(apron.x,apron.z,pad.width-.025,pad.depth-.025);
  const drive=box(gate,(front+Math.min(walls.front,front-3.1))/2,2*vehicleHalf,
    front-Math.min(walls.front,front-3.1)+.38);
  const build=unfinished>=.54?"structure":"finish";
  const pick=(k:string)=>dice(input.map.seed,id+constructionRoom+k);
  const forbidden=["service","industrial"] as const;
  function hasFloor(b:Box,permitDrive=false) {
    if(!enclosed(b,floorLease)||!enclosed(b,terrain)||
       [walls,foot,keepSign].some(o=>hits(o,b,.13))||(!permitDrive&&hits(b,drive,.18)))return false;
    const center=here(cx(b),cz(b)),ring=corners(center,yaw,w(b),d(b));
    const bd=boundsOf(ring),bed=surface.bearing?.(ring);
    return withinPage(center)&&!!bed&&Math.max(Math.abs(bed.min-y),Math.abs(bed.max-y))<.002&&
      !input.reservations.some(p=>p.id.startsWith("pin:")&&touches(p.bounds,bd))&&!input.protectedLand?.(ring)&&
      !input.landUseOverlap?.(ring,forbidden)&&[center,...ring].every(q=>friendly(input.contextAt(q))&&
        surface.waterAt(q)===undefined&&surface.wetDistance(q)>1.20);
  }
  const start=Math.max(walls.front+.32,front-5.8);
  const stop=front-.39,r=stop-start;
  if(r<2.75||!withinPage(at))return;
  const across=(b:Box)=>Math.abs(cx(b)-gate)>(w(b)/2+vehicleHalf+.2);
  const spec=(part:string,b:Box,kind:Kind,step=floor,turn=0):Piece=>({bounds:b,
    slot:{id:id+constructionRoom+part,at:here(cx(b),cz(b)),width:w(b),depth:d(b),step,turn,
      tightCrop:true,options:[kind]}});
  const chosen=[pick("working bank")<.5?-1:1];
  chosen.push(-chosen[0]!);
  for(const side of chosen){
    const min=side<0?left+.48:gate+vehicleHalf+.62;
    const max=side<0?Math.min(foot.left-.37,gate-vehicleHalf-.62):right-.48;
    const span=max-min;
    if(span<5.5)continue;
    const toward=side>0?-1:1, outer=side>0?max:min;
    const crew=outer+toward*(1.45+.17*pick("pedestrian setback"));
    // Reserve the foot entrance through to the off-lane crew point;
    // nothing may cross it or obstruct the independently retained 4.4 m vehicle opening.
    const walking=box(crew,(start+front+.115)/2,1.32,front+.115-start);
    const walkIn={...walking,front:front-.24};
    if(!hasFloor(walkIn)||!across(walking)||!enclosed(walking,terrain))continue;
    const areaX=outer+toward*(span*.68), end=front-.62;
    const depthCrew=Math.min(1.63,r*.44);
    const houseBay=box(areaX,end-depthCrew/2,2.95,depthCrew);
    const pileCentre=areaX+(build==="structure" ? toward*.34:-toward*.11);
    const room=box(pileCentre,start+(r-depthCrew)/2,3.82,r-depthCrew-.17);
    if(!hasFloor(houseBay)||!hasFloor(room)||hits(walking,houseBay)||hits(walking,room))continue;
    const centres=[houseBay,room];
    if(centres.some(i=>!across(i)))continue;
    const thin={classId:"public-paving",providerId:"base.public-paving",params:{width:w(walking),depth:d(walking),
      rise:.05}} satisfies Kind;
    const things:Piece[]=[spec("crew-walk",walking,thin,floor-.035)];
    things.push(spec("crew-roof",houseBay,{
      classId:"shelter",providerId:"streetscape.shelter",params:{bays:2,pitch:1.13,depth:Math.max(.9,depthCrew-.41),
        height:2.19,crown:.04,lean:.02,overhang:.11,frame:"metal",roof:"metal",back:true,left:false,
        right:false,mullions:1,canopyLights:0,leanRail:false,markers:0,glass:0xb8c6c1,metal:0x56615e},
    }));
    if(build==="structure"){
      for(const sign of [-1,1]){
        const cradle=box(cx(room),cz(room)+sign*.29,3.65,.48);
        things.push(spec(sign<0?"forms-stack":"bearing-stack",cradle,{
          classId:"pipe-section",providerId:"utilities.pipe-section",params:{length:3.0,radius:.15,
            front:"flange",rear:sign<0?"bell":"plain",frontBolts:4,rearBolts:4,keeper:true,pads:.48,
            bands:2,body:0x837e71,trim:0x59605b,rise:.08},
        },floor,Math.PI/2));
      }
    }else{
      things.push(spec("site-electrics",box(cx(room)-.93,cz(room),1.47,Math.min(d(room),.88)),{
        classId:"service-cabinet",providerId:"utilities.service-cabinet",
        params:{width:1.04,depth:.53,height:1.36,plinth:.11,bays:2,hood:.08,vents:1,slots:6,
          stripe:false,indicators:0,emission:0,body:0x717971,trim:0x5e6560},
      }));
      things.push(spec("finish-trolley",box(cx(room)+.83,cz(room),1.83,Math.min(d(room),1.94)),{
        classId:"wheelbarrow",providerId:"rural-stock.wheelbarrow",
        params:{width:.59,length:.83,reach:.48,frame:"wood",metal:0x796a4f},
      }));
    }
    if(things.slice(1).some(p=>!hasFloor(p.bounds)||hits(p.bounds,walking)))continue;
    const piles=things.slice(2);
    if(piles.some((b,j)=>piles.slice(0,j).some(a=>hits(a.bounds,b.bounds,.034))))continue;
    // Every course has the same stable owner origin. Submit native surveyed
    // runs instead of independent wing centres that leave the title on a
    // streamed boundary. Real shared corner posts are emitted only once.
    const posts=new Set<string>();
    const metal=pick("sheet colour")<.45?0x5e6b60:0x536785;
    const fence=(name:string,a:XZ,b:XZ)=>{
      const len=Math.hypot(a.x-b.x,a.z-b.z),bays=Math.ceil(len/3.31);
      if(!bays||len/bays<1)return false;
      const feet=Array.from({length:bays+1},(_,i)=>vertex(a.x+(b.x-a.x)*i/bays,a.z+(b.z-a.z)*i/bays));
      for(let i=0;i<bays;i+=5){
        const course=feet.slice(i,i+6),f=course[0]!,last=course.at(-1)!;
        const k=(p:readonly number[])=>p[0]!.toFixed(5)+"/"+p[2]!.toFixed(5);
        const omit=[...(posts.has(k(f))?[0]:[]),...(posts.has(k(last))?[course.length-1]:[])];
        posts.add(k(f));posts.add(k(last));
        const bounds={left:Math.min(f[0],last[0])-.16,right:Math.max(f[0],last[0])+.16,
          back:Math.min(f[2],last[2])-.16,front:Math.max(f[2],last[2])+.16};
        const ring=corners(here(cx(bounds),cz(bounds)),yaw,w(bounds),d(bounds)),proof=surface.bearing?.(ring);
        if(!proof||Math.max(Math.abs(proof.min-y),Math.abs(proof.max-y))>.002||
           input.protectedLand?.(ring)||input.landUseOverlap?.(ring,forbidden)||
           input.reservations.some(p=>p.id.startsWith("pin:")&&touches(p.bounds,boundsOf(ring)))||
           ring.some(q=>!friendly(input.contextAt(q))||surface.waterAt(q)!==undefined))return false;
        things.push({bounds,course:true,omit,slot:{id:id+constructionRoom+"hoard:"+name+":"+i,
          // Native geometry is in the full lease frame.
          at,width,depth,step:floor,streetside:"local",
          options:[{classId:"fence",providerId:"streetscape.fence",params:{
            survey:JSON.stringify(course),corner:0,rise:0,height:2.10,post:.15,postRound:false,bays:course.length-1,
            metal,postStock:"metal",picketStock:"metal",railStock:"metal",pickets:1,rails:1,
            fill:1,arch:0,pointed:0,plinth:0,capRise:0,variation:0,gate:false,opening:0,
            trimRings:false,medallions:0,damage:0,braces:false,
          }}]}});
      }
      return true;
    };
    const jaws=[{x:gate-vehicleHalf,x1:gate+vehicleHalf},{x:crew-crewHalf,x1:crew+crewHalf}]
      .sort((a,b)=>a.x-b.x);
    const head=[[left,jaws[0]!.x],[jaws[0]!.x1,jaws[1]!.x],[jaws[1]!.x1,right]];
    if(!fence("left",{x:left,z:front},{x:left,z:back})||
       !fence("rear",{x:left,z:back},{x:right,z:back})||
       !fence("right",{x:right,z:back},{x:right,z:front})||
       !head.every(([a,b],i)=>typeof a==="number"&&typeof b==="number"&&b>a&&
          fence("front-"+i,{x:a,z:front},{x:b,z:front})))continue;
    const registered=new Map<string,Asset>(old);
    for(const part of things){
      const slot=part.slot, kind=slot.options[0]!;
      const variants=await Promise.all(([0,1,2] as const).map(lod=>
        input.resolve({...resolve(slot,kind,input.contextAt(slot.at)),lod})));
      const exact=variants[input.lod];
      if(!exact||exact.issue||variants.some(q=>{
        if(q.issue||q.asset.providerId!==kind.providerId||q.asset.contact)return true;
        const area=measured(lot,slot,q.asset);
        return !area||!enclosed(area,part.bounds,.021)||
          Math.abs(q.asset.min.y)>.04||
          (part.course&&(!q.asset.meshes.every(m=>m.surfaces?.length)||(q.asset.anchor&&(q.asset.anchor.x||q.asset.anchor.y||q.asset.anchor.z))||q.asset.frontYaw));
      }))break;
      if(!part.omit?.length)registered.set(slot.id,exact.asset);
      else {
        const meshes=exact.asset.meshes.map(m=>withoutPosts(m,[...part.omit!])).filter(m=>m!==undefined);
        if(!meshes.length)break;
        registered.set(slot.id,{...exact.asset,meshes});
      }
    }
    if(registered.size===core.length+things.length)
      return {slots:[...core,...things.map(p=>p.slot)],stock:registered};
  }
  return;
}
