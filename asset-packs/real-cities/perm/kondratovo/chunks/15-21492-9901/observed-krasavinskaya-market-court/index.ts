import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import bake from "./generated.json";

type Box=readonly [number,number,number,number];
const cells:Readonly<Record<string,Readonly<Record<string,number[][][]>>>>=bake.cells;
export const krasavinskayaMarketCourtBounds=bake.bounds as unknown as Readonly<Record<string,Box>>;
export const krasavinskayaMarketCourtEvidence={
 lawns:bake.lawnM2,retainedWalks:bake.retainedWalks,uncoveredAxisM:bake.uncoveredAxisM,fixtures:bake.fixtures,noNewAccess:bake.noNewAccess,
};
const up:XYZ=[0,1,0],v=(p:number[],y:number):XYZ=>[p[0]!/1000,y,p[1]!/1000];
interface Fixture {kind:string;at:number[];yaw:number;reach:number;owner:string;sourceLawn:string}
const items:Readonly<Record<string,Fixture>>=bake.fixtures;
const turfY=.018,fixtureY=.006;

/** Visible courtyard furnishings, procedural and separately selectable; the
 * photographic estimate is not a surveyed prop coordinate or an access claim. */
function fixture(s:Survey,key:string,q:Fixture){
 const [x,z]=q.at, angle=q.yaw*Math.PI/180;
 const t:XZ=[Math.cos(angle),Math.sin(angle)],n:XZ=[-t[1],t[0]];
 const at=(a:number,h:number,b:number):XYZ=>[x!+a*t[0]+b*n[0],fixtureY+h,z!+a*t[1]+b*n[1]];
 const box=(tag:string,ink:Ink,a:number,y:number,b:number,w:number,h:number,d:number)=>s.box(key+"."+tag,q.kind,ink,at(a,y,b),t,n,w,h,d);
 const rod=(tag:string,ink:Ink,A:readonly [number,number,number],B:readonly [number,number,number],r:number,taper=r)=>s.rod(key+"."+tag,q.kind,ink,at(...A),at(...B),r,taper,s.lod==="near"?8:5);
 if(q.kind==="courtyardBicycleRack"){
   for(let i=0;i<5;i++){
     const a=(i-2)*.325;
     rod("hoop"+i+".near","zinc",[a,0,-.24],[a,.64,-.24],.018);
     rod("hoop"+i+".far","zinc",[a,0,.24],[a,.64,.24],.018);
     rod("hoop"+i+".bendA","zinc",[a,.64,-.24],[a,.74,-.16],.018);
     rod("hoop"+i+".bendB","zinc",[a,.64,.24],[a,.74,.16],.018);
     rod("hoop"+i+".cross","zinc",[a,.74,-.16],[a,.74,.16],.018);
   }
 }else if(q.kind==="courtyardLight"){
   box("socket","stone",0,.055,0,.23,.11,.23);
   rod("column","zinc",[0,0,0],[0,5.6,0],.084,.044);
   rod("lightArm","zinc",[0,5.54,0],[.57,5.72,0],.038,.018);
   box("lightHead","black",.68,5.72,0,.31,.076,.17);
   box("lampGlass","glass3",.68,5.674,0,.20,.019,.115);
 }else if(q.kind==="courtyardSandbox"){
   const a=.91,b=.68;
   box("sand","vergeDirtTread",0,.09,0,2*a,.15,2*b);
   for(const sign of [-1,1]){
     box("end"+sign,"observedLarch",sign*a,.14,0,.13,.28,2*b+.10);
     box("side"+sign,"observedLarch",0,.14,sign*b,2*a,.28,.13);
   }
 }else if(q.kind==="courtyardPlayHut"){
   box("deck","observedLarch",0,.15,0,1.28,.13,1.06);
   for(const a of [-.54,.54])for(const b of [-.44,.44]){
     box("post."+a+"."+b,"mustardPanel",a,.71,b,.095,1.42,.09);
   }
   box("lowBack","russet",0,.42,.465,1.15,.42,.07);
   box("lowSide","observedLarch",-.55,.42,0,.08,.42,.88);
   box("decorativeSun","mustardPanel",0,.46,.516,.29,.27,.038);
   for(const sign of [-1,1]){
     const a=at(-.77,1.34,sign*.67),b=at(.77,1.34,sign*.67),c=at(.77,1.66,0),d=at(-.77,1.66,0);
     s.tri(key+".pitchedRoof"+sign,q.kind,"wineSheetRoof",a,b,c,up);
     s.tri(key+".pitchedRoof"+sign,q.kind,"wineSheetRoof",a,c,d,up);
     rod("eave"+sign,"wineSheetRoof",[-.77,1.34,sign*.67],[.77,1.34,sign*.67],.023);
   }

 }
}

export function drawKrasavinskayaMarketCourt(s:Survey,cell?:string):number{
 let count=0;
 for(const [,part] of cell?(cells[cell]?[[cell,cells[cell]!] as const]:[]):Object.entries(cells)){
   for(const [tag,faces] of Object.entries(part))for(const a of faces){
     s.tri("kondratovo.krasavinskaya.marketCourt.lawn."+tag,"mappedLawn","roadsideTurf",v(a[0]!,turfY),v(a[1]!,turfY),v(a[2]!,turfY),up);count++;
   }
 }
 if(s.lod!=="far")for(const [id,q] of Object.entries(items))if(cell===undefined||q.owner===cell){
   fixture(s,"kondratovo.krasavinskaya.marketCourt.fixture."+id,q);
 }
 return count;
}
