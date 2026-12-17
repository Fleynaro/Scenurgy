import type { Asset, Context, Instance, PageInput, Surface, Values } from "../contracts";
import { boundsOf, dice, owner } from "../core";
import { expand, touches } from "../core/spatial";
import type { Parcel } from "./frontage";
import { corners, offset, relative } from "./metric";
import type { Slot } from "./pockets";

export const privateLotFurnish = ":private-yard-use:";
type Point = readonly [number, number, number];
type Box = { left: number; right: number; back: number; front: number };
type Offer = { role: string; box: Box; classId: string; providerId: string; params: Values; turn?: number };
const passage = 1.30;
const half = passage / 2;
const prohibited = ["industrial", "service"] as const;
const permitted = (c: Context) => c.region === "russia" &&
  (c.era === undefined || c.era === "modern") &&
  (c.landUse === undefined || c.landUse === "mixed" || c.landUse === "residential") &&
  (c.urbanDetail ?? 1) >= .59 && (c.urbanRelief ?? 0) === 0;
const box = (x: number, z: number, width: number, depth: number): Box => ({
  left:x-width/2,right:x+width/2,back:z-depth/2,front:z+depth/2,
});
const width = (p:Box) => p.right-p.left;
const depth = (p:Box) => p.front-p.back;
const midX = (p:Box) => (p.right+p.left)/2;
const midZ = (p:Box) => (p.back+p.front)/2;
const clash = (a:Box,b:Box,margin=.075) => a.left<b.right+margin && a.right>b.left-margin &&
  a.back<b.front+margin && a.front>b.back-margin;

function footprint(lot: Parcel, instance: Instance): Box[] {
  const p=relative(lot.at,lot.yaw,instance.at), yaw=instance.yaw-lot.yaw;
  const result:Box[]=[];
  for(const m of instance.meshes){
    const a=m.positions;
    let left=Infinity,right=-Infinity,back=Infinity,front=-Infinity;
    // Assets have already been resolved and culled by their own provider;
    // use the actual part extents in the signed yard frame, not a car-sized
    // circle or a guessed repeated timber house width.
    for(let k=0;k<a.length;k+=3){
      if(instance.at.y+Number(a[k+1])>instance.at.y+2.65) continue;
      const q=offset(p,yaw,Number(a[k]),Number(a[k+2]));
      left=Math.min(left,q.x);right=Math.max(right,q.x);back=Math.min(back,q.z);front=Math.max(front,q.z);
    }
    if(Number.isFinite(left+right+back+front))result.push({left,right,back,front});
  }
  return result;
}

function stockFits(asset:Asset,o:Offer,paving:boolean,rise:number) {
  if(asset.providerId!==o.providerId||!asset.meshes.some(m=>m.indices.length>0))return false;
  const a=asset.anchor;
  if(Math.abs(a?.x??0)>.005||Math.abs(a?.z??0)>.005||Math.abs(a?.y??0)>.005)return false;
  const yaw=(o.turn??0)-(asset.frontYaw??0);
  for(const x of [asset.min.x,asset.max.x]) for(const z of [asset.min.z,asset.max.z]){
    const q=offset({x:0,z:0},yaw,x,z);
    if(Math.abs(q.x)>width(o.box)/2+.008||Math.abs(q.z)>depth(o.box)/2+.008)return false;
  }
  return paving ? Math.abs(asset.max.y-rise)<.009 : asset.min.y>-.105&&asset.min.y<.07;
}

/** Fill only a genuinely enclosed, inhabited timber plot. The original
 * gate, bearing, front fences, doorway and any authored pins survive.
 * Each installed branch has a purpose, a complete landing and usable
 * room to stand; empty ground is not itself permission to place a prop. */
export async function furnishPrivateLot(
  lot:Parcel, fence: readonly Point[], home:Instance, gate:Instance,
  slots:readonly Slot[], input:PageInput, surface:Surface, old:readonly Instance[],
): Promise<Instance[]> {
  if(!permitted(lot.context)||lot.bench||lot.terraceCourt||lot.width<12.8||lot.depth<15||
      home.providerId!=="russia.izba"||gate.id!==lot.id+":gate-path"||fence.length<4||input.signal?.aborted) return [];
  const {start,end,rise:lip,width:gateWidth}=gate.params??{};
  if(typeof start!=="number"||typeof end!=="number"||typeof lip!=="number"||typeof gateWidth!=="number"||
      end-start<4.5||gateWidth<1.1) return [];
  const house=footprint(lot,home);
  if(!house.length) return [];
  const minX=Math.min(...fence.map(p=>p[0]))+.43, maxX=Math.max(...fence.map(p=>p[0]))-.43;
  const minZ=Math.min(...fence.map(p=>p[2]))+.44, maxZ=Math.max(...fence.map(p=>p[2]))-.26;
  const gateAt=relative(lot.at,lot.yaw,gate.at);
  const grade=gate.at.y, passageTop=(z:number)=>.03+(lip-.03)*(z-gateAt.z-start)/(end-start);
  const occupied=[...house, ...slots.filter(p=>p.id!==lot.id&&
    p.options[0]?.classId!=="fence"&&p.options[0]?.classId!=="public-paving").map(s=>{
      const a=relative(lot.at,lot.yaw,s.at);
      return box(a.x,a.z,s.width+.18,s.depth+.18);
    }),...old.filter(i=>["tree","shrub","garage","planter","bench","park-table"].includes(i.classId))
      .flatMap(i=>footprint(lot,i))];
  const map=(x:number,z:number)=>offset(lot.at,lot.yaw,x,z);
  const draw=(tag:string)=>dice(input.map.seed,lot.id+privateLotFurnish+tag);
  const page=owner(lot.at);
  function admit(p:Box){
    if(p.left<minX||p.right>maxX||p.back<minZ||p.front>maxZ||
        Math.min(width(p),depth(p))<.62||occupied.some(q=>clash(p,q)))return false;
    const centre=map(midX(p),midZ(p)), ring=corners(centre,lot.yaw,width(p),depth(p));
    if(ring.some(a=>{const b=owner(a);return a.x<input.bounds.min.x||a.x>=input.bounds.max.x||
      a.z<input.bounds.min.z||a.z>=input.bounds.max.z||page.x!==b.x||page.z!==b.z;})||
      input.protectedLand?.(ring)||input.landUseOverlap?.(ring,prohibited))return false;
    const bearing=surface.bearing?.(ring);
    if(!bearing||Math.max(Math.abs(bearing.min-grade),Math.abs(bearing.max-grade))>.004)return false;
    return [centre,...ring].every(a=>permitted(input.contextAt(a))&&surface.waterAt(a)===undefined&&surface.wetDistance(a)>1.4);
  }

  const preferred=draw("working-bank")<.5?-1:1;
  const winter=(lot.context.snow??0)>=.48;
  const garden=(lot.context.cultivation??.56)>.32&&(lot.context.warmth??.45)>.33;
  const variant=!winter&&garden&&draw("productive")>.27?"crop":"work";
  const output:Instance[]=[];
  for(const side of [preferred,-preferred]){
    const use=side===preferred?variant:"rest";
    const sideRoom=side===1?maxX-gateAt.x:gateAt.x-minX;
    if(sideRoom<3.4) continue;
    const gateEdge=gateAt.x+side*gateWidth/2;
    let installed=false;
    // Two whole banks, never point scatter. Try the broad stock package
    // first on a genuinely wider lawn, then a smaller side station.
    for(const broad of [true,false]){
      if(broad&&sideRoom<5.65)continue;
      const pw=broad?2.83:2.22,pd=broad?3.5:2.62;
      for(const setback of [.05,.43,.82]){
        const z=Math.min(maxZ-half-.04,gateAt.z+end-.85)-setback;
        if(z-half<gateAt.z+start+.18) continue;
        const top=passageTop(z);
        if(top<.05||top>.25||Math.abs(passageTop(z-half)-top)>.018 || Math.abs(passageTop(z+half)-top)>.018)continue;
        const x=gateAt.x+side*(sideRoom-pw/2-.13);
        const spur=box((gateEdge+x+side*half)/2,z,Math.abs(x+side*half-gateEdge),passage);
        if(width(spur)<1||!admit(spur))continue;
        for(const stemLength of [1.18,2.05,3.2]){
          const front=z-half, stem=box(x,front-stemLength/2,passage,stemLength);
          const landing=box(x,front-stemLength-pd/2,pw,pd);
          if(!admit(stem)||!admit(landing))continue;
          const approach=landing.front;
          const rear=landing.back;
          const offers:Offer[]=[];
          const paving=(role:string,area:Box)=>({role,box:area,classId:"public-paving",
            providerId:"base.public-paving",params:{width:width(area),depth:depth(area),rise:top}});
          offers.push(paving("spur",spur),paving("stem",stem),paving("landing",landing));
          const weather=draw("wear")*.27+.22+(winter?.11:0);
          if(use==="rest"){
            offers.push({role:"seat",box:box(x+side*(pw/2-.58),rear+(broad?1.24:.89),1.09,broad?2.34:1.62),
              classId:"bench",providerId:"streetscape.waiting-seats",turn:-side*Math.PI/2,
              params:{places:broad?3:2,shell:"wood",gap:0,armEnds:true}});
            offers.push({role:"vessel",box:box(x-side*(pw/2-.52),rear+.49,.94,.94),
              classId:"planter",providerId:"streetscape.planter",
              params:{width:.61,depth:.62,height:winter?.31:.38}});
          }else if(use==="crop"&&broad&&draw("glass")>.44){
            // +Z is the real stock entrance. Its approach is a separate
            // 1.35 m deep rectangle on the same landing, not under glazing.
            const glass=box(x,rear+1.0,2.52,1.95);
            if(approach-glass.front<1.35)continue;
            offers.push({role:"greenhouse",box:glass,classId:"greenhouse",providerId:"rural-stock.greenhouse",
              params:{width:2.17,bays:2,pitch:.68,opening:.78,crest:0,eaves:1.89,rise:.4}});
          }else if(use==="crop"){
            offers.push({role:"trellis",box:box(x,rear+.37,Math.min(pw-.17,1.76),.7),
              classId:"trellis",providerId:"rural-stock.trellis",
              params:{width:1.45,height:1.49,depth:.41}});
            offers.push({role:"lower-bed",box:box(x,rear+1.12,Math.min(pw-.24,1.84),.58),
              classId:"planter",providerId:"streetscape.planter",
              params:{width:1.54,depth:.46,height:.24}});
          }else{
            offers.push({role:"barrow",box:box(x+side*(pw/2-.56),rear+1.00,.99,1.84),
              classId:"wheelbarrow",providerId:"rural-stock.wheelbarrow",turn:side*Math.PI/2,
              params:{width:.59,length:.83,reach:.48,frame:"wood",metal: weather>.43?0x606052:0x777254}});
            offers.push({role:"store-pot",box:box(x-side*(pw/2-.53),rear+.50,.95,.96),
              classId:"planter",providerId:"streetscape.planter",
              params:{width:.63,depth:.64,height:.32}});
          }
          const pots=offers.slice(3);
          if(pots.some((o,i)=>o.box.left<landing.left||o.box.right>landing.right||
              o.box.back<landing.back||o.box.front>landing.front-.59||
              pots.slice(0,i).some(p=>clash(p.box,o.box,.035))))continue;
          const actors:Instance[]=[];
          const scope=lot.id+privateLotFurnish+use+":";
          for(const offer of offers){
            const centre=map(midX(offer.box),midZ(offer.box)), id=scope+offer.role;
            const result=await input.resolve({id,classId:offer.classId,providerId:offer.providerId,
              params:offer.params,context:input.contextAt(centre),lod:input.lod,seed:input.map.seed,
              ...(input.signal&&{signal:input.signal})});
            const ground=offer.classId==="public-paving";
            if(result.issue||!stockFits(result.asset,offer,ground,top))break;
            const a=result.asset;
            actors.push({id,source:lot.source,classId:offer.classId,providerId:a.providerId,
              at:{...centre,y:grade+(ground?0:top)},yaw:lot.yaw+(offer.turn??0)-(a.frontYaw??0),
              context:input.contextAt(centre),params:a.params,meshes:a.meshes});
          }
          if(actors.length!==offers.length)continue;
          occupied.push(spur,stem,landing);
          for(const [k, a] of actors.entries()){
            const o=offers[k]!;
            if(!input.crop||touches(input.crop,expand(boundsOf(corners(a.at,lot.yaw,width(o.box),depth(o.box))),.01)))
              output.push(a);
          }
          installed=true;break;
        }
        if(installed)break;
      }
      if(installed)break;
    }
  }
  return output;
}
