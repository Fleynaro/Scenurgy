import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { PlanPoint } from "./coords";
import type { StreetFeature,StreetLod } from "./street-surface";
/** Sparse microdetail (not surveyed individual blades) lies exclusively inside an
 * observed vegetation polygon. Randomness is fixed in world coordinates, not tile order. */
function contains(rings:readonly (readonly PlanPoint[])[],x:number,z:number):boolean{
 let inside=false;
 for(const ring of rings){let a=ring.at(-1);for(const b of ring){if(a&&((a[1]>z)!==(b[1]>z))&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])inside=!inside;a=b}}
 return inside;
}
function jitter(x:number,z:number,k:number):number{
 let h=Math.imul(x^0x9e3779b9,0x85ebca6b)^Math.imul(z^k,0xc2b2ae35);h=Math.imul(h^(h>>>16),0x7feb352d);return ((h^(h>>>15))>>>0)/4294967296;
}
/** @param f A mapped green patch. @param lod Far retains only the actual polygon footprint.
 * @returns One narrowly owned draw. Pigment is not baked shade; the renderer supplies light. */
export function vergeBlades(f:StreetFeature,lod:StreetLod):GalleryMesh|undefined{
 if(lod==="far")return;
 const pts=f.paths.flat(),xs=pts.map(p=>p[0]),zs=pts.map(p=>p[1]),step=lod==="near"?.44:.95;
 const p:number[]=[],n:number[]=[],ix:number[]=[],cols:number[]=[];
 for(let i=Math.floor(Math.min(...xs)/step);i<=Math.ceil(Math.max(...xs)/step);i++)
  for(let j=Math.floor(Math.min(...zs)/step);j<=Math.ceil(Math.max(...zs)/step);j++){
   const x=(i+.13+.73*jitter(i,j,5))*step,z=(j+.13+.73*jitter(i,j,17))*step;
   const patch=(Math.sin(x*.71+z*.37)+Math.cos(z*.9-x*.31))*.25+.62;
   if(jitter(i,j,11)>patch||!contains(f.paths,x,z))continue;
   const a=jitter(i,j,23)*6.283,h=.055+jitter(i,j,31)*.093+patch*.026,stem=.014+(1-patch)*.005;
   for(let leaf=0;leaf<(lod==="near"?3:2);leaf++){const theta=a+leaf*2.15,dx=Math.cos(theta),dz=Math.sin(theta);
    const off=p.length/3,w=lod==="near"?.016:.024,lean=.028+jitter(i,j,leaf+41)*.034;
    p.push(x-dx*w,stem,z-dz*w,x+dx*w,stem,z+dz*w,x+dz*lean,stem+h,z-dx*lean);
    for(let v=0;v<3;v++)n.push(dz*.26,.965,-dx*.26);
    const q=.72+jitter(i,j,leaf+62)*.23;for(let v=0;v<3;v++)cols.push(q,.95*q,.80*q,1);ix.push(off,off+1,off+2);
   }
  }
 if(!ix.length)return;
 return {part:"perm/kondratovo/"+f.key+"/grass",material:"living-grass",color:[.36,.448,.188],roughness:.99,metallic:0,
  positions:new Float32Array(p),normals:new Float32Array(n),colors:new Float32Array(cols),indices:p.length/3>65535?new Uint32Array(ix):new Uint16Array(ix)};
}
