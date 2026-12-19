
import type {Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import {busStopFlag} from "../../../../../signs/public-transit-sign";
import {createSuvorovaStrip} from "../../15-21491-9903/suvorova-field-tail";
import geometry from "./surface.generated.json";
import source from "./source.json";
export const suvorovaTransitGeometry=geometry,suvorovaTransitSource=source;

const core=createSuvorovaStrip(geometry,"suvorova.transitFront");
const deckY=.056,roadY=.027;
const byKind={
 bay:[roadY,"roadWingTarmac","roadsideBoardingPocket"],
 platform:[deckY,"pavement","openBusWaitingPlatform"],
} as const;
const platforms=geometry.platforms as Readonly<Record<string,Partial<Record<keyof typeof byKind,number[][][]>>>>;
type Lip=[name:string,side:number,a:number[],b:number[]];
const lips=geometry.lips as unknown as Readonly<Record<string,Lip[]>>;
const cellAt=([e,n]:readonly number[])=>"x"+Math.floor(e!/96)+"-z"+Math.floor(n!/96);
const site=Object.entries(geometry.stops);
const flags:readonly XZ[]=site.map(([,p])=>[p.flag[0]!,p.flag[1]!]);
export const suvorovaTransitCells=Array.from(new Set([...core.cells,...Object.keys(platforms),...flags.map(cellAt)]));
const voxels:Record<string,number[]>={};
function bounds(id:string,p:readonly number[],r:number){
 const [x,z]=p;if(x===undefined||z===undefined)return;const cur=voxels[id];
 voxels[id]=cur?[Math.min(cur[0]!,x-r),Math.min(cur[1]!,z-r),Math.max(cur[2]!,x+r),Math.max(cur[3]!,z+r)]:[x-r,z-r,x+r,z+r];
}
for(const [id,b] of Object.entries(core.bounds))voxels[id]=[...b];
for(const [id,v] of Object.entries(platforms))for(const t of Object.values(v).flat(2))bounds(id,t,.01);
for(const [id,vs] of Object.entries(lips))for(const [,,a,b] of vs)for(const p of [a,b])bounds(id,p,.11);
for(const [,p] of site){
 for(const q of [p.flag,p.bench,p.bin])if(q)bounds(cellAt(q),q,1.10);
}
export const suvorovaTransitBounds:Readonly<Record<string,readonly number[]>>=voxels;

function furniture(s:Survey,key:string,at:XZ,norm:XZ,bin:boolean){
 const e:XZ=[norm[1],-norm[0]],tag="suvorova.transitFront."+key+".";
 const xy=(u:number,h:number,n:number):XYZ=>[at[0]+u*e[0]+n*norm[0],h,at[1]+u*e[1]+n*norm[1]];
 if(bin){
  s.box(tag+"housing","smallRoadsideBin","darkBlue",xy(0,.35,0),e,norm,.30,.61,.31);
  s.box(tag+"cap","binRim","shopCharcoal",xy(0,.67,0),e,norm,.322,.042,.328);
  return;
 }
 // Only low individual benches observed at the back of the open platforms;
 // facing the carriageway, without extrapolating a shelter or route board.
 const bars=s.lod==="far"?1:3;
 for(let j=0;j<bars;j++){
  const n=bars===1?0:(j-1)*.142;
  s.box(tag+"seat."+j,"busStopBench","observedLarchPale",xy(0,.497,n),e,norm,1.56,.058,bars===1?.43:.129);
 }
 for(const v of [-1,1])s.box(tag+"foot."+v,"busStopBenchSupport","seamConcrete",xy(v*.55,.256,0),e,norm,.08,.431,.27);
}

export function drawSuvorovaTransitFront(s:Survey,activeGameCell?:string,overview=false){
 const result=core.draw(s,activeGameCell,overview);
 const extra={bay:0,platform:0,flags:0,bench:0,bin:0};
 if(overview)return {...result,...extra};
 for(const cell of activeGameCell?[activeGameCell]:suvorovaTransitCells){
  for(const [key,[y,ink,kind]] of Object.entries(byKind) as [keyof typeof byKind,(typeof byKind)[keyof typeof byKind]][]){
   const at=([x,z]:number[]):XYZ=>[x!,y,z!];
   for(const [a,b,c] of platforms[cell]?.[key]??[])if(a&&b&&c){
    s.tri("suvorova.transitFront."+cell+"."+key,kind,ink,at(a),at(b),at(c),[0,1,0]);
    extra[key]++;
   }
  }
  for(const [j,[bank,sign,a,b]] of (lips[cell]??[]).entries()){
   const de=b[0]!-a[0]!,dn=b[1]!-a[1]!,w=Math.hypot(de,dn);
   const cx=(a[0]!+b[0]!)*.5,cz=(a[1]!+b[1]!)*.5;
   s.box("suvorova.transitFront."+cell+"."+bank+".boardingLip."+j,"publicConcreteBoardingCurb",j%11===2?"stone":"sill",
    [cx,.080,cz],[de/w,dn/w],[sign*-dn/w,sign*de/w],w,.106,.12);
  }
  for(const [name,p] of site){
   const a=p.yaw*Math.PI/180,norm:XZ=[Math.sin(a),Math.cos(a)];
   const point=(v:readonly number[]):XZ=>[v[0]!,v[1]!];
   if(cellAt(p.flag)===cell){busStopFlag(s,"suvorova.transitFront."+cell+"."+name+".flag",point(p.flag),p.yaw,.048);extra.flags++;}
   if(cellAt(p.bench)===cell){furniture(s,cell+"."+name+".bench",point(p.bench),norm,false);extra.bench++;}
   if(p.bin&&cellAt(p.bin)===cell){furniture(s,cell+"."+name+".bin",point(p.bin),norm,true);extra.bin++;}
  }
 }
 return {...result,...extra};
}
