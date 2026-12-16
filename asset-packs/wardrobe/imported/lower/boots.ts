import { wearableColor, type GalleryMesh, type WearableFitContext } from "@scenurgy/asset-sdk";
import type { Proxy } from "../fit";
import { shaftFit } from "../shaft";
import { provider } from "./provider";
import bootsSource from "./generated/shoes03";
import { shoeSockRanges } from "./generated/lower-roles";

/**
 * @param mesh - Original fitted shoes03, still using one set of vertices.
 * @param source - Compact signed shoe record; original quad order is retained
 * when the common fitter emits the two raster triangles per quad.
 * @param ctx - Actual worn trousers and local ankle/shin anchors in metres.
 *
 * The original left/right sock islands have different face ranges from
 * shoes01. They are detached source topology, not a material guess.
 * Partition draws without copying stock geometry. If the trousers
 * overlap, inset only the independent sock corners.
 */
function socks(mesh: GalleryMesh, source: Proxy, ctx: WearableFitContext): readonly GalleryMesh[] {
  const indices = mesh.indices;
  if (indices.length !== source.sourceFaces.length * 6)
    throw Error("Boot stock lost source face order");
  const sock: number[] = [], boot: number[] = [];
  for (const [i,id] of source.sourceFaces.entries()){
    const woven = shoeSockRanges.some(([lo, hi])=>id>=lo && id<hi);
    const target = woven ? sock : boot;
    for(let j=0;j<6;j++){
      const index = indices[6*i+j];
      if(index === undefined)throw Error("Incomplete original shoe quad");
      target.push(index);
    }
  }
  if (sock.length !== 252*6 || boot.length !== 1812*6)
    throw Error("Unexpected authored shoes03 sock/upper split");
  const sockIDs = new Set(sock);
  if (boot.some(id=>sockIDs.has(id)))
    throw Error("Source sock shares a corner with the boot upper");
  const trousers=ctx.worn?.("body:legs") ?? [];
  // A waist/legs slot is not proof that a trouser actually covers this
  // shaft. Shorts and bare feet retain the exact original positions view.
  let positions=mesh.positions;
  if(trousers.length){
    for(const side of ["left","right"] as const){
      const ankle=ctx.body.anchors[side+"Foot"]?.at;
      const knee=ctx.body.anchors[side+"Shin"]?.at;
      if(!ankle||!knee)throw Error("Missing anatomical sock support");
      const sidePoints=[...sockIDs].filter(id=>((positions[id*3]??0)>=0)===(side==="left"));
      const original=sidePoints.map(id=>[mesh.positions[id*3]??NaN,mesh.positions[id*3+1]??NaN,
        mesh.positions[id*3+2]??NaN] as const);
      const fitted=shaftFit(trousers,ankle,knee,original,.009*(ctx.body.target.stature/1.74));
      for(const [i,id] of sidePoints.entries()){
        const dest=fitted[i];
        if(!dest||!dest.every(Number.isFinite))throw Error("Invalid original sock fit");
        const origin=original[i];
        if (!origin || dest.every((v,axis)=>Math.fround(v)===origin[axis])) continue;
        if (positions===mesh.positions) positions=mesh.positions.slice();
        positions.set(dest,3*id);
      }
    }
  }
  const {surfaceMap:_,...cloth}=mesh;
  const index=(xs:number[])=>indices instanceof Uint16Array?Uint16Array.from(xs):Uint32Array.from(xs);
  return [
    {...mesh,part:"garment.surface",positions,indices:index(boot)},
    {...cloth,part:"sock.surface",material:"ara.sock",roughness:.88,color:wearableColor(0x332f2c),positions,indices:index(sock)},
  ];
}

/** The true original lug stock, distinct from the ankle starter boot. */
export const newBootProvider=provider(bootsSource,"boots","Ara · lug-sole lace-up boots",0x37312c,socks,
  id=>!shoeSockRanges.some(([lo,hi])=>id>=lo&&id<hi));
