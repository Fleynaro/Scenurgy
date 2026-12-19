import type { GalleryMesh } from "@scenurgy/asset-sdk";

// Models uses unlit authored sRGB texels as the albedo factor, not light
// baked into the asset. Only the small game projection collapses these
// maps into one linear colour per shared vertex. No second texture or
// extra material / draw is retained by the passenger or playable avatar.
const linear=Float32Array.from({length:256},(_,i)=>Math.pow(i/255,2.2));
const wrap=(x:number)=>x-Math.floor(x);

/** @param mesh - Opaque actor draw, before merging.
 * @returns Vertex writer. Only source wardrobe maps are projected;
 * ordinary character pigment keeps the previous linear multiplication. */
export function pigment(mesh:GalleryMesh){
 const rgb=mesh.color.map(c=>Math.pow(c,2.2));
 const map=mesh.part.startsWith("wardrobe.ara-") ? mesh.surfaceMap : undefined;
 if(map?.alpha)throw Error("Opaque apparel projection cannot consume a cutout");
 return function paint(i:number,colors:Float32Array,to:number){
   let a=0,b=0,c=0,d=0,fx=0,fy=0;
   if(map){
     const {width:w,height:h,uv}=map;
     // Babylon wraps U and clamps V unless requested to tile.
     // Offset to texel centres for a seam-safe bilinear sample.
     const u=uv[i*2],v=uv[i*2+1];
     if(u===undefined||v===undefined)throw Error("Unmapped garment vertex");
     const x=wrap(u)*w-0.5,y=(map.repeatV?wrap(v):Math.min(1,Math.max(0,v)))*h-0.5;
     const ix=Math.floor(x),iy=Math.floor(y);
     fx=x-ix;fy=y-iy;
     const x0=(ix+w)%w,x1=(ix+1)%w;
     const y0=map.repeatV?(iy+h)%h:Math.max(0,iy);
     const y1=map.repeatV?(iy+1)%h:Math.min(h-1,iy+1);
     a=4*(y0*w+x0);b=4*(y0*w+x1);c=4*(y1*w+x0);d=4*(y1*w+x1);
   }
   for(let k=0;k<3;k++){
      let factor=(rgb[k]??1)*(mesh.colors?.[4*i+k]??1);
      if(map){
        const t=map.rgba;
        const top=(linear[t[a+k]??255]??1)*(1-fx)+(linear[t[b+k]??255]??1)*fx;
        const bottom=(linear[t[c+k]??255]??1)*(1-fx)+(linear[t[d+k]??255]??1)*fx;
        factor*=top*(1-fy)+bottom*fy;
      }
      colors[to+k]=factor;
   }
   colors[to+3]=1;
 };
}
