import { wearableColor, type GalleryMesh, type WearableFitContext } from "@scenurgy/asset-sdk";
import type { Proxy } from "../fit";
import { provider } from "./provider";
import { shaftFit } from "../shaft";
import authored from "./generated/shoes02";
import { shoe02SockRanges } from "./generated/shoes02-roles";

/** Original authored panel split. It keeps one indexed skin/position
 * backing, UVs and exact hard-shell coordinates, no alternative boot mesh.
 * Only a sock vertex actually covered by composed pants can move. */
function detachedSock(mesh:GalleryMesh,source:Proxy,ctx:WearableFitContext):readonly GalleryMesh[]{
  if(mesh.indices.length!==source.sourceFaces.length*6||!mesh.skin)
    throw Error("Lost authored panel boundary or skin");
  const boots:number[]=[],socks:number[]=[];
  for(const [row,orig] of source.sourceFaces.entries()){
    const woven=shoe02SockRanges.some(([lo,hi])=>lo<=orig&&orig<hi);
    const to=woven?socks:boots;
    for(const i of mesh.indices.subarray(row*6,row*6+6))to.push(i);
  }
  if(boots.length!==2560*3||socks.length!==504*3)throw Error("Unexpected exact shoe/sock split");
  const unique=new Set(socks);
  if(boots.some(i=>unique.has(i)))throw Error("Source sock not a separate shell");
  const worn=ctx.worn?.("body:legs")??[];
  let positions=mesh.positions;
  if(worn.length)for(const side of ["left","right"] as const){
    const ankle=ctx.body.anchors[side+"Foot"]?.at,knee=ctx.body.anchors[side+"Shin"]?.at;
    if(!ankle||!knee)throw Error("Missing cuff measurement landmarks");
    const ids=[...unique].filter(i=>((mesh.positions[i*3]??0)>=0)===(side==="left"));
    const inputs=ids.map(i=>[mesh.positions[i*3]??NaN,mesh.positions[i*3+1]??NaN,mesh.positions[i*3+2]??NaN] as const);
    const updated=shaftFit(worn,ankle,knee,inputs,.009*(ctx.body.target.stature/1.74));
    for(const [k,v] of ids.entries()){
      const x=updated[k],old=inputs[k];
      if(!x||!old||!x.every(Number.isFinite))throw Error("Invalid native sock fit");
      if(x.every((n,j)=>Math.fround(n)===old[j]))continue;
      if(positions===mesh.positions)positions=mesh.positions.slice();
      positions.set(x,v*3);
    }
  }
  const split=(xs:number[])=>mesh.indices instanceof Uint16Array?Uint16Array.from(xs):Uint32Array.from(xs);
  const {surfaceMap:unused,...base}=mesh;
  return [
    {...mesh,positions,indices:split(boots),part:"garment.surface"},
    {...base,positions,indices:split(socks),part:"sock.surface",material:"ara.sock",roughness:.88,color:wearableColor(0x332f2c)},
  ];
}
const shoe=provider(authored,"boots","Ara · Low-profile wide-sole shoes",0x353336,detachedSock,
  id=>!shoe02SockRanges.some(([lo,hi])=>lo<=id&&id<hi));
/** Existing workwear has not been qualified with this sole. Its actual
 * draw and previous shoe pairing remain untouched. The signed hard
 * source envelope is exposed only to opt-in new tailoring. */
export const wideSoleShoeProvider={
  ...shoe,rigidSupportForTag:"tailoring-foot-support",
};
