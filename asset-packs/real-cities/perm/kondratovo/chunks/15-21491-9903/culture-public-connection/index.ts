import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import {roadSign} from "../../../../../signs/public-street-signs";
import type {AreaTile} from "../../../area/types";
import source from "./connection.generated.json";
import {cultureWalkAxis,cultureWalkCell} from "./owner";

export const cultureWalkProof={
 date:source.date,tile:"15/21491/9903",road:"20308041",
 crossing:cultureWalkAxis,walks:["10268461","18834616"],
 witnesses:["1408436055_649011433_23_1759224116","1408439157_649011657_23_1759224109"],
 // Both faces can be seen by reciprocal registered street views. The
 // paired horizontal fit is within ~0.17 m; ground and lens heights remain
 // local rendering estimates, not legal or contemporary placement data.
 sign:[
  {id:"north",e:273.17,n:-141.27,y:2.43},
  {id:"south",e:270.27,n:-153.36,y:2.44},
 ],
 stripe:{center:[272.39,-147.99],span:6.86,length:3.42,width:.425,count:7},
 checker:[
  {id:"west",center:[284.34,-148.47],span:5.65,bands:15,w:.342},
  {id:"east",center:[286.50,-148.44],span:5.77,bands:15,w:.364},
 ],
 banks:[
  {id:"1667464",points:[[281.69,-141.05],[282.96,-143.90],[284.54,-144.86],[288.0,-144.97]]},
  {id:"3836467",points:[[278.51,-154.38],[279.78,-152.79],[281.69,-152.47],[286.93,-152.659]]},
 ],
} as const satisfies {date:string;tile:string;road:string;crossing:string;walks:readonly string[];
 witnesses:readonly string[];sign:readonly {id:string;e:number;n:number;y:number}[];
 stripe:{center:XZ;span:number;length:number;width:number;count:number};
 checker:readonly {id:string;center:XZ;span:number;bands:number;w:number}[];
 banks:readonly {id:string;points:readonly XZ[]}[]};

const key="culture.publicCrossing.";
const P=(p:readonly number[],y?:number):XYZ=>y===undefined?
 [p[0]!/1000,p[1]!/1000,p[2]!/1000]:[p[0]!/1000,y,p[1]!/1000];
const roadY=.025;
function slab(d:Survey,id:string,kind:string,ink:Ink,p:{triangles:readonly (readonly (readonly number[])[])[]},y?:number){
 for(const [a,b,c] of p.triangles)if(a&&b&&c)d.tri(key+id,kind,ink,P(a,y),P(b,y),P(c,y),[0,1,0]);
}
function paint(){
 const [a,b]=source.axis,e=b![0]!-a![0]!,n=b![1]!-a![1]!,l=Math.hypot(e,n);
 return (o:XZ,t:number,u:number):XYZ=>[o[0]+t*n/l+u*e/l,.045,o[1]-t*e/l+u*n/l];
}
function bars(d:Survey){
 const s=cultureWalkProof.stripe,proj=paint();
 const mark=(id:string,ink:Ink,o:XZ,t:number,u:number,w:number,h:number)=>{
  const p=(x:number,z:number)=>proj(o,t+x*h*.5,u+z*w*.5);
  d.quad(key+id,"publicCrossingPaint",ink,p(-1,-1),p(1,-1),p(1,1),p(-1,1),[0,1,0]);
 };
 for(let j=0;j<s.count;j++){
  const u=(s.span-s.width)*(j/(s.count-1)-.5);
  mark("zebra."+j,"roadPaintHistoricWhite",s.center,0,u,s.width,s.length);
 }
 // Two visible checker traces on the far side of the actual junction.
 // They are passive marking only, not an invented speed-bump geometry
 // or duplicated paint at the pedestrian crossing.
 for(const q of cultureWalkProof.checker)for(let i=0;i<q.bands;i++){
  const u=(q.span-q.w)*(i/(q.bands-1)-.5);
  mark("humpPaint."+q.id+"."+i,i%5===2?"roadPaintFadedWhite":"roadPaintHistoricWhite",
   q.center,(i%2-.5)*.36,u,q.w,.267);
 }
 return {cultureZebraBars:s.count,cultureSeparateCheckerSquares:cultureWalkProof.checker.reduce((n,x)=>n+x.bands,0)};
}
function curb(d:Survey,k:string,a:XZ,b:XZ){
 const e=b[0]-a[0],n=b[1]-a[1],l=Math.hypot(e,n);if(l<.04)return;
 const t:XZ=[e/l,n/l],v:XZ=[-n/l,e/l];
 d.box(key+"curb."+k,"publicCurb","sill",[(a[0]+b[0])*.5,.053,(a[1]+b[1])*.5],t,v,l+.008,.098,.129);
 if(d.lod==="near"){
  for(let j=1,slot=Math.max(1,Math.round(l/.77));j<slot;j++){
   const e0=a[0]+e*j/slot,n0=a[1]+n*j/slot,H=.103;
   const p=(x:number,y:number):XYZ=>[e0+t[0]*x+v[0]*y,H,n0+t[1]*x+v[1]*y];
   d.quad(key+"kerbJoint."+k+"."+j,"curbJoint","seamConcrete",p(-.004,-.059),p(.004,-.059),p(.004,.059),p(-.004,.059),[0,1,0]);
  }
 }
}
/** Use the exact continuous street and both real footways. All authored
 * complements are single-owned and needed only in the designated cell.
 * Removing any required source record disables the optional replacement. */
export function drawCultureWalkConnection(d:Survey,tiles:readonly AreaTile[],owner?:string){
 const f={cultureZebraBars:0,cultureSeparateCheckerSquares:0,cultureWalkLipsM2:0,cultureWalkWingsM2:0,
   cultureWalkApronsM2:0,cultureWalkSignPosts:0,cultureWalkCurbRuns:0};
 if(owner&&owner!==cultureWalkCell)return f;
 const c=cultureWalkProof,t=tiles.find(t=>t.available&&t.key===c.tile);
 if(!t)return f;
 const has=(i:string,kind:string)=>t.streets.some(a=>a.id===i&&a.kind===kind);
 if(!has(c.road,"road")||!has(c.crossing,"crossing")||!c.walks.every(k=>has(k,"walk")))return f;
 Object.assign(f,bars(d));
 slab(d,"streetApron","road","roadWingTarmac",source.wing,roadY);
 f.cultureWalkWingsM2=source.wing.areaM2;
 for(const [k,m] of [["north",source.north],["south",source.south]] as const){
  slab(d,"standingMargin."+k,"walk","footwayLinkPaving",m,.052);f.cultureWalkApronsM2+=m.areaM2;
 }
 for(const t of source.lips){
  slab(d,"lip."+t.id,"walk","footwayLinkPaving",t);f.cultureWalkLipsM2+=t.areaM2;
 }
 for(const s of c.sign){
  roadSign(d,key+"sign."+s.id+".face","crossing",s.e,s.n,272,true,s.y);
  roadSign(d,key+"sign."+s.id+".back","crossing",s.e+.052,s.n,92,false,s.y);f.cultureWalkSignPosts++;
 }
 for(const g of c.banks)if(has(g.id,"green"))for(let i=1;i<g.points.length;i++){
  curb(d,g.id+"."+i,g.points[i-1]!,g.points[i]!);f.cultureWalkCurbRuns++;
 }
 return f;
}
