import type {GalleryMesh} from "@scenurgy/asset-sdk";
import type {LOD} from "../../../../../construction/observed-model";
const size=128;
let atlas:Uint8Array|undefined;
/** Tile a small, depth-writing procedural leaf & twig coverage map on the crown
 * envelopes. Previously their opaque outline read as a row of stone lumps near
 * the lens. Pigment and cutout are authored here; no panorama pixels or baked light. */
export function playgroundLeafInk():Uint8Array{
 // One atlas per delivery. The Gallery worker transfers the backing store;
 // rebuilding another LOD in the same worker must not reuse detached pixels.
 if(atlas?.byteLength===size*size*4)return atlas;
 const px=new Uint8Array(size*size*4);for(let i=0;i<px.length;i+=4){px[i]=194;px[i+1]=205;px[i+2]=168;}
 let state=0x5ba3671;const next=()=>{state=(Math.imul(state,1664525)+1013904223)|0;return(state>>>0)/4294967296;};
 function blade(x:number,y:number,a:number,len:number,half:number,tone:number,twig=false){
  const co=Math.cos(a),si=Math.sin(a),x2=x+len*co,y2=y+len*si;
  for(let j=Math.floor(Math.min(y,y2)-half);j<=Math.ceil(Math.max(y,y2)+half);j++)for(let i=Math.floor(Math.min(x,x2)-half);i<=Math.ceil(Math.max(x,x2)+half);i++){
   const dx=i+.5-x,dy=j+.5-y,t=(dx*co+dy*si)/len;if(t<0||t>1)continue;
   const width=half*(twig?.63+.34*(1-t):Math.pow(Math.sin(Math.PI*t),.78));const v=Math.abs(-dx*si+dy*co);
   if(v>width+.35)continue;const ix=(((j%size+size)%size)*size+(i%size+size)%size)*4;
   px[ix]=Math.round(twig?172:183+67*tone);px[ix+1]=Math.round(twig?160:196+55*tone);px[ix+2]=Math.round(twig?126:147+64*tone);
   px[ix+3]=Math.max(px[ix+3]!,Math.round(255*Math.max(0,Math.min(1,(width+.35-v)*1.75))));
  }
 }
 for(let s=0;s<19;s++){const x=next()*size,y=next()*size,a=next()*Math.PI*2,L=27+32*next();
  blade(x,y,a,L,.9,next(),true);
  const pairs=8+Math.floor(next()*5);for(let j=0;j<pairs;j++){const f=(j+.26)/(pairs+.3),X=x+L*f*Math.cos(a),Y=y+L*f*Math.sin(a);
   for(const side of [-1,1]){const angle=a+side*(.66+.6*next()),leafLength=6.2+8.8*next();
    blade(X,Y,angle,leafLength,1.9+1.85*next(),next());}}
 }
 atlas=px;return px;
}
export function courtyardCrownCoverage(m:GalleryMesh,lod:LOD):GalleryMesh{
 if(lod==="far"||m.stock!=="broadleaf")return m;
 const uv=new Float32Array(m.positions.length/3*2),pitch=lod==="near"?1.24:1.55,N=m.normals;
 for(let i=0;i<m.positions.length;i+=9){
  const nx=Math.abs((N?.[i]??0)+(N?.[i+3]??0)+(N?.[i+6]??0)),ny=Math.abs((N?.[i+1]??0)+(N?.[i+4]??0)+(N?.[i+7]??0)),nz=Math.abs((N?.[i+2]??0)+(N?.[i+5]??0)+(N?.[i+8]??0));
  for(let j=i;j<i+9;j+=3){const x=m.positions[j]!,y=m.positions[j+1]!,z=m.positions[j+2]!;
   const u=ny>nx&&ny>nz?x:nx>nz?z:x,v=ny>nx&&ny>nz?z:y,k=j/3*2;uv[k]=(u+.19*v)/pitch;uv[k+1]=(v-.13*u)/pitch;}
 }
 const shade=m.material.includes("Faded")?.90:m.material.includes("Tip")?1.06:1;
 return {...m,material:m.material+".yardFoliage",color:[.48*shade,.58*shade,.33*shade],stockStrength:.19,roughness:.92,
  surfaceMap:{width:size,height:size,rgba:playgroundLeafInk(),uv,repeatV:true,alpha:true,alphaCutoff:.43}};
}

