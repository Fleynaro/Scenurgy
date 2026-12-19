import { parseLocalId } from "@scenurgy/contracts";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { ResolveRequest } from "../contracts";
import { assetResult, rejection } from "../resolver/assets";

export const rearCourtLayout = "masonry-rear-parking";
export const rearCourtRise = .23;
export const rearCourtHalfDrive = 2.8;
/** Bounds from the centre of the existing reversing head. Keep the whole
 * 1.90 m household crosswalk on its own level, uncut. */
export const rearCourtBand = { low: 1.06, high: 4.65, axis: 3.14 } as const;
export const rearCourtWidths = [10.7, 10.25, 9.8] as const;
export const rearCourtLength = rearCourtBand.high - rearCourtBand.low;
const bandCentre = (rearCourtBand.low + rearCourtBand.high) / 2;
const bayLength = 5.12, bayWidth = 2.68, edge = .27;
export function rearCourtEnd(width: number) {
  return rearCourtHalfDrive + width - edge;
}

/** One open-ended motor branch and the marked space of a single compact car.
 * Nothing is buried in a walk or widened on the street. The former lawn
 * stays visible past the resulting slab, and the spare approach can still
 * be reversed out of without passing through the existing pedestrian route. */
export function rearCourtPaving(r:ResolveRequest) {
  const {layout,width,side}=r.params??{};
  if(layout!==rearCourtLayout || r.strictEra==="medieval" || r.context?.region!=="russia" ||
    (r.context.era!==undefined && r.context.era!=="modern") ||
    typeof width!=="number" || !rearCourtWidths.some(w=>w===width) ||
    (side!==-1 && side!==1) || Object.keys(r.params??{}).some(k=>!["layout","width","side"].includes(k)))
    return rejection(r,"conflict","Rear parking requires an installed, signed masonry court.");
  const flip=side;
  const wet=r.context?.wetness??0,snow=r.context?.snow??0;
  const grey=.455-.105*wet+.085*snow, asphalt=[grey,grey-.012,grey-.027] as const;
  const verge=[grey*.83,grey*.80,grey*.72] as const;
  const paint=[.75,.725,.641] as const;
  const w=width/2, z=rearCourtLength/2, y=rearCourtRise;
  type P=readonly[number,number,number];
  const meshes:GalleryMesh[]=[];
  function draw(name:string, material:string, color:readonly[number,number,number],
    quads:readonly (readonly[P,P,P,P])[], horizontal:boolean) {
    const part=parseLocalId(name,"/paving");
    const coords:number[]=[], indices:number[]=[], uv:number[]=[];
    for(const points of quads) {
      const first=coords.length/3;
      for(const [x,v,zz] of points){coords.push(-flip*x,v,zz);uv.push(x/2.5, (horizontal?zz:v)/2.5);}
      // The top vertices follow +X in the signed yard frame. Mirror
      // winding along with the receiving hand, never the material UV scale.
      if(flip===-1)indices.push(first,first+1,first+2,first,first+2,first+3);
      else indices.push(first,first+2,first+1,first,first+3,first+2);
    }
    meshes.push({part,material,color,positions:new Float32Array(coords),indices:new Uint32Array(indices),
      ...(horizontal&&{normals:new Float32Array(coords.length).map((_,i)=>i%3===1?1:0)}),
      metallic:0,roughness:.92,stock:"asphalt",
      surfaces:[{part,slot:part,firstIndex:0,indexCount:indices.length}]});
  }
  const quad=(x0:number,x1:number,z0:number,z1:number,height:number):readonly[P,P,P,P]=>
    [[x0,height,z0],[x0,height,z1],[x1,height,z1],[x1,height,z0]];
  draw("court-deck","service-bay",asphalt,[quad(-w,w,-z,z,y)],true);
  // There is no wall at the existing kerb mouth. The other three sides
  // are buried up to their actual road bed, not a second driving surface.
  draw("court-edges","court-asphalt-edge",verge,[
    [[-w,-.032,-z],[-w,y,-z],[w,y,-z],[w,-.032,-z]],
    [[w,-.032,z],[w,y,z],[-w,y,z],[-w,-.032,z]],
    [[w,-.032,-z],[w,y,-z],[w,y,z],[w,-.032,z]],
  ],false);
  if(r.lod!==2){
    const zz=rearCourtBand.axis-bandCentre,x1=w-edge,x0=x1-bayLength;
    const marks:(readonly[P,P,P,P])[]=[];
    // Distressed warm paint. Broken dash spacing avoids a bold toy outline
    // while leaving the mouth towards the real motor apron unobstructed.
    for(const side of [-1,1]) {
      const rail=zz+side*bayWidth/2;
      for(const [a,b] of [[.08,1.35],[1.49,2.77],[2.91,3.83],[3.95,5.04]])
        marks.push(quad(x0+a!,x0+b!,rail-.029,rail+.029,y+.002));
    }
    marks.push(quad(x1-.035,x1+.017,zz-bayWidth/2,zz+bayWidth/2,y+.002));
    draw("court-stall-lines","service-bay",paint,marks,true);
  }
  return assetResult(r,"base.public-paving",{layout,width,side},meshes,0,{x:0,y:0,z:0});
}
