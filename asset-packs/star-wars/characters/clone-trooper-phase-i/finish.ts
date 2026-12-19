import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Paint } from "./forms";

/** Coating and the material underneath it are independent of scene lights. */
export const stock:Record<Paint,{substance:string; rgb:number; rough:number; metal:number}>={
  shell:{substance:"composite",rgb:0xe1e0d9,rough:.52,metal:.03},
  green:{substance:"composite",rgb:0x516e59,rough:.61,metal:.025},
  seal:{substance:"rubber",rgb:0x232527,rough:.72,metal:0},
  lens:{substance:"lens",rgb:0x14232a,rough:.21,metal:.17},
  iron:{substance:"alloy",rgb:0x595951,rough:.52,metal:.32},
  claret:{substance:"enamel",rgb:0x753a37,rough:.62,metal:0},
  fabric:{substance:"textile",rgb:0x272a29,rough:.94,metal:0},
  sole:{substance:"rubber",rgb:0x363937,rough:.87,metal:0},
};
export const unpack=(rgb:number):readonly [number,number,number]=>[(rgb>>16&255)/255,(rgb>>8&255)/255,(rgb&255)/255];
const hash=(x:number,y:number,n:number)=>{
  let h=Math.imul(x+17,0x33b07145)^Math.imul(y+71,0x6bb73e13)^Math.imul(n+29,0x41642b13);
  h=Math.imul(h^(h>>>16),0x27d4eb2d);return ((h^(h>>>15))>>>0)/4294967296;
};
/** Generate repeatable neutral pigment variation on the worker. A seamless
 * tile has tool marks, chipped pigment or textile ribs but no baked point light,
 * cast shadow, face curvature or source pixels. @param role Finish namespace.
 * @param n Power-of-two map length. @param wear Fraction of field abrasion. */
export function pigment(role:Paint,n:number,wear:number,seed:number){
  const out=new Uint8Array(n*n*4),fabric=role==="fabric",rubber=role==="sole"||role==="seal";
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const u=x/n,v=y/n,f=hash(x,y,seed),slow=(Math.sin(2*Math.PI*(u*3+v*2))*.5+Math.cos(2*Math.PI*(u*2-v*3))*.5+1)*.5;
    const wearPatch=hash(Math.floor(u*32),Math.floor(v*32),seed)>.70&&slow>.42;
    const scratch=Math.abs(Math.sin(Math.PI*(u*13+v*17)))<.062&&hash(Math.floor(v*14),Math.floor(u*9),seed+4)>.58;
    const shade=fabric?.83+.09*(Math.cos(2*Math.PI*v*29)*.5+.5)+.07*f :
      rubber?.91+.06*f:1-wear*(.04*f+.17*slow*(wearPatch?1:.24)+.32*(scratch?1:0)+.38*(wearPatch&&f>.83?1:0));
    const i=4*(y*n+x),val=Math.round(255*Math.max(.28,Math.min(1,shade)));
    out[i]=val;out[i+1]=val;out[i+2]=val;out[i+3]=255;
  }
  return out;
}
/** Bind-space UVs cannot swim during locomotion. Use a fixed oblique chart on
 * each batched finish, not a source layout or a colour divided by fake shading. */
export function wearMap(role:Paint,positions:Float32Array,n:number,wear:number,seed:number,scale:number):GalleryMesh["surfaceMap"]{
  if(role==="lens"||role==="claret"||n===0)return undefined;
  const uv=new Float32Array(positions.length/3*2);
  for(let i=0;i<positions.length/3;i++){
    const x=positions[i*3]!/scale,y=positions[i*3+1]!/scale,z=positions[i*3+2]!/scale;
    uv[i*2]=(x*.89+z*.51)*5.10;uv[i*2+1]=(y+.26*z-.13*x)*5.10;
  }
  return {width:n,height:n,rgba:pigment(role,n,wear,seed),uv,repeatV:true};
}
