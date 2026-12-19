import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import type { ResolveRequest } from "../contracts";
import { assetResult, rejection } from "../resolver/assets";

/** A level pedestrian table with a central repaired strip in the same
 * plane. The road builder owns the ramp, until this outer edge only. This
 * replaces the beveled apron course; there is no second surface below it. */
export function fuelTable(r: ResolveRequest) {
  const { width, depth, rise, aisle } = r.params ?? {};
  if (r.context?.region !== "russia" || r.context.era === "medieval" || r.strictEra === "medieval" ||
      typeof width !== "number" || !Number.isFinite(width) || width < 19 || width > 60 ||
      depth !== 2.3 || rise !== 0.23 || (aisle !== -3 && aisle !== 0 && aisle !== 3) ||
      Object.keys(r.params ?? {}).some(k => !["width", "depth", "rise", "aisle", "layout"].includes(k)))
    return rejection(r, "conflict", "Fuel crossing needs a measured apron and compatible aisle");
  const wall = width / 2, start = -depth / 2, end = depth / 2, bottom = -0.03;
  const bays = [-wall, aisle - 1.9, aisle + 1.9, wall];
  const surfaces: GalleryMesh[] = [];
  for (let j = 0; j < 3; j++) {
    const left = Number(bays[j]), right = Number(bays[j + 1]);
    const p: number[] = [], n: number[] = [], idx: number[] = [];
    function quad(points: readonly (readonly [number, number, number])[], nx: number, ny: number, nz: number) {
      const s = p.length / 3;
      for (const v of points) { p.push(...v); n.push(nx, ny, nz); }
      idx.push(s, s + 1, s + 2, s, s + 2, s + 3);
    }
    quad([[left,rise,start],[left,rise,end],[right,rise,end],[right,rise,start]],0,1,0);
    quad([[left,bottom,start],[right,bottom,start],[right,bottom,end],[left,bottom,end]],0,-1,0);
    quad([[left,rise,start],[right,rise,start],[right,bottom,start],[left,bottom,start]],0,0,-1);
    quad([[left,rise,end],[left,bottom,end],[right,bottom,end],[right,rise,end]],0,0,1);
    if (j === 0)
      quad([[left,rise,start],[left,bottom,start],[left,bottom,end],[left,rise,end]],-1,0,0);
    else if (j === 2)
      quad([[right,rise,start],[right,rise,end],[right,bottom,end],[right,bottom,start]],1,0,0);
    const part = parseLocalId(j === 1 ? "crossing" : j === 0 ? "west-walk" : "east-walk", "/paving");
    surfaces.push({
      part, material: "service-table", stock: "paving",
      color: j === 1 ? [0.505,0.513,0.513] : [0.59,0.605,0.606],
      roughness: 0.9, metallic: 0,
      positions: new Float32Array(p), normals: new Float32Array(n), indices: new Uint16Array(idx),
      surfaces: [{ part, slot: part, firstIndex: 0, indexCount: idx.length }],
    });
  }
  return assetResult(r, "base.public-paving", { layout: "fuel-crossing", width, depth, rise, aisle },
    surfaces, 0, { x: 0, y: 0, z: 0 });
}
