import type { GalleryMesh, GalleryStock } from "@scenurgy/asset-sdk";
import { parseLocalId, type Vec3 } from "@scenurgy/contracts";
import type { ResolveRequest } from "../contracts";
import { assetResult, rejection } from "../resolver/assets";

type Point = readonly [number, number];
type Polygon = readonly Point[];
type Hand = -1 | 1;
export const recessLayout = "ribbon-recess";

/**
 * The first edge is one wide, continuous join to the existing sidewalk.
 * Seat and turnover occupy the tapered rear. The shallow gravel shoulder is
 * separate from the structural top, so winter cannot change the walk height.
 */
function outline(width: number, depth: number, hand: Hand): { top: Polygon; toe: Polygon } {
  const x = width / 2, front = depth / 2, back = -front;
  const shoe: Polygon = [
    [-x + 0.66, front], [x - 0.66, front],
    [x - 0.84, front - 1.02], [x - 1.62, back + 0.92],
    [-x + 1.51, back + 0.69], [-x + 0.69, front - 1.33],
  ];
  const bank: Polygon = [
    [-x, front], [x, front], [x, front - 1.04], [x - 1.15, back + 0.04],
    [-x + 0.96, back], [-x, front - 1.37],
  ];
  const face = (p: Polygon): Polygon => p.map(([x, z]) => [x * hand, z]);
  return { top: face(shoe), toe: face(bank) };
}

function topAndShoulder(width: number, depth: number, rise: number, hand: Hand,
  snow: number): GalleryMesh[] {
  const { top, toe } = outline(width, depth, hand);
  const point = ([x, z]: Point, y: number): Vec3 => [x, y, z];
  const meshes: GalleryMesh[] = [];
  function surface(name: string, stock: GalleryStock, colour: Vec3, triangles: readonly Vec3[][]) {
    const positions: number[] = [], normals: number[] = [], indices: number[] = [];
    for (const tri of triangles) {
      const a = tri[0], b = tri[1], c = tri[2];
      if (!a || !b || !c) continue;
      const [ux, uy, uz] = [b[0]-a[0],b[1]-a[1],b[2]-a[2]];
      const [vx, vy, vz] = [c[0]-a[0],c[1]-a[1],c[2]-a[2]];
      const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;
      const len=Math.hypot(x,y,z);
      if (len < 1e-6) continue;
      // Match the native Y-up winding after reflecting the entire plan.
      const sign = y < 0 ? -1 : 1, end=positions.length/3;
      positions.push(...a,...(sign<0 ? c : b),...(sign<0 ? b : c));
      for (let i=0;i<3;i++) normals.push(sign*x/len,Math.abs(y)/len,sign*z/len);
      indices.push(end,end+1,end+2);
    }
    const id=parseLocalId(name,"/paving");
    meshes.push({part:id, material:name==="walk"?"paving":"garden-soil",
      stock,color:colour,roughness: name==="walk" ? 0.86 : 0.96,metallic:0,
      positions:new Float32Array(positions),normals:new Float32Array(normals),
      indices:new Uint16Array(indices),surfaces:[{part:id,slot:id,firstIndex:0,indexCount:indices.length}]});
  }
  const walk: Vec3[][] = [], shoulder: Vec3[][] = [];
  for (let i=0;i<top.length;i++) {
    const j=(i+1)%top.length,a=top[i],b=top[j],c=toe[i],d=toe[j];
    if (!a || !b || !c || !d) continue;
    const u=point(a,rise),v=point(b,rise);
    walk.push([[0,rise,0],u,v]);
    // No cold material across the flush walking mouth. The two short
    // shoulder fans alongside it reach exactly to existing grade, not to a
    // floating toe or a buried edge with alpha-faded hard ground.
    if (i===0) continue;
    shoulder.push([u,point(c,0),v],[v,point(c,0),point(d,0)]);
  }
  surface("walk","paving",[0.47,0.49,0.49],walk);
  // A local bank touch of winter mineral ground. Do not change paving
  // geometry or pigment when only the snow channel changes.
  const cover = Math.min(1, snow * 0.9);
  surface("shoulder","gravel",[0.32+0.42*cover,0.3+0.5*cover,0.27+0.55*cover],shoulder);
  return meshes;
}

/** Internal only. Other native paving never enters this checked route. */
export function ribbonRecess(r: ResolveRequest) {
  const p = r.params ?? {};
  const {width,depth,rise,side} = p;
  if (Object.keys(p).some((k) => !["layout","width","depth","rise","side"].includes(k)) ||
    r.context?.region !== "russia" || r.context.era === "medieval" || r.context.era === "scifi" ||
    r.strictEra === "medieval" || typeof width !== "number" || typeof depth !== "number" ||
    typeof rise !== "number" || !Number.isFinite(width + depth + rise) ||
    width < 5.8 || width > 8 || depth < 3.15 || depth > 4.5 || rise !== 0.23 ||
    (side !== -1 && side !== 1)) return rejection(r,"unsupported","Invalid local walk recess");
  return assetResult(r,"base.public-paving",{layout:recessLayout,width,depth,rise,side},
    topAndShoulder(width,depth,rise,side,r.context.snow ?? 0),0,{x:0,y:0,z:0});
}
