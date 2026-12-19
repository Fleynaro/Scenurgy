import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";

export const stroiteleySilverTower={
 owner:"2030118336",part:"1562720966",tile:"15/21491/9900",record:340,segment:8,
 modelWalls:[14,23],lengthM:21.54,edges:[[834.897,1280.281],[847.95,1263.149]],
 views:["1408492570_648869720_23_1691905464","1408493179_648869293_23_1691905467",
  "1408492021_648871371_23_1691905458","1408492135_648870022_23_1788409149"],
} as const;
type Band="panel"|"silver"|"olive";
type Stripe=readonly [number,number,Band,number];
const lower:readonly Stripe[]=[[0,.345,"panel",2],[.345,.625,"silver",5],[.625,1,"panel",3]];
const higher:readonly Stripe[]=[[0,.67,"silver",13],[.67,.81,"olive",1],[.81,1,"silver",3]];

/** The archive divides a single full-height face into two coplanar portions.
 * Use verified material rhythms for both; photos do not measure cantilever
 * depth, or settle small service apertures at the neighboring corners. */
export function paintStroiteleySilverTower(d:Survey,id:string,i:number,wall:readonly number[],o:XZ):boolean{
 const s=stroiteleySilverTower;
 if(id!==s.owner||(!s.modelWalls.some(k=>k===i))||wall.length!==6)return false;
 const [lo,hi,x,n,X,N]=wall as readonly [number,number,number,number,number,number];
 const high=i===23,[[a,b],[c,e]]=s.edges;
 if(lo!==(high?18:0)||hi!==(high?36:18)||Math.hypot(x-a,n-b)>.005||Math.hypot(X-c,N-e)>.005)return false;
 const L=Math.hypot(X-x,N-n),dx=(X-x)/L,dz=(N-n)/L,normal:XYZ=[dz,0,-dx],k="kondratovo.stroiteley.silverTower.face"+i;
 const at=(u:number,y:number,nudge=0):XYZ=>[x+dx*u+dz*nudge-o[0],y,n+dz*u-dx*nudge-o[1]];
 const rect=(id:string,type:string,m:Ink,l:number,r:number,b:number,t:number,v=0)=>{
  if(Math.min(r-l,t-b)>.001)d.quad(k+"."+id,type,m,at(l,b,v),at(r,b,v),at(r,t,v),at(l,t,v),normal);
 };
 const far=d.lod==="far"||d.baseFacadeLod==="far",near=d.lod==="near"&&d.baseFacadeLod==="near";
 const intervals=high?higher:lower,min=high?lo:lo+.52,roof=high?hi-.32:hi,rows=far?3:6,step=(roof-min)/rows;
 if(!high)rect("plinth","silverTowerFoundation","seamConcrete",0,L,0,min);
 if(high)rect("roof-line","silverTowerRoofEdge","fadedZincRoof",0,L,roof,hi);
 for(const [j,[l,r,style,lights]] of intervals.entries()){
  const m=l*L,M=r*L,silver=style==="silver",div=silver?1:lights;
  const stock:Ink=silver?"baseGray":style==="olive"?"yablokovaMuralOlive":"chalk";
  const type=silver?"silverTowerLoggiaApron":style==="olive"?"silverTowerOlivePier":"silverTowerWhitePanel";
  // A thin finish inset, not an asserted slab outline beyond the GIS frame.
  const marginDepth=0;
  for(let col=0;col<div;col++){
   const L0=m+(M-m)*col/div,L1=m+(M-m)*(col+1)/div,span=L1-L0;
   const gap=silver?.16:(span-Math.min(1.47,span*.7))*.5,p=L0+gap,q=L1-gap;
   const tag="field"+j+".slot"+col;
   rect(tag+".side-a",type,stock,L0,p,min,roof,marginDepth);
   rect(tag+".side-b",type,stock,q,L1,min,roof,marginDepth);
   let last=min;
   for(let floor=0;floor<rows;floor++){
    const y=min+step*floor;
    const yl=y+(far?.46:.39)*step,yh=y+(far?.72:silver?.875:.79)*step,entry=tag+".level"+floor;
    rect(entry+".apron",type,stock,p,q,last,yl);
    const panes=near?(silver?lights:2):1;
    for(let i=0;i<panes;i++){
     const a=p+i*(q-p)/panes,b=p+(i+1)*(q-p)/panes;
     const ink:Ink=silver&&(i+3*floor+j)%8!==1?"glass3":"glass2";
     rect(entry+".glass"+i,silver?"silverTowerContinuousGlazing":"silverTowerCasementGlass",ink,a,b-(near?.064:0),yl,yh,-.041);
     if(near)rect(entry+".frame"+i,"silverTowerIvoryMullion","frame",b-.064,b,yl,yh);
    }
    last=yh;
   }
   rect(tag+".limiter",type,stock,p,q,last,roof);
  }
 }
 return true;
}
