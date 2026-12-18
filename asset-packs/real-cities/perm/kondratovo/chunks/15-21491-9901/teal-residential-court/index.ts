import type {Ink,Survey,XYZ} from "../../../../../construction/observed-model";
import source from "./source.json";
import geometry from "./generated.json";

/** Small, single-panorama approximation, not an archived path, entrance, or
 * perimeter. The group behind it still uses the unaltered MapToGame shell. */
export const tealCourtBounds=Object.freeze({[source.cell as "x8-z9"]:geometry.bounds});
export const tealCourtEvidence=source;
export const tealCourtChecks=geometry.verification;
type Fixture=(typeof source.fixtures)[number];
const origin="kondratovo.yablokova.5650946687.tealCourt.";
const surfaceStyles={
 promenade:["roadWearDark","observedCourtPromenade",.026],
 pavers:["footwayLinkPaving","observedCourtBenchBay",.039],
 curb:["stone","observedCourtLowCurb",.073],
 planting:["roadsideTurf","observedCourtPlantingBed",.063],
} as const satisfies Record<keyof typeof geometry.triangles,readonly [Ink,string,number]>;
const point=(p:number[],y:number):XYZ=>[p[0]!/1000,y,p[1]!/1000];

function drawPine(s:Survey,f:Fixture){
 const [x,z]=f.at as [number,number],h=f.height!,r=f.radius!,id=origin+f.id;
 const near=s.lod==="near",layers=near?8:5,spokes=near?8:6;
 const rand=(k:number)=>{const a=Math.sin(k*57.187+x*4.73+z*.37)*15473.912;return a-Math.floor(a);};
 s.rod(id+".trunk","youngPineTrunk","bark",[x,.058,z],[x+.068,h-.08,z-.045],.073,.022,near?8:6);
 const green:readonly Ink[]=["canopyCool","canopyOlive","canopyLeafTip","leaf"];
 // Open branch whorls overlap vertically; irregular lighter shoots make the edge ragged.
 for(let level=0;level<layers;level++)for(let branch=0;branch<spokes;branch++){
  const i=level*spokes+branch,t=level/(layers-1),y=h*(.24+t*.66)+(.33-.24*t)*(rand(i+27)-.5);
  const a=2*Math.PI*branch/spokes+level*.77+.40*(rand(i)-.5),dx=Math.cos(a),dz=Math.sin(a);
  const span=r*(1-.83*t)*(.72+.42*rand(i+71));
  const p=(u:number,v:number,dy:number):XYZ=>[x+dx*span*u-dz*span*v,y+dy,z+dz*span*u+dx*span*v];
  const base=p(.11,0,-.06),tip=p(1,.14*(rand(63+i)-.5),.09+.13*rand(i+84)),
   rootSlope=p(.45,0,.19),left=p(.55,-.29,-.075),right=p(.58,.27,-.054);
  const main=green[(i+2)%2]!,young=green[(i+1)%3+1]!;
  s.tri(id+".crown","youngPineNeedles",main,base,left,rootSlope,[-dz,.55,dx]);
  s.tri(id+".crown","youngPineNeedles",main,base,rootSlope,right,[dz,.55,-dx]);
  s.tri(id+".crown","youngPineNeedles",young,left,tip,rootSlope,[dx,.44,dz]);
  s.tri(id+".crown","youngPineNeedles",main,right,rootSlope,tip,[dx,.44,dz]);
  s.tri(id+".crown","youngPineNeedlesUnderside","canopyCool",left,right,tip,[0,-1,0]);
  if(near){
   if(level<4&&branch%2===0)s.rod(id+".limb","youngPineBough","bark",p(.04,0,-.16),p(.60,-.04,.025),.018,.008,4);
   for(const side of [-1,1]){
    const where=.54+.22*rand(i*3+side),v=.28+.13*rand(i+side*7);
    const inner=p(where-.22,side*.08,.02),shoot=p(where+.12,side*v,.11+.15*rand(i+side*16)),
     edge=p(where-.02,side*(v+.07),-.055),innerTip=p(where+.15,side*(v-.22),.16);
    s.tri(id+".tips","pineBranchTips",young,inner,edge,shoot,[0,1,0]);
    s.tri(id+".tips","pineBranchTips",main,inner,shoot,innerTip,[0,1,0]);
    s.tri(id+".tips","pineBranchTips","canopyCool",inner,shoot,edge,[0,-1,0]);
   }
  }
 }
}

export function drawTealCourt(s:Survey,cell?:string){
 let triangles=0,trees=0;
 if(cell===undefined||cell===source.cell){
  for(const [key,ts] of Object.entries(geometry.triangles)){
   // The four procedural finishes are disjoint in plan; no new projection under the mapped road.
   const [ink,kind,y]=surfaceStyles[key as keyof typeof surfaceStyles];
   for(const [a,b,c] of ts){s.tri(origin+key,kind,ink,point(a!,y),point(b!,y),point(c!,y),[0,1,0]);triangles++;}
  }
  if(s.lod!=="far")for(const fixture of source.fixtures){
   drawPine(s,fixture);trees++;
  }
 }
 return {triangles,trees};
}
