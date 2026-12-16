import type {GalleryMesh,GallerySurfaceMap,GalleryTextureQuality} from "@scenurgy/asset-sdk";

/** Opaque procedural wear. A tile is a block of independently fabricated
 * panels, not a flattened image of the ship. Domain-warped film flakes,
 * thin seam contamination, pitted primer and three small cleaning streaks
 * vary with the individual facing. No shadows, highlights or source pixels. */
const tiles=4,rows=2;
const clamp=(x:number)=>Math.min(1,Math.max(x,0));
const smooth=(x:number)=>{const v=clamp(x);return v*v*(3-2*v)};
function cell(x:number,y:number,id:number){
  const k=Math.imul(x+349,374761393)^Math.imul(y+571,668265263)^Math.imul(id+131,69069);
  const h=Math.imul(k^(k>>>13),1274126177);
  return ((h^(h>>>16))>>>0)/4294967296;
}
function noise(x:number,y:number,k:number){
  const a=Math.floor(x),b=Math.floor(y),u=smooth(x-a),v=smooth(y-b);
  const at=(h:number)=>cell(a,h,k)*(1-u)+cell(a+1,h,k)*u;
  return at(b)*(1-v)+at(b+1)*v;
}
type Tier=Exclude<GalleryTextureQuality,"eco">;
const density:Record<Tier,number>={standard:32,hd:64,ultra:128};
interface Swatch{width:number;height:number;rgba:Uint8Array;}
function paint(paintRGB:number,primerRGB:number,wear:number,stripe:boolean,size:number):Swatch{
  const width=tiles*size,height=rows*size;
  const rgb=(c:number)=>[(c>>>16)&255,(c>>>8)&255,c&255];
  const color=rgb(paintRGB),primer=rgb(primerRGB),rgba=new Uint8Array(width*height*4);
  for(let tile=0;tile<tiles*rows;tile++){
    const salt=203+tile*17,tx=(tile%tiles)*size,ty=Math.floor(tile/tiles)*size;
    const scuffX=.12+.76*cell(2,12,salt),scuffY=.28+.59*cell(2,18,salt);
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const u=(x+.5)/size,v=(y+.5)/size;
      const edge=Math.min(u,v,1-u,1-v);
      const bare=1-smooth(edge/(.076+.052*cell(79,16,salt)));
      const stains=noise(u*4.9+v*.73,v*3.6,salt);
      const fissure=noise(u*19.1+stains*1.8,v*17.7,salt+1)*.76+noise(33*u,41*v,salt+2)*.24;
      const burst=1-smooth(Math.hypot((u-scuffX)*4.9,(v-scuffY)*2.0));
      const nick=smooth((fissure+wear*(bare*.22+burst*.36)-(stripe?.67:.77))*17)*wear;
      const percent=clamp(nick*(stripe?1.67:1.09));
      const dust=noise(u*54.2,v*43.51,salt+3)*.26+stains*.74;
      const seams=bare*.16+burst*.12+dust*.15;
      const dye=(1-wear*seams)*(.96+.08*cell(33,74,salt));
      const i=(tx+x+(ty+y)*width)*4;
      for(let k=0;k<3;k++){
        const pigment=color[k]!*(1-percent)+primer[k]!*percent;
        rgba[i+k]=Math.min(255,Math.round(pigment*dye));
      }
      rgba[i+3]=255;
    }
  }
  return {width,height,rgba};
}

/** Assign a face to its own atlas panel. The provider emits 3 independent
 * vertices for each triangle, or 4 for a complete quad. Inspect both triangles
 * as one facing; applying ceramic wear per triangle would expose wireframes. */
function chart(mesh:GalleryMesh,swatch:Swatch):GallerySurfaceMap{
  const {width,height,rgba}=swatch,uv=new Float32Array(mesh.positions.length*2/3);
  const stride=width/tiles;
  const U=[0,1,1,0],V=[0,0,1,1];
  const buffer=mesh.indices;
  for(let j=0;j<buffer.length;){
    const a=buffer[j]!;
    const quad=buffer[j+3]===a;
    const seed=((Math.imul(a+19,0x39a328bf))>>>24),tile=seed%(tiles*rows);
    const sx=(tile%tiles)*stride,sy=Math.floor(tile/tiles)*stride;
    const mirror=(seed&16)!==0;
    for(let k=0;k<(quad?4:3);k++){
      uv[(a+k)*2]=(sx+stride*(.035+.93*(mirror?1-U[k]!:U[k]!)))/width;
      uv[(a+k)*2+1]=(sy+stride*(.035+.93*V[k]!))/height;
    }
    j+=quad?6:3;
  }
  return {uv,rgba,width,height};
}

export function applyPanelWear(meshes:readonly GalleryMesh[],p:{wear:number;stripe:number;main:number},
  stripe:string,enamel:string,quality:GalleryTextureQuality,near:boolean):GalleryMesh[] {
  if(quality==="eco"||!near||p.wear===0)return Array.from(meshes);
  const bank=new Map<string,Swatch>(),size=density[quality];
  return meshes.map(mesh=>{
    const contrast=mesh.material===stripe;
    if(!contrast&&mesh.material!==enamel)return mesh;
    let swatch=bank.get(mesh.material);
    if(!swatch){
      swatch=paint(contrast?p.stripe:p.main,contrast?p.main:0x6f7474,p.wear/100,contrast,size);
      bank.set(mesh.material,swatch);
    }
    // Pattern already embeds paint and selective local wear. Never apply
    // stock/analytic patina a second time or tint the albedo over itself.
    const {stock,stockStrength,weathering,weatheringScale,...bare}=mesh;
    void stock;void stockStrength;void weathering;void weatheringScale;
    return {...bare,color:[1,1,1],surfaceMap:chart(mesh,swatch)};
  });
}
